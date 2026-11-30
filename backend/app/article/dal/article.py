"""article 各表 DAO：通用 CRUD 复用 BaseDAO，专用查询放这里。

分层位置：Service / collector / cluster → 本文件 DAO → SQLModel → DB

约定：
    - 所有写操作只 flush 不 commit，事务边界在 service / session_scope；
    - 跨方言兼容：Postgres（生产）与 SQLite 内存库（测试）都能执行，
      不使用 JSONB 专有函数（如 jsonb_array_length），数组过滤在 Python 侧完成；
    - 唯一约束冲突用先查后插策略（SQLAlchemy 2.1 起 flush 冲突会使
      整个会话事务待回滚，SAVEPOINT 不再适用）。
"""


from __future__ import annotations
from ...core.logger import logger

import json
from typing import Any
from uuid import UUID

from sqlalchemy import and_, delete, or_
from sqlalchemy.exc import IntegrityError
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from .base import BaseDAO
from ..models import (
    Article,
    ArticleEvent,
    ArticleEventNewsRel,
    ArticleGenerationTask,
    ArticleNews,
    ArticleTopic,
    utcnow,
)
from ..utils import normalize_news_url


def _log(message: str) -> None:
    logger.info(f"[article-dal] {message}")


def _to_int(value: Any, default: int = 0) -> int:
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return default


# --------------------------------------------------------------------------- #
# topic（热搜采集阶段）
# --------------------------------------------------------------------------- #

class TopicDAO(BaseDAO[ArticleTopic]):
    model = ArticleTopic

    async def save_topics(self, items: list[dict]) -> int:
        """热搜批量入库（title+source 去重），返回新增条数。

        跨方言实现：先查已存在的 (title, source) 对，只插缺失项；
        每轮最多几十条，逐条判断的开销可忽略。
        """
        rows: list[dict] = []
        for item in items or []:
            if not isinstance(item, dict):
                continue
            title = str(item.get("title") or "").strip()
            if not title:
                continue
            rows.append({
                "title": title,
                "source": str(item.get("source") or "").strip(),
                "hot_score": _to_int(item.get("hot_score")),
            })
        if not rows:
            return 0

        existing = {
            (t.title, t.source)
            for t in (await self._execute(select(ArticleTopic), "save_topics.scan")).all()
        }
        # 批内同样按 (title, source) 去重，避免同批重复项触发唯一约束
        seen: set[tuple[str, str]] = set()
        fresh: list[dict] = []
        for r in rows:
            key = (r["title"], r["source"])
            if key in existing or key in seen:
                continue
            seen.add(key)
            fresh.append(r)
        if not fresh:
            return 0
        await self.bulk_create([ArticleTopic(**r) for r in fresh])
        return len(fresh)

    async def list_pending(self) -> list[ArticleTopic]:
        """待聚类 topic：event_id 为空且 status=pending，按 id 顺序。"""
        stmt = (
            select(ArticleTopic)
            .where(ArticleTopic.event_id.is_(None), ArticleTopic.status == "pending")
            .order_by(ArticleTopic.id)
        )
        return list((await self._execute(stmt, "list_pending")).all())

    async def count_pending(self) -> int:
        stmt = (
            select(ArticleTopic.id)
            .where(ArticleTopic.event_id.is_(None), ArticleTopic.status == "pending")
        )
        result = await self._execute(stmt, "count_pending")
        return len(result.all())

    async def mark_merged(self, topic_id: int, event_id: int) -> bool:
        """topic 绑定 event 并标记 merged。"""
        result = await self.exec_write(
            ArticleTopic.__table__.update()
            .where(ArticleTopic.id == topic_id)
            .values(event_id=event_id, status="merged"),
            "mark_merged",
        )
        return bool(result.rowcount)


# --------------------------------------------------------------------------- #
# event（聚类阶段）
# --------------------------------------------------------------------------- #

