"""article 服务层：业务编排与事务边界。

分层：API 路由（router.py）通过 Depends(get_article_service) 注入本层；
数据读写只走 dal（BaseDAO + 各表 DAO）；DAO 只 flush 不 commit，
事务出口统一在本层（读操作免提交，写操作完成后显式 commit）。

生成任务模型（持久化 + 双执行模式）：
    generate_for_event(event_id) 在 article_generation_task 表登记任务并
    立即返回任务快照；状态推进
    queued -> running -> waiting_approval -> running -> done / failed，
    每一步都落库，前端轮询 GET /v1/articles/tasks/{id} 直接查表。

    任务由谁执行由 ARTICLE_EXECUTION_MODE 决定（两种模式互斥，不要并存）：
      - inline（默认）：API 进程内后台 asyncio 协程编排，LangGraph 段经
        GraphService 在默认线程池里执行——开发/单机零部署成本；
      - worker：API 只登记任务/记录审批决定（写表即投递），由独立常驻
        worker 进程（python -m app.article.worker）轮询领取，在它的
        ThreadPoolExecutor 里执行。两模式共用同一张任务表与同一套
        状态机，前端无感知。

    运行上下文（素材 / thread_id / article_id）不存内存：每段开始时凭
    event_id 重读素材、从任务表读检查点标识。进程重启后任务仍在，
    waiting_approval 的任务凭 thread_id 从 LangGraph checkpointer 续跑。

并发约束：
    - 同一 event 同时只允许一个进行中任务（queued/running/waiting_approval 视为占用）；
    - inline 模式全局同一时刻只跑一个生成任务（进程内 asyncio.Lock，LLM 串行）；
      worker 模式并发度由 ARTICLE_WORKER_CONCURRENCY 线程池决定；
    - inline 模式服务重启时 recover_stale_tasks() 接续遗留任务；
      worker 模式的接管由 worker 心跳扫描完成（heartbeat_at 超时即认领）。
"""


from __future__ import annotations

import asyncio
import contextlib
import time
from datetime import datetime, timezone
from uuid import uuid7

from sqlmodel.ext.asyncio.session import AsyncSession

from ..core import session_scope
from ..core.config import get_settings
from ..core.logger import logger
from ..core.thread_pool import run_blocking
from . import caching
from .dal import ArticleDAO, EventDAO, NewsDAO, TaskDAO
from .models import (
    Article, ArticleEvent, ArticleGenerationTask, EventMaterial, GenerationTask,
)

# --------------------------------------------------------------------------- #
# 任务登记（持久化到 article_generation_task 表）
# --------------------------------------------------------------------------- #

# 全局生成串行锁：同一事件循环内同一时刻只跑一个 LLM 工作流段。
# 注意这是进程内锁：多实例部署时由 DB 的 in_progress_for_event 兜底同 event 并发，
# 跨实例全局串行需外部队列（当前 LLM 网关本身限速，单实例串行已足够）。
_GENERATION_LOCK = asyncio.Lock()

# 后台段任务强引用集：事件循环只持弱引用，create_task 返回值不保存的
# Task 可能在执行中途被垃圾回收（Python 官方文档明确警告）——对数分钟级
# 的 LLM 生成段是真实风险。done/cancelled 后经回调自动移除。
_BACKGROUND_TASKS: set[asyncio.Task] = set()


def _spawn_background(coro, name: str) -> None:
    """创建后台任务并持有强引用（官方推荐的防 GC 模式）。"""
    task = asyncio.create_task(coro, name=name)
    _BACKGROUND_TASKS.add(task)
    task.add_done_callback(_BACKGROUND_TASKS.discard)

MAX_TASK_HISTORY = 200                      # 任务表历史保留上限

TASK_STATUS_QUEUED = "queued"
TASK_STATUS_RUNNING = "running"
TASK_STATUS_WAITING_APPROVAL = "waiting_approval"  # HITL：暂停等待前端审批
TASK_STATUS_DONE = "done"
TASK_STATUS_FAILED = "failed"
TASK_STATUS_CANCELLED = "cancelled"  # 用户取消（终态；排队/待审/失败可取消）

# 正文素材单篇截断长度（字符）
_MATERIAL_TEXT_LIMIT = 6000


def _now() -> str:
    """任务表时间戳：ISO 8601 + 时区偏移（+00:00）。

    历史实现是无时区的 UTC 字符串，前端 new Date() 会按本地时间解析，
    显示比北京时间早 8 小时；带偏移量后浏览器可直接正确换算。
    """
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _log(message: str) -> None:
    logger.info(f"[article-service] {message}")


MODE_INLINE = "inline"
MODE_WORKER = "worker"


class GeneratorUnavailableError(RuntimeError):
    """生成依赖不可用（LLM_API_KEY 未配置 / langgraph 缺失）。

    message 保持 "generator_unavailable: 原因" 前缀格式，
    API 层据此映射 503 GENERATOR_UNAVAILABLE。
    """

    def __init__(self, reason: str) -> None:
        super().__init__(f"generator_unavailable: {reason}")
        self.reason = reason


class EventBusyError(RuntimeError):
    """同 event 已有进行中任务（携带占用任务的 task_id）。

    message 保持 "event_busy: task_id" 前缀格式，
    API 层据此映射 409 EVENT_GENERATING。
    """

    def __init__(self, task_id: str) -> None:
        super().__init__(f"event_busy: {task_id}")
        self.task_id = task_id


def execution_mode() -> str:
    """任务执行模式：inline（API 进程内执行）或 worker（独立进程执行）。

    独立函数而非内联读配置：worker 模式的测试可以 patch 这个入口。
    """
    return get_settings().ARTICLE_EXECUTION_MODE


def generator_available() -> dict:
    """生成能力可用性：langgraph 依赖是否装好、LLM_API_KEY 是否配置。

    密钥判定必须与生成配置（graph/settings.py 的 GraphSettings）读取同一份
    backend/.env / 环境变量——pydantic-settings 读取后不会写回 os.environ，
    用 os.getenv 会把已配置的密钥误判为「未配置」，导致生成接口一直返回 503
    GENERATOR_UNAVAILABLE。
    """
    deps_ok = True
    deps_error = ""
    try:
        from . import graph_cli as graph_runner  # noqa: F401  懒加载探测
    except Exception as exc:
        deps_ok = False
        deps_error = f"{type(exc).__name__}: {exc}"

    api_key_set = bool(get_settings().LLM_API_KEY.strip())
    return {
        "deps_ok": deps_ok,
        "deps_error": deps_error,
        "api_key_set": api_key_set,
        "ready": deps_ok and api_key_set,
    }


# --------------------------------------------------------------------------- #
# 服务类：一个请求/一段后台工作的会话 + DAO 集合
# --------------------------------------------------------------------------- #

class ArticleService:
    """article 业务服务。DAO 只 flush，commit/rollback 出口在本类。"""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.events = EventDAO(session)
        self.news = NewsDAO(session)
        self.articles = ArticleDAO(session)

    # ---- 话题（event 即"话题"） ----

    async def list_topics(self, limit: int | None = None) -> list[ArticleEvent]:
        """可选话题：已聚合、已有新闻素材的 pending event，按热度排序。"""
        return await self.events.list_pending_materialized(limit=limit)

    async def list_topics_with_sources(self, limit: int = 50) -> dict:
        """话题列表 + 每话题的采集源（一次批量联表查齐，供路由层直接用）。

        返回 {"items": [ArticleEvent...], "sources": {event_id: [源...]}}；
        采集源查询失败降级为空映射（不影响话题列表本身）。
        """
        items = await self.list_topics(limit=limit)
        try:
            sources = await self.news.sources_by_event(
                [int(e.id or 0) for e in items])
        except Exception as exc:
            logger.warning(f"[article-service] 采集源批量查询降级为空："
                           f"{type(exc).__name__}: {exc}")
            sources = {}
        return {"items": items, "sources": sources}

    async def list_all_topics(self, limit: int = 100) -> list[ArticleEvent]:
        """全部话题（含已生成过文章的），供管理端回看。"""
        return await self.events.list_all(limit=limit)

    async def get_material(self, event_id: int) -> EventMaterial | None:
        """生成素材：事件本体 + 关联新闻正文（每篇截断，标题兜底链接）。"""
        event = await self.events.get_by_id(event_id)
        if event is None:
            return None
        material = EventMaterial.from_event(event)
        news_rows = await self.news.list_by_rel(event_id)
        contents: list[str] = []
        thumbnails: list[str] = []
        for row in news_rows:
            text = str(row.text or "").strip()
            if len(text) > _MATERIAL_TEXT_LIMIT:
                text = text[:_MATERIAL_TEXT_LIMIT] + "……（正文已截断）"
            title = str(row.title or "").strip()
            contents.append(f"【{title}】\n{text}" if title else text)
            thumb = str(row.thumbnail or "").strip()
            if thumb:
                thumbnails.append(thumb)
        material.source_contents = contents
        material.thumbnails = thumbnails
        if not material.source_urls:
            material.source_urls = [str(row.news_url) for row in news_rows]
        return material

    # ---- 文章查询 ----

    async def list_articles(self, event_id: int | None = None,
                            limit: int = 20) -> list[Article]:
        """文章列表；event_id 给定则只看该事件，默认只看当前版本。"""
        return await self.articles.list_articles(event_id=event_id, limit=limit)

    async def get_article(self, article_id: str) -> Article | None:
        """按主键（UUIDv7 字符串）取文章。"""
        return await self.articles.get_by_id(article_id)

    # ---- 生成结果落库（后台协程调用，独立会话） ----

    async def save_generation_result(self, material: EventMaterial, thread_id: str,
                                     article_id: str, state: dict, model_name: str) -> str:
        """把工作流最终 state 写入 article 表，并同步 event 状态；返回文章 id。

        article_id 是任务登记时预生成的 UUIDv7 字符串（Article 主键即它）；
        落库前做配图后处理（illustrate）：素材有图时选出封面并把插图
        均匀插入正文与多平台文章版本；无图则原样保存。
        """
        from . import illustrate

        event_status = "done" if state.get("final_review") == "pass" else "review"
        state = illustrate.illustrate_state(
            state, material.images, material.thumbnails)
        saved_id = await self.articles.save_new_version({
            "event_id": material.id,
            "id": article_id,
            "thread_id": thread_id,
            "event_title": material.event_title,
            "outline": state.get("outline", ""),
            "draft": state.get("draft", ""),
            "multi_platform": state.get("multi_platform") or {},
            "check_report": state.get("check_report", ""),
            "final_article": state.get("final_article", ""),
            "cover_image": state.get("cover_image", ""),
            "images": material.images,
            "source_urls": material.source_urls,
            "model": model_name,
            "status": event_status,
        })
        if article_id:
            await self.events.mark_status(material.id, event_status)
        await self.session.commit()
        # 文章/事件状态落库：失效文章列表与话题列表缓存，让新结果立即可见
        caching.articles.clear()
        caching.topics.clear()
        return article_id