class EventDAO(BaseDAO[ArticleEvent]):
    model = ArticleEvent

    async def list_for_cluster(self) -> list[ArticleEvent]:
        """聚类用：全部事件（需 simhash 与 embedding），按 id 顺序。"""
        return list((await self._execute(
            select(ArticleEvent).order_by(ArticleEvent.id), "list_for_cluster",
        )).all())

    async def update_simhashes(self, pairs: list[tuple[int, str]]) -> int:
        """批量回写 event simhash，返回更新条数。"""
        if not pairs:
            return 0
        updated = 0
        for event_id, value in pairs:
            result = await self.exec_write(
                ArticleEvent.__table__.update()
                .where(ArticleEvent.id == event_id)
                .values(simhash=value),
                "update_simhashes",
            )
            updated += int(result.rowcount or 0)
        return updated

    async def update_embedding(self, event_id: int, vector: list[float]) -> bool:
        """回写 event 向量（JSON 列，跨方言）。"""
        result = await self.exec_write(
            ArticleEvent.__table__.update()
            .where(ArticleEvent.id == event_id)
            .values(event_embedding=vector),
            "update_embedding",
        )
        return bool(result.rowcount)

    async def merge_topic(self, topic_id: int, event_id: int, hot_score: int) -> bool:
        """event 累计得分 + topic 标记 merged（同一会话事务，由上层提交）。"""
        await self.exec_write(
            ArticleEvent.__table__.update()
            .where(ArticleEvent.id == event_id)
            .values(
                total_score=ArticleEvent.total_score + hot_score,
                score_gain=ArticleEvent.score_gain + hot_score,
                last_seen=utcnow(),
            ),
            "merge_topic.score",
        )
        return await TopicDAO(self.session).mark_merged(topic_id, event_id)

    async def create_for_topic(self, topic_id: int, title: str, hot_score: int,
                               simhash: str, embedding: list[float] | None) -> ArticleEvent:
        """新建 event 并把 topic 标记 merged；flush 回填 id，提交由上层负责。"""
        event = ArticleEvent(
            event_title=title,
            total_score=hot_score,
            score_gain=hot_score,
            simhash=simhash,
            event_embedding=embedding,
        )
        await self.create(event)
        await TopicDAO(self.session).mark_merged(topic_id, int(event.id or 0))
        return event

    async def list_all(self, limit: int = 100) -> list[ArticleEvent]:
        """全部事件（管理端回看），按 last_seen 倒序。"""
        stmt = (
            select(ArticleEvent)
            .order_by(ArticleEvent.last_seen.desc(), ArticleEvent.id.desc())
            .limit(max(_to_int(limit), 0))
        )
        return list((await self._execute(stmt, "list_all")).all())

    async def list_pending_materialized(self, limit: int | None = None) -> list[ArticleEvent]:
        """可生成事件：pending 且已有素材链接，按热度排序。

        素材是否就位（source_urls 非空）在 Python 侧过滤，
        不依赖 JSONB 专有函数，Postgres / SQLite 通用。
        """
        stmt = (
            select(ArticleEvent)
            .where(ArticleEvent.status == "pending")
            .order_by(ArticleEvent.total_score.desc(), ArticleEvent.id.asc())
        )
        candidates = list((await self._execute(stmt, "list_pending_materialized")).all())
        ready = [e for e in candidates if e.source_urls]
        if limit:
            ready = ready[: max(_to_int(limit), 0)]
        return ready

    async def mark_status(self, event_id: int, status: str) -> bool:
        """更新 event.status（drafted/review/done/reject 等），同步刷新 last_seen。"""
        result = await self.exec_write(
            ArticleEvent.__table__.update()
            .where(ArticleEvent.id == event_id)
            .values(status=str(status or "").strip(), last_seen=utcnow()),
            "mark_status",
        )
        if not result.rowcount:
            _log(f"event 不存在，未更新状态：event={event_id}")
        return bool(result.rowcount)