# --------------------------------------------------------------------------- #
# 任务表读写（每个状态变更一个独立短事务，后台协程不占用请求会话）
# --------------------------------------------------------------------------- #

async def _register_task(event_id: int, event_title: str,
                         thread_id: str = "", article_id: str = "",
                         need_review: bool = True) -> GenerationTask:
    """在任务表登记一个 queued 任务并返回公共视图。"""

    task_id = f"gen_{int(time.time() * 1000)}_{uuid7()}"
    async with session_scope() as session:
        dao = TaskDAO(session)
        row = await dao.create_task(
            task_id, event_id, event_title, _now(), thread_id, article_id,
            need_review=need_review,
        )
        await dao.prune(MAX_TASK_HISTORY)
    _log(f"任务已登记：{task_id} event={event_id}")
    return GenerationTask.from_row(row)


async def _update_task(task_id: str, **fields) -> None:
    """局部更新任务字段（字段名对应表列）；任务不存在时静默忽略。"""

    async with session_scope() as session:
        await TaskDAO(session).patch(task_id, fields)


async def _get_task_snapshot(task_id: str) -> GenerationTask | None:

    async with session_scope() as session:
        row = await TaskDAO(session).get_by_task_id(task_id)
    return GenerationTask.from_row(row) if row is not None else None


async def _task_in_progress(event_id: int) -> str:
    """返回该 event 进行中任务的 task_id；无则空串。"""

    async with session_scope() as session:
        row = await TaskDAO(session).in_progress_for_event(event_id)
    return row.task_id if row is not None else ""


async def _clear_tasks() -> None:
    """测试隔离用：清空任务表（生产不会调用）。"""
    from sqlalchemy import delete

    async with session_scope() as session:
        await session.exec(delete(ArticleGenerationTask))


async def _pause_for_review(task_id: str, interrupt: dict, thread_id: str,
                            step_name: str) -> str:
    """把任务写入待审状态（HITL 暂停点）。

    正常分段执行（_apply_step_result）与进程重启恢复（recover_stale_tasks
    探测到未答复的 interrupt）共用这一条写库路径，保证审批卡字段一致。
    """
    await _update_task(
        task_id,
        status=TASK_STATUS_WAITING_APPROVAL,
        thread_id=thread_id,
        current_step=str(step_name),
        review_stage=str(interrupt.get("stage", "")),
        review_title=str(interrupt.get("title", "")),
        review_content=str(interrupt.get("content", "")),
        review_options=[str(o) for o in (interrupt.get("options") or [])],
    )
    _log(f"任务等待审核：{task_id} stage={interrupt.get('stage')}")
    return TASK_STATUS_WAITING_APPROVAL


async def _apply_step_result(task_id: str, result: dict, ctx: dict) -> str:
    """把 run_graph_step 的结果落到任务表，返回新的 status。

    paused：写入待审信息与当前节点，任务转 waiting_approval 等前端审批；
    done  ：暂存 state 到 ctx，由 _finalize_done 落库；
    error ：标记失败并记录错误。
    """
    status = result["status"]
    if status == "paused":
        interrupt = dict(result.get("interrupt") or {})
        if not interrupt.get("stage"):
            interrupt["stage"] = str(result.get("stage", ""))
        return await _pause_for_review(
            task_id, interrupt, ctx["thread_id"],
            result.get("last_node") or interrupt.get("stage") or "review",
        )

    if status == "done":
        state = result.get("state") or {}
        if not state:
            return await _fail_task(task_id, "生成流程未产出结果")
        ctx["final_state"] = state
        return "NEEDS_FINALIZE"

    return await _fail_task(task_id, result.get("error_msg") or "生成流程失败")


async def _fail_task(task_id: str, message: str) -> str:
    await _update_task(task_id, status=TASK_STATUS_FAILED, finished_at=_now(),
                       current_step="failed", error=message)
    _log(f"任务失败：{task_id} {message}")
    return TASK_STATUS_FAILED


async def _finalize_done(task_id: str, ctx: dict) -> str:
    """把已完成的 state 落库并标记任务完成（async：含 DB IO）。

    幂等护栏：worker 崩溃在「落库完成」与「状态写库」之间时，接管方续跑
    会再次到达这里——已 done 的任务直接跳过，不产生重复文章版本。
    """
    from .graph.service import get_graph_service

    snapshot = await _get_task_snapshot(task_id)
    if snapshot is not None and snapshot.status == TASK_STATUS_DONE:
        _log(f"任务已完成，跳过重复落库：{task_id}")
        return TASK_STATUS_DONE

    state = ctx["final_state"]
    async with session_scope() as session:
        svc = ArticleService(session)
        article_id = await svc.save_generation_result(
            ctx["material"], ctx["thread_id"], ctx["article_id"],
            state, get_graph_service().model,
        )
    await _update_task(
        task_id,
        status=TASK_STATUS_DONE,
        finished_at=_now(),
        thread_id=ctx["thread_id"],
        article_id=article_id,
        current_step="done",
    )
    _log(f"任务完成：{task_id} article={article_id}")
    return TASK_STATUS_DONE


async def _load_run_ctx(task_id: str) -> dict | None:
    """从任务表重建运行上下文：thread_id / article_id 读表，素材凭 event_id 重读。

    这是「无内存状态」的关键：暂停与恢复是两次独立 HTTP 请求，甚至可能跨进程
    重启。只要任务表在、checkpointer 在，就能重建出与首次相同的执行上下文。
    """

    async with session_scope() as session:
        row = await TaskDAO(session).get_by_task_id(task_id)
    if row is None:
        return None
    material = await get_material_cached(row.event_id)
    if material is None:
        return None
    return {
        "material": material,
        "thread_id": row.thread_id,
        "article_id": row.article_id,
    }


# 一段工作流的总尝试次数与重试退避：LLM 调用自身有 LLM_RETRIES，
# 这里兜的是 DB/checkpoint 层的瞬时故障（Postgres 重启、网络抖动导致的
# OperationalError: server closed the connection unexpectedly 等）。
SEGMENT_MAX_ATTEMPTS = 3
SEGMENT_RETRY_DELAY = 3.0


async def _has_checkpoint(thread_id: str, executor=None) -> bool:
    """thread 是否已有 LangGraph checkpoint（可断点续跑）。

    executor：调用方的工作线程池（worker 传入自己的 ThreadPoolExecutor）；
    None 时走统一阻塞任务线程池（inline 模式，core.thread_pool）。
    """
    from .graph.service import get_graph_service

    try:
        return bool(await run_blocking(
            get_graph_service().has_checkpoint, thread_id, executor=executor))
    except Exception:
        return False


async def probe_resume_plan(thread_id: str, event_id: int, need_review: bool,
                            executor=None, label: str = "任务 ") -> dict:
    """统一规划断点续跑动作（inline 启动恢复 / 手动重试 / worker 领取共用）。

    探测 thread 的 checkpoint 与未答复 interrupt，返回规划结果：
        {"action": "review", "interrupt": {...}}  停在未答复 interrupt → 还原审批卡；
        {"action": "resume", "step_input": None}  有 checkpoint 无 interrupt → 断点续跑；
        {"action": "fresh",  "step_input": {...}} 无 checkpoint → 从头跑首段；
        {"action": "fail",   "reason": "..."}     素材已被清理，任务无法继续。

    此前 recover_stale_tasks / retry_task / worker._plan_task 各维护一份
    相同决策树，行为细节已开始漂移（探测线程池、失败文案不一致）——
    现在收敛到这一个函数，executor 注入各自的线程池。
    """
    from .graph.service import get_graph_service

    svc = get_graph_service()
    has_cp = False
    interrupt: dict | None = None
    if thread_id:
        try:
            has_cp = await _has_checkpoint(thread_id, executor)
            if has_cp:
                interrupt = await run_blocking(
                    svc.pending_interrupt, thread_id, executor=executor)
        except Exception as exc:
            _log(f"{label}检查点探测失败：{type(exc).__name__}: {exc}")

    if interrupt:
        return {"action": "review", "interrupt": interrupt}
    if has_cp:
        return {"action": "resume", "step_input": None}
    material = await get_material_cached(event_id)
    if material is None:
        return {"action": "fail", "reason": "话题素材已被清理，无法继续生成"}
    return {"action": "fresh",
            "step_input": svc.initial_state(material.model_dump(),
                                            need_review=bool(need_review))}


async def run_generation_segment(task_id: str, step_input: dict | object | None,
                                 executor=None, serialize: bool = True) -> str:
    """执行一段工作流并更新任务状态，返回新的 status。

    step_input：首次为 initial state dict；resume 由 GraphService.resume_command
    构造；None 表示从最后 checkpoint 续跑。

    executor：执行 LangGraph 段的线程池（concurrent.futures.Executor）。
        inline 模式传 None（默认线程）；worker 进程传自己的
        ThreadPoolExecutor——这就是「线程池执行 langgraph 任务」的接缝，
        FastAPI 路由层与 worker 线程传不同参数、共用同一实现。

    serialize：是否用进程内全局锁串行（inline 模式 True，LLM 网关单并发）；
        worker 模式传 False，并发度由线程池大小决定。

    瞬时故障重试：LangGraph 在每个节点执行前落 checkpoint，节点失败时
    checkpoint 停在「该节点执行前」——重试改传 None 即可从报错节点继续，
    已完成的节点不会重复消耗 LLM 调用。重试耗尽才标记失败。
    """
    from .graph.service import get_graph_service

    svc = get_graph_service()
    ctx = await _load_run_ctx(task_id)
    if ctx is None or not ctx["thread_id"]:
        return await _fail_task(task_id, "任务记录或检查点标识丢失，请重新生成")

    snapshot = await _get_task_snapshot(task_id)
    running_fields = {
        "status": TASK_STATUS_RUNNING,
        "current_step": "running",
        # 心跳：worker 失联接管 / 运行可观测性都看这个字段（段级粒度）
        "heartbeat_at": _now(),
    }
    if snapshot is not None and not snapshot.started_at:
        running_fields["started_at"] = _now()
    await _update_task(task_id, **running_fields)

    first_input = step_input
    result: dict = {}
    for attempt in range(1, SEGMENT_MAX_ATTEMPTS + 1):
        try:
            lock_ctx = _GENERATION_LOCK if serialize else contextlib.nullcontext()
            async with lock_ctx:
                result = await run_blocking(
                    svc.run_step, step_input, ctx["thread_id"], executor=executor)
        except Exception as exc:
            result = {"status": "error", "state": {}, "interrupt": None,
                      "error_msg": f"{type(exc).__name__}: {exc}"}
        if result.get("status") != "error" or attempt >= SEGMENT_MAX_ATTEMPTS:
            break
        # 瞬时故障：退避后从断点续跑；thread 还没有任何 checkpoint（首段
        # 就失败且没落上）时退回用原始输入重试
        await asyncio.sleep(SEGMENT_RETRY_DELAY * attempt)
        step_input = None if await _has_checkpoint(ctx["thread_id"], executor) else first_input
        _log(f"任务 {task_id} 第 {attempt} 次执行失败，"
             f"{'从断点续跑' if step_input is None else '从头重试'}："
             f"{result.get('error_msg')}")

    # 段结束：记录执行到的节点 + 刷新心跳（无论成败，接管方据此判断失联）
    await _update_task(
        task_id,
        current_step=str(result.get("last_node") or result.get("stage")
                         or result.get("status") or "running"),
        heartbeat_at=_now(),
    )

    new_status = await _apply_step_result(task_id, result, ctx)
    if new_status == "NEEDS_FINALIZE":
        return await _finalize_done(task_id, ctx)
    return new_status