# --------------------------------------------------------------------------- #
# news（采集素材）
# --------------------------------------------------------------------------- #

class NewsDAO(BaseDAO[ArticleNews]):
    model = ArticleNews

    async def is_collected(self, url: str) -> bool:
        """按规范化 url_key / 原始链接判断新闻是否已入库。"""
        raw = str(url or "").strip()
        key = normalize_news_url(raw)
        if not raw and not key:
            return False
        conditions = []
        if key:
            conditions.append(ArticleNews.url_key == key)
        if raw:
            conditions.append(ArticleNews.news_url == raw)
        result = await self._execute(
            select(ArticleNews.id).where(or_(*conditions)).limit(1), "is_collected",
        )
        return result.first() is not None

    async def insert_news(self, art: dict) -> bool:
        """新闻素材入库（规范化链接去重）；True=本次真正插入。

        先查后插（与 save_topics 同策略）：SQLAlchemy 2.1 起 flush 冲突
        会将整个会话事务置为待回滚（PendingRollbackError），SAVEPOINT
        无法再隔离唯一约束冲突，故改为 SELECT 预判后插入。
        同一采集批次内同一链接只入一条；并发采集由外部循环保证单写者。
        """
        if not isinstance(art, dict):
            return False
        url = str(art.get("url") or "").strip()
        if not url:
            _log("insert_news 缺少 url，忽略")
            return False

        if await self.is_collected(url):
            _log(f"news 已存在，跳过：{url[:80]}")
            return False

        images = [
            {"img_url": str(img.get("img_url") or "").strip(),
             "alt": str(img.get("alt") or "")}
            for img in (art.get("images") or [])
            if isinstance(img, dict) and str(img.get("img_url") or "").strip()
        ]
        news = ArticleNews(
            hot_topic=str(art.get("hot_topic") or "").strip() or None,
            hot_source=str(art.get("hot_source") or "").strip() or None,
            hot_score=_to_int(art.get("hot_score")),
            news_url=url,
            url_key=normalize_news_url(url),
            title=str(art.get("title") or "").strip() or None,
            author=str(art.get("author") or "").strip() or None,
            pub_date=str(art.get("date") or "").strip() or None,
            text=str(art.get("text") or ""),
            images=images,
            thumbnail=str(art.get("thumbnail") or "").strip() or None,
        )
        self.session.add(news)
        try:
            await self.session.flush()
        except IntegrityError:
            # 理论竞态兜底：预查与插入间被并发写入时，回滚并跳过
            await self.session.rollback()
            _log(f"news 并发冲突，跳过：{url[:80]}")
            return False
        _log(f"news 入库成功：{url[:80]}（图片 {len(images)} 张）")
        return True

    async def list_for_event(self, event_id: int, event_title: str) -> list[ArticleNews]:
        """event 对应 topic 下采集到的新闻（topic 标题命中或事件标题兜底）。"""
        topic_titles = (
            select(ArticleTopic.title)
            .where(ArticleTopic.event_id == event_id)
        )
        conditions = [ArticleNews.hot_topic.in_(topic_titles)]
        title = str(event_title or "").strip()
        if title:
            conditions.append(ArticleNews.hot_topic == title)
        stmt = (
            select(ArticleNews)
            .where(or_(*conditions))
            .order_by(ArticleNews.id)
        )
        return list((await self._execute(stmt, "list_for_event")).all())

    async def list_by_rel(self, event_id: int) -> list[ArticleNews]:
        """event 已绑定关联的新闻（article_event_news_rel join）。"""
        stmt = (
            select(ArticleNews)
            .join(ArticleEventNewsRel, ArticleEventNewsRel.news_id == ArticleNews.id)
            .where(ArticleEventNewsRel.event_id == event_id)
            .order_by(ArticleNews.id)
        )
        return list((await self._execute(stmt, "list_by_rel")).all())

    async def sources_by_event(self, event_ids: list[int]) -> dict[int, list[str]]:
        """批量取每个 event 的采集源（article_news.hot_source 去重）。

        一次联表查询代替逐 event 查询；按 news_id 排序保持来源出现顺序。
        前端用于按采集源筛选话题和在卡片上展示来源标签。
        """
        ids = [int(i) for i in event_ids if int(i or 0)]
        if not ids:
            return {}
        stmt = (
            select(ArticleEventNewsRel.event_id, ArticleNews.hot_source)
            .join(ArticleNews, ArticleNews.id == ArticleEventNewsRel.news_id)
            .where(ArticleEventNewsRel.event_id.in_(ids))
            .order_by(ArticleEventNewsRel.news_id)
        )
        result: dict[int, list[str]] = {}
        for row in (await self._execute(stmt, "sources_by_event")).all():
            event_id, source = row[0], str(row[1] or "").strip()
            if not source:
                continue
            bucket = result.setdefault(int(event_id), [])
            if source not in bucket:      # 同 event 的同源去重
                bucket.append(source)
        return result