async def generate_for_event(event_id: int, need_review: bool | None = None) -> GenerationTask:
    """为指定 event 启动一次文章生成；立即返回任务快照。

    need_review：是否人工审核；None 时读全局配置 ARTICLE_HITL_ENABLED，
    请求显式传值则优先（前端可按次开关审核）。
    异常语义（由 API 层转成对应状态码）：
        LookupError   event 不存在或没有素材
        RuntimeError  已有进行中任务 / 生成依赖不可用
    """
    availability = generator_available()
    if not availability["ready"]:
        reason = ("LLM_API_KEY 未配置" if availability["deps_ok"]
                  else availability["deps_error"])
        raise GeneratorUnavailableError(reason)

    material = await get_material_cached(event_id)
    if material is None:
        raise LookupError(f"event={event_id} 不存在")
    if not material.source_contents and not material.source_urls:
        raise LookupError(f"event={event_id} 没有可用的新闻素材")

    existing = await _task_in_progress(event_id)
    if existing:
        raise EventBusyError(existing)

    from .graph.service import get_graph_service  # 懒加载

    if need_review is None:
        need_review = bool(get_settings().ARTICLE_HITL_ENABLED)

    thread_id = f"event_{event_id}_{uuid7()}"
    article_id = str(uuid7())
    # thread_id / article_id 随任务一起落表：后续每段从表中读，不存内存。
    task = await _register_task(event_id, material.event_title, thread_id,
                                article_id, need_review=bool(need_review))
    _log(f"任务已提交：{task.task_id} event={event_id}《{task.event_title}》"
         f" need_review={need_review}")

    # worker 模式：写表即投递，独立 worker 进程轮询领取执行（见 worker.py）
    if execution_mode() == MODE_WORKER:
        return await _get_task_snapshot(task.task_id) or task

    # inline 模式：首段（生成大纲）是长耗时 LLM 调用，必须在后台任务里跑，
    # 否则 POST 会阻塞到大纲生成完，前端 15s fetch 超时会误报失败。
    svc = get_graph_service()

    async def _run_first_segment() -> None:
        await run_generation_segment(
            task.task_id,
            svc.initial_state(material.model_dump(), need_review=bool(need_review)),
        )

    _spawn_background(
        _run_first_segment(), name=f"article-gen-first-{event_id}")
    return await _get_task_snapshot(task.task_id) or task


async def resume_generation(task_id: str, decision: str, suggest: str = "") -> GenerationTask:
    """前端审批后，从暂停点恢复工作流继续跑。

    decision: pass / modify / reject（由 API 层校验）；suggest 为修改意见。
    返回更新后的任务快照。异常语义：LookupError 任务不存在 / 不在等待态；
    RuntimeError 并发冲突。

    worker 模式：不在这里执行——把审批决定写进任务表（review_decision/
    review_suggest）并置回 queued，相当于向队列投递一条「恢复指令」，
    worker 领取后构造 resume Command 从断点继续（消费后清空决定字段）。
    """
    task = await _get_task_snapshot(task_id)
    if task is None:
        raise LookupError(f"任务不存在：{task_id}")
    if task.status != TASK_STATUS_WAITING_APPROVAL:
        raise RuntimeError(f"任务不在等待审核状态：{task.status}")

    if execution_mode() == MODE_WORKER:
        await _update_task(
            task_id,
            status=TASK_STATUS_QUEUED,
            current_step="review_submitted",
            review_decision=decision,
            review_suggest=suggest,
        )
        _log(f"审批决定已入队：{task_id} decision={decision}（等待 worker 领取恢复）")
        return await _get_task_snapshot(task_id) or task

    # inline 模式：下一段生成是数分钟级 LLM 调用，必须后台执行、POST 立即返回：
    # 同步等待会撞上前端 15s fetch 超时，被误报为「网络错误」，
    # 而工作流其实还在正常跑（前端却已标记失败并停轮询）。
    from .graph.service import get_graph_service

    step_input = get_graph_service().resume_command(decision, suggest)
    await _update_task(task_id, status=TASK_STATUS_RUNNING, current_step="running")

    async def _run_resume_segment() -> None:
        await run_generation_segment(task_id, step_input)

    _spawn_background(
        _run_resume_segment(), name=f"article-gen-resume-{task_id}")
    return await _get_task_snapshot(task_id) or task


async def get_material_cached(event_id: int) -> EventMaterial | None:
    """为 generate_for_event 开临时会话读素材（后台触发入口使用）。"""

    async with session_scope() as session:
        return await ArticleService(session).get_material(event_id)


async def get_task(task_id: str) -> GenerationTask | None:
    """查询单个任务（前端轮询入口，直接查表）。"""
    return await _get_task_snapshot(task_id)


async def list_tasks(limit: int = 20) -> list[GenerationTask]:
    """最近任务列表（新的在前，查表）。"""

    async with session_scope() as session:
        rows = await TaskDAO(session).list_recent(limit)
    return [GenerationTask.from_row(row) for row in rows]