# --------------------------------------------------------------------------- #
# event-news 关联
# --------------------------------------------------------------------------- #

class RelDAO(BaseDAO[ArticleEventNewsRel]):
    model = ArticleEventNewsRel

    async def link(self, event_id: int, news_ids: list[int]) -> int:
        """绑定关联；已存在的 (event_id, news_id) 跳过。返回新增关联数。"""
        ids = [nid for nid in news_ids if nid]
        if not ids:
            return 0
        existing = {
            rel.news_id
            for rel in (await self._execute(
                select(ArticleEventNewsRel)
                .where(ArticleEventNewsRel.event_id == event_id), "link.scan",
            )).all()
        }
        fresh = [ArticleEventNewsRel(event_id=event_id, news_id=nid)
                 for nid in ids if nid not in existing]
        if fresh:
            await self.bulk_create(fresh)
        return len(fresh)


# --------------------------------------------------------------------------- #
# article（生成结果）
# --------------------------------------------------------------------------- #

# 列表接口需要返回的字段（不含 outline/draft 等正文大字段）
_ARTICLE_BRIEF_COLUMNS = (
    Article.id, Article.event_id, Article.event_title,
    Article.images, Article.source_urls, Article.model, Article.status,
    Article.is_current, Article.thread_id, Article.created_at, Article.updated_at,
)


# --------------------------------------------------------------------------- #
# generation task（生成任务，前端轮询查此表）
# --------------------------------------------------------------------------- #

# 进行中的任务状态：并发锁与僵尸任务识别共用
_IN_PROGRESS_STATUSES = ("queued", "running", "waiting_approval")