async def task_in_progress(event_id: int) -> bool:
    return bool(await _task_in_progress(event_id))


async def in_progress_event_ids(event_ids: list[int]) -> set[int]:
    """批量：有进行中任务的事件 id 集合（话题列表一次查齐，替代逐条 N+1）。"""
    async with session_scope() as session:
        return await TaskDAO(session).in_progress_event_ids(event_ids)


async def recover_stale_tasks() -> int:
    """服务启动时接续上次进程遗留的 running/queued 任务（断点续跑）。

    仅 inline 模式执行：worker 模式下接管由 worker 进程的心跳扫描负责
    （API 进程不抢任务的执行权，避免与 worker 双重消费）。

    处理策略（尽量从报错节点继续，而不是一律标失败让用户重来）：
      - checkpoint 停在未答复的 interrupt：还原成 waiting_approval，等前端审批；
      - checkpoint 存在：传 None 续跑，LangGraph 重跑最后未完成的节点；
      - 无 checkpoint（queued 或首段没跑过）：凭任务表的 need_review 从头跑首段；
      - 素材已被清理：标记失败并写明原因；
      - waiting_approval 不动——本就在等前端审批。
    返回接续（或还原待审）的任务数。
    """
    if execution_mode() == MODE_WORKER:
        _log("worker 模式：启动恢复由独立 worker 进程接管，API 跳过")
        return 0

    async with session_scope() as session:
        rows = await TaskDAO(session).list_stale()

    resumed = 0
    for row in rows:
        plan = await probe_resume_plan(
            row.thread_id or "", row.event_id, bool(row.need_review),
            label=f"任务 {row.task_id} ")

        if plan["action"] == "review":
            # 进程死在「工作流已暂停等审核」与「任务状态写库」之间：还原审批卡
            interrupt = plan["interrupt"]
            await _pause_for_review(
                row.task_id, interrupt, row.thread_id or "",
                str(interrupt.get("stage", "")) or "review",
            )
            resumed += 1
            continue
        if plan["action"] == "fail":
            await _fail_task(row.task_id, "服务重启后话题素材已被清理，无法继续生成")
            continue

        # resume（有 checkpoint，传 None 断点续跑）/ fresh（从头跑首段）
        _log(f"启动恢复：接续任务 {row.task_id}（{row.status} -> running）")
        _spawn_background(
            run_generation_segment(row.task_id, plan["step_input"]),
            name=f"article-gen-recover-{row.task_id}",
        )
        resumed += 1

    if resumed:
        _log(f"启动恢复：{resumed} 个中断任务已接续执行")
    return resumed


async def retry_task(task_id: str) -> GenerationTask:
    """失败任务重试：有 checkpoint 从报错节点续跑，否则从头跑首段。

    用户在任务中心点「重试」的入口。异常语义：
    LookupError 任务不存在；RuntimeError 任务不是失败态 / 同 event 已有进行中任务。

    worker 模式：仅把任务置回 queued（清错误与领用痕迹），断点续跑的
    规划由 worker 领取时根据 checkpoint 现场决定。
    """
    task = await _get_task_snapshot(task_id)
    if task is None:
        raise LookupError(f"任务不存在：{task_id}")
    if task.status != TASK_STATUS_FAILED:
        raise RuntimeError(f"任务不是失败状态，无法重试：{task.status}")
    existing = await _task_in_progress(task.event_id)
    if existing:
        raise EventBusyError(existing)

    if execution_mode() == MODE_WORKER:
        await _update_task(
            task_id, status=TASK_STATUS_QUEUED, error="", finished_at="",
            current_step="queued", claimed_by="", heartbeat_at="",
        )
        _log(f"失败任务已重新入队：{task_id}（等待 worker 领取）")
        return await _get_task_snapshot(task_id) or task

    plan = await probe_resume_plan(
        task.thread_id or "", task.event_id, bool(task.need_review),
        label=f"任务 {task_id} ")
    if plan["action"] == "review":
        # 失败其实停在了审核点（状态写库前进程挂了）：还原审批卡即可
        interrupt = plan["interrupt"]
        await _pause_for_review(
            task_id, interrupt, task.thread_id,
            str(interrupt.get("stage", "")) or "review",
        )
        return await _get_task_snapshot(task_id) or task
    if plan["action"] == "fail":
        raise LookupError("话题素材已被清理，无法重试")

    await _update_task(task_id, status=TASK_STATUS_RUNNING, error="",
                       finished_at="", current_step="running")
    _spawn_background(
        run_generation_segment(task_id, plan["step_input"]),
        name=f"article-gen-retry-{task_id}",
    )
    return await _get_task_snapshot(task_id) or task


async def cancel_task(task_id: str) -> GenerationTask:
    """取消任务（明确语义：取消 ≠ 断开 HTTP 请求）。

    可取消：queued（还没跑/等待 worker 领取）、waiting_approval（停在审核
    断点）、failed；cancelled 重复取消幂等返回。
    不可取消：running（当前段是数分钟级 LLM 调用，无法安全中断——等它自然
    落到 waiting_approval/done/failed 后再取消）、done（已完结）。

    cancelled 为终态：worker 不领取（list_claimable 只认 queued/running），
    也不算 event 占用（in_progress_for_event 不含 cancelled），同 event
    可重新发起新任务；已存在的 LangGraph checkpoint 保留（不删数据）。
    异常语义：LookupError 任务不存在；RuntimeError 当前状态不可取消。
    """
    task = await _get_task_snapshot(task_id)
    if task is None:
        raise LookupError(f"任务不存在：{task_id}")
    if task.status == TASK_STATUS_CANCELLED:
        return task  # 幂等
    if task.status in (TASK_STATUS_RUNNING, TASK_STATUS_DONE):
        raise RuntimeError(
            f"任务当前状态不可取消：{task.status}"
            + ("（执行中的段无法安全中断，请等它结束后再取消）"
               if task.status == TASK_STATUS_RUNNING else ""))

    await _update_task(
        task_id,
        status=TASK_STATUS_CANCELLED,
        finished_at=_now(),
        current_step="cancelled",
        error="已由用户取消",
        # 清掉待消费的审批决定，避免 worker 领取语义混淆（cancelled 不领取，
        # 双保险）；审批卡字段保留，前端仍可回看当时内容
        review_decision="",
        review_suggest="",
    )
    _log(f"任务已取消：{task_id}（原状态 {task.status}）")
    return await _get_task_snapshot(task_id) or task


# 存量时间列升级清单：表名 -> 需改为 timestamptz 的列（名称已统一 *_at）
_TIME_COLUMNS: dict[str, tuple[str, ...]] = {
    "article_topic": ("fetched_at",),
    "article_event": ("first_seen", "last_seen"),
    "article_news": ("created_at",),
    "article": ("created_at", "updated_at"),
}

# 时间列重命名清单（*_time -> *_at 统一）：表 -> [(旧列, 新列)]
_RENAME_COLUMNS: dict[str, tuple[tuple[str, str], ...]] = {
    "article_topic": (("fetch_time", "fetched_at"),),
    "article_news": (("create_time", "created_at"),),
    "article": (("create_time", "created_at"), ("update_time", "updated_at")),
}


async def migrate_rename_columns() -> None:
    """把存量 *_time 时间列重命名为 *_at（幂等，只对 Postgres 执行）。

    新库由 create_all 直接建新名；旧库用 RENAME COLUMN（原值原类型不变，
    后续 timestamptz 升级继续作用于新名）。旧列不存在则跳过。
    """
    from sqlalchemy import text
    from sqlalchemy import inspect as sa_inspect
    from ..core.database import get_engine

    engine = get_engine()
    if engine.url.get_backend_name() != "postgresql":
        return
    async with engine.begin() as conn:
        for table, pairs in _RENAME_COLUMNS.items():
            existing = await conn.run_sync(
                lambda sync, t=table: {
                    c["name"] for c in sa_inspect(sync).get_columns(t)})
            if not existing:
                continue  # 新库（表还没建）直接跳过
            for old, new in pairs:
                if old not in existing:
                    continue  # 已迁移或新库
                if new in existing:
                    _log(f"列重命名跳过（新旧列并存）：{table}.{old} -> {new}")
                    continue
                try:
                    await conn.execute(text(
                        f"ALTER TABLE {table} RENAME COLUMN {old} TO {new}"))
                    existing.discard(old)
                    existing.add(new)
                    _log(f"时间列已重命名：{table}.{old} -> {new}")
                except Exception as exc:
                    _log(f"列重命名跳过 {table}.{old}：{type(exc).__name__}: {exc}")


async def migrate_time_columns() -> None:
    """把存量 Postgres 时间列从 naive timestamp 升级为 timestamptz（幂等）。

    背景：历史模型存 naive UTC（无时区标记），DB 里数值比北京时间少 8 小时，
    排查问题时极易误读。新库由 create_all 直接建成带时区类型；已存在的列
    create_all 不会改结构，这里显式 ALTER，原值按 UTC 解释（USING ... AT TIME
    ZONE 'UTC'）。只升级 naive 列（先查 information_schema），已是 timestamptz
    的列不动，避免二次 AT TIME ZONE 换算引入偏移。SQLite（内存/降级引擎）跳过。
    """
    from sqlalchemy import text
    from ..core.database import get_engine

    engine = get_engine()
    if engine.url.get_backend_name() != "postgresql":
        return
    async with engine.begin() as conn:
        for table, columns in _TIME_COLUMNS.items():
            for column in columns:
                try:
                    res = await conn.execute(text(
                        "SELECT data_type FROM information_schema.columns "
                        "WHERE table_name = :t AND column_name = :c "
                        "AND table_schema = current_schema()",
                    ), {"t": table, "c": column})
                    if res.scalar() != "timestamp without time zone":
                        continue  # 已带时区或列不存在（新库 create_all 已建对）
                    sql = (
                        f"ALTER TABLE {table} ALTER COLUMN {column} "
                        f"TYPE timestamptz USING {column} AT TIME ZONE 'UTC'"
                    )
                    await conn.execute(text(sql))
                    _log(f"时间列已升级为 timestamptz：{table}.{column}")
                except Exception as exc:
                    # 迁移失败不阻断启动：最坏情况是旧列继续存 naive UTC
                    _log(f"时间列迁移跳过 {table}.{column}：{type(exc).__name__}: {exc}")


async def migrate_article_columns() -> None:
    """给存量 article 表补 cover_image 列（幂等，只对 Postgres 执行）。

    create_all 只建表不加列：历史库的 article 没有 cover_image 列，
    配图后处理落库时需要它。
    """
    from sqlalchemy import text
    from ..core.database import get_engine

    engine = get_engine()
    if engine.url.get_backend_name() != "postgresql":
        return
    async with engine.begin() as conn:
        try:
            await conn.execute(text(
                "ALTER TABLE article "
                "ADD COLUMN IF NOT EXISTS cover_image TEXT NOT NULL DEFAULT ''",
            ))
            _log("article 表 cover_image 列就绪")
        except Exception as exc:
            _log(f"article 表列迁移跳过：{type(exc).__name__}: {exc}")