class TaskDAO(BaseDAO[ArticleGenerationTask]):
    model = ArticleGenerationTask

    async def create_task(self, task_id: str, event_id: int, event_title: str,
                          created_at: str, thread_id: str = "",
                          article_id: str = "",
                          need_review: bool = True) -> ArticleGenerationTask:
        """登记一个 queued 任务；flush 回填主键，commit 由上层负责。"""
        task = ArticleGenerationTask(
            task_id=task_id,
            event_id=event_id,
            event_title=event_title,
            status="queued",
            thread_id=thread_id,
            article_id=article_id,
            need_review=bool(need_review),
            created_at=created_at,
        )
        await self.create(task)
        return task

    async def get_by_task_id(self, task_id: str) -> ArticleGenerationTask | None:
        raw = str(task_id or "").strip()
        if not raw:
            return None
        result = await self._execute(
            select(ArticleGenerationTask)
            .where(ArticleGenerationTask.task_id == raw).limit(1),
            "get_by_task_id",
        )
        return result.first()

    async def patch(self, task_id: str, fields: dict) -> bool:
        """按 task_id 局部更新任务字段，返回是否命中。

        DAO 只 flush 不 commit，事务出口在 service / session_scope。
        用 dict 白名单由 service 传入（已按表列校验），避免拼错字段。
        """
        data = dict(fields or {})
        if not data:
            return False
        self._validate_fields(data)
        result = await self.exec_write(
            ArticleGenerationTask.__table__.update()
            .where(ArticleGenerationTask.task_id == task_id)
            .values(**data),
            "patch",
        )
        return bool(result.rowcount)

    async def list_recent(self, limit: int = 20) -> list[ArticleGenerationTask]:
        """最近任务，按自增 id 倒序（id 单调，比字符串时间排序稳定）。"""
        stmt = (
            select(ArticleGenerationTask)
            .order_by(ArticleGenerationTask.id.desc())
            .limit(max(_to_int(limit), 0))
        )
        return list((await self._execute(stmt, "list_recent")).all())

    async def in_progress_for_event(self, event_id: int) -> ArticleGenerationTask | None:
        """该 event 最近一个进行中任务（queued/running/waiting_approval），无则 None。"""
        stmt = (
            select(ArticleGenerationTask)
            .where(
                ArticleGenerationTask.event_id == event_id,
                ArticleGenerationTask.status.in_(_IN_PROGRESS_STATUSES),
            )
            .order_by(ArticleGenerationTask.id.desc())
            .limit(1)
        )
        result = await self._execute(stmt, "in_progress_for_event")
        return result.first()

    async def in_progress_event_ids(self, event_ids: list[int]) -> set[int]:
        """批量：有进行中任务的事件 id 集合（话题列表一次查齐，避免 N+1）。"""
        ids = sorted({int(i) for i in (event_ids or []) if int(i or 0) > 0})
        if not ids:
            return set()
        stmt = select(ArticleGenerationTask.event_id).where(
            ArticleGenerationTask.event_id.in_(ids),
            ArticleGenerationTask.status.in_(_IN_PROGRESS_STATUSES),
        )
        result = await self._execute(stmt, "in_progress_event_ids")
        return {int(row[0]) for row in result.all()}

    async def list_stale(self) -> list[ArticleGenerationTask]:
        """进程重启遗留的 running/queued 任务（无后台协程接管，需标记失败）。"""
        stmt = select(ArticleGenerationTask).where(
            ArticleGenerationTask.status.in_(("queued", "running")),
        )
        return list((await self._execute(stmt, "list_stale")).all())

    async def list_claimable(self, stale_before: str = "") -> list[ArticleGenerationTask]:
        """worker 可领取的任务（按 id 升序，先到先服务）：
          - status=queued：新登记 / 审批决定已记录 / 手动重试的任务；
          - status=running 且心跳超时（heartbeat_at 早于 stale_before 或为空）：
            前一个执行者失联（进程被杀），checkpoint 在，接管后可断点续跑。
        """
        conds = [ArticleGenerationTask.status == "queued"]
        if stale_before:
            conds.append(and_(
                ArticleGenerationTask.status == "running",
                or_(ArticleGenerationTask.heartbeat_at == "",
                    ArticleGenerationTask.heartbeat_at <= stale_before),
            ))
        stmt = (
            select(ArticleGenerationTask)
            .where(or_(*conds))
            .order_by(ArticleGenerationTask.id)
        )
        return list((await self._execute(stmt, "list_claimable")).all())

    async def claim(self, task_id: str, worker_id: str, heartbeat_at: str,
                    expect_status: str = "queued") -> bool:
        """CAS 领取任务：仅当状态仍为 expect_status 时置 running 并记领用者。

        多 worker（或 worker 与重启恢复）并发抢同一任务时，只有一个 UPDATE
        能命中（rowcount=1），其余落空——以 DB 行为唯一裁决，进程内无需加锁。
        DAO 只 flush 不 commit，事务出口在调用方 session_scope。
        """
        result = await self.exec_write(
            ArticleGenerationTask.__table__.update()
            .where(
                ArticleGenerationTask.task_id == task_id,
                ArticleGenerationTask.status == expect_status,
            )
            .values(
                status="running",
                claimed_by=str(worker_id),
                heartbeat_at=str(heartbeat_at),
                current_step="running",
            ),
            "claim",
        )
        return bool(result.rowcount)

    async def prune(self, keep: int) -> int:
        """裁剪历史：只保留最近 keep 条，返回删除条数。"""
        keep = max(_to_int(keep), 0)
        # SQLModel 的 session.exec(select(单列)) 返回 ScalarResult，all() 直接是标量
        result = await self._execute(
            select(ArticleGenerationTask.id)
            .order_by(ArticleGenerationTask.id.desc())
            .limit(keep), "prune.scan",
        )
        keep_ids = [int(v) for v in result.all()]
        if not keep_ids:
            stmt = delete(ArticleGenerationTask)
        else:
            stmt = delete(ArticleGenerationTask).where(
                ArticleGenerationTask.id.notin_(keep_ids))
        result = await self.exec_write(stmt, "prune.delete")
        return int(result.rowcount or 0)