async def migrate_article_pk_uuid() -> None:
    """article 表主键从「int 自增 + uuid 字段」重建为「UUIDv7 主键」（幂等）。

    主键类型无法 ALTER，采用读取-重建-回插：
        1. 检测 article 表是否仍含 uuid 列（旧 schema 标志）；
        2. 读出全部行（旧列名 create_time/update_time 兼容取值）；
        3. DROP TABLE 后由 create_all 按新模型建表；
        4. 回插：id 取原 uuid 列值（为空则生成新 uuid7），时间列对位迁移。

    只对 Postgres 执行；SQLite（内存/测试库）每次 create_all 即新 schema。
    """
    from uuid import UUID as _PyUUID

    from sqlalchemy import inspect as sa_inspect, text
    from ..core.database import get_engine, init_tables, session_scope
    from .models import Article

    engine = get_engine()
    if engine.url.get_backend_name() != "postgresql":
        return
    async with engine.begin() as conn:
        cols = await conn.run_sync(
            lambda sync: {c["name"] for c in sa_inspect(sync).get_columns("article")})
    if not cols or "uuid" not in cols:
        return  # 新库（未建表）或已迁移

    async with engine.connect() as conn:
        rows = (await conn.execute(text("SELECT * FROM article"))).mappings().all()
    _log(f"article 表主键迁移：读取 {len(rows)} 行（旧 schema int id + uuid）")

    async with engine.begin() as conn:
        await conn.execute(text("DROP TABLE article"))
    await init_tables(engine)  # 按新模型建 article（UUIDv7 主键）

    def _dt(row, *names):
        for name in names:
            if row.get(name) is not None:
                return row[name]
        return None

    async with session_scope() as session:
        for row in rows:
            raw_id = str(row.get("uuid") or "").strip()
            try:
                pk = _PyUUID(raw_id) if raw_id else uuid7()
            except ValueError:
                pk = uuid7()
            session.add(Article(
                id=pk,
                event_id=int(row.get("event_id") or 0),
                event_title=row.get("event_title"),
                outline=row.get("outline") or "",
                draft=row.get("draft") or "",
                multi_platform=row.get("multi_platform") or {},
                check_report=row.get("check_report") or "",
                final_article=row.get("final_article") or "",
                cover_image=row.get("cover_image") or "",
                images=row.get("images") or [],
                source_urls=row.get("source_urls") or [],
                model=row.get("model") or "",
                status=row.get("status") or "drafted",
                is_current=bool(row.get("is_current", True)),
                thread_id=row.get("thread_id"),
                created_at=_dt(row, "created_at", "create_time"),
                updated_at=_dt(row, "updated_at", "update_time"),
            ))
    _log("article 表主键迁移完成（uuid 列已并入 UUIDv7 主键 id）")


async def migrate_task_article_id() -> None:
    """任务表 article 引用统一：删 int article_id，uuid 列改名接管（幂等）。

    旧 schema：article_id INTEGER + article_uuid VARCHAR。
    新 schema：article_id VARCHAR（存 article 主键 UUIDv7 字符串）。
    Postgres：DROP COLUMN article_id 后 RENAME article_uuid -> article_id。
    """
    from sqlalchemy import inspect as sa_inspect, text
    from ..core.database import get_engine

    engine = get_engine()
    if engine.url.get_backend_name() != "postgresql":
        return
    table = "article_generation_task"
    async with engine.begin() as conn:
        cols = await conn.run_sync(
            lambda sync: {c["name"] for c in sa_inspect(sync).get_columns(table)})
        if not cols or "article_uuid" not in cols:
            return  # 新库或已迁移
        try:
            await conn.execute(text(
                f"ALTER TABLE {table} DROP COLUMN article_id"))
            await conn.execute(text(
                f"ALTER TABLE {table} RENAME COLUMN article_uuid TO article_id"))
            _log("任务表 article 引用已统一为 article_id（UUIDv7 字符串）")
        except Exception as exc:
            _log(f"任务表 article_id 迁移跳过：{type(exc).__name__}: {exc}")


async def migrate_task_columns() -> None:
    """给存量任务表补 worker 队列化所需列（幂等，只对 Postgres 执行）。

    create_all 只建表不加列：历史库的 article_generation_task 没有
    need_review / review_decision / review_suggest / claimed_by /
    heartbeat_at 列，worker 模式的领取协议依赖它们。
    """
    from sqlalchemy import text
    from ..core.database import get_engine

    engine = get_engine()
    if engine.url.get_backend_name() != "postgresql":
        return
    columns: tuple[tuple[str, str], ...] = (
        ("need_review", "BOOLEAN NOT NULL DEFAULT TRUE"),
        ("review_decision", "VARCHAR(32) NOT NULL DEFAULT ''"),
        ("review_suggest", "TEXT NOT NULL DEFAULT ''"),
        ("claimed_by", "VARCHAR(64) NOT NULL DEFAULT ''"),
        ("heartbeat_at", "VARCHAR(40) NOT NULL DEFAULT ''"),
    )
    async with engine.begin() as conn:
        for name, ddl in columns:
            try:
                await conn.execute(text(
                    f"ALTER TABLE article_generation_task "
                    f"ADD COLUMN IF NOT EXISTS {name} {ddl}"
                ))
            except Exception as exc:
                _log(f"任务表列迁移跳过 {name}：{type(exc).__name__}: {exc}")
    _log("任务表 worker 队列化列就绪（need_review/review_*/claimed_by/heartbeat_at）")