class ArticleDAO(BaseDAO[Article]):
    model = Article

    async def save_new_version(self, data: dict) -> str:
        """保存生成结果（同 event 旧版本置为非当前）；返回新文章 id。

        data 可携带预生成的 id（UUIDv7 字符串，任务登记时生成）；缺省时
        由模型 default_factory 自动生成。事务边界：两个写操作在同一会话，
        由上层统一 commit。
        """
        if not isinstance(data, dict):
            return ""
        try:
            event_id = int(data.get("event_id"))
        except (TypeError, ValueError):
            _log("save_new_version 缺少合法 event_id，忽略")
            return ""

        await self.exec_write(
            Article.__table__.update()
            .where(Article.event_id == event_id)
            .values(is_current=False),
            "save_new_version.deprecate",
        )
        pk = None
        raw_id = str(data.get("id") or "").strip()
        if raw_id:
            try:
                pk = UUID(raw_id)
            except ValueError:
                pk = None  # 形状非法则回退自动生成
        article = Article(
            id=pk,
            event_id=event_id,
            event_title=str(data.get("event_title") or "").strip() or None,
            outline=str(data.get("outline") or ""),
            draft=str(data.get("draft") or ""),
            multi_platform=data.get("multi_platform") or {},
            check_report=str(data.get("check_report") or ""),
            final_article=str(data.get("final_article") or ""),
            cover_image=str(data.get("cover_image") or ""),
            images=data.get("images") or [],
            source_urls=data.get("source_urls") or [],
            model=str(data.get("model") or ""),
            status=str(data.get("status") or "drafted"),
            thread_id=str(data.get("thread_id") or "") or None,
        )
        await self.create(article)
        _log(f"article 保存成功：id={article.id}, event={event_id}")
        return str(article.id)

    async def list_articles(self, event_id: int | None = None, limit: int = 20,
                            include_history: bool = False) -> list[Article]:
        """文章列表（不含正文大字段），按 id 倒序；默认只看当前版本。"""
        stmt = select(*_ARTICLE_BRIEF_COLUMNS)
        conditions = []
        if event_id is not None:
            conditions.append(Article.event_id == event_id)
        if not include_history:
            conditions.append(Article.is_current.is_(True))
        if conditions:
            stmt = stmt.where(*conditions)
        stmt = stmt.order_by(Article.id.desc()).limit(max(_to_int(limit), 0))
        rows = (await self._execute(stmt, "list_articles")).all()
        return [Article(**dict(row._mapping)) for row in rows]

    async def get_by_id(self, article_id: str) -> Article | None:
        """按主键查文章（主键为 UUIDv7，接受字符串形式）。"""
        raw = str(article_id or "").strip()
        if not raw:
            return None
        try:
            pk = UUID(raw)
        except ValueError:
            return None  # 非 UUID 形状的主键直接判不存在
        result = await self._execute(
            select(Article).where(Article.id == pk).limit(1), "get_by_id",
        )
        return result.first()
