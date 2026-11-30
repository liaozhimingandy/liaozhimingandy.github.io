"""统一应用生命周期：FastAPI / Standalone / Worker 三种入口共享的初始化与释放。

对应官方 Application Structure 的生命周期思想——一套初始化逻辑，三种运行
方式复用，避免每个入口手写一遍导致行为漂移：

    FastAPI    main.py lifespan   = async with create_application(): + 调度器/门户种子
    Worker     python -m app.article.worker = async with create_application(): + 消费循环
    Standalone standalone/run_workflow.py   = async with create_application(): + 一次性执行

初始化顺序（显式化「惰性单例」的建立时机）：
    1. Settings      隐式（core.config 在 import 时读 .env / 环境变量）
    2. Database      init_db（SQLModel create_all + 降级内存库兜底）
    3. 迁移          任务表/时间列/article 列幂等补列（存量库）
    4. Checkpointer  惰性单例（Postgres 连接池 / SQLite / Memory）
    5. Graph         get_graph() 显式预热编译（compile 全进程只发生一次）
    6. Runtime/Service  GraphService 与 ArticleService 均无状态门面，
       首次调用即就绪，无需在此构造

释放顺序（与初始化逆序）：
    1. 统一线程池（等在跑的阻塞段收尾，超时放弃）
    2. Checkpointer 连接池（psycopg_pool / sqlite 连接）
    3. 数据库引擎

约束：graph 与 GraphService 是共享的无状态对象——这里不保存、也不允许
任何模块把某个任务的 State、用户信息或可变配置挂到单例上；任务级数据
只存在于任务表与 LangGraph checkpointer（按 thread_id 隔离）。
"""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import AsyncIterator

from .logger import logger


@dataclass
class ApplicationRuntime:
    """应用运行时句柄：三种入口共用的已就绪资源视图。

    只暴露无状态的共享对象（graph）；任务级状态一律经任务表与
    checkpointer 存取，不放在这里。
    """

    graph: object            # 编译后的 StateGraph 单例（全进程仅此一份）


@asynccontextmanager
async def create_application() -> AsyncIterator[ApplicationRuntime]:
    """统一初始化/释放入口。

    用法：
        async with create_application() as rt:
            ...  # 业务逻辑（rt.graph 为已编译的工作流单例）
        # 退出时自动释放 checkpointer 连接池与数据库引擎
    """
    from . import database
    from .thread_pool import get_thread_pool, shutdown_thread_pool
    from ..article import service as article_service
    from ..article.graph import saver
    from ..article.graph.builder import get_graph

    # ---- 初始化 ----
    if not await database.init_db():
        logger.warning("[lifecycle] 数据库不可用，已降级 SQLite 内存库（数据不落盘）")
    await article_service.migrate_rename_columns()   # *_time -> *_at 统一（先于 timestamptz 升级）
    await article_service.migrate_time_columns()   # 存量时间列升级 timestamptz
    await article_service.migrate_article_columns()  # article.cover_image
    await article_service.migrate_task_columns()   # 任务表幂等补列（存量库）
    await article_service.migrate_article_pk_uuid()  # article 主键 UUIDv7 化
    await article_service.migrate_task_article_id()  # 任务表 article 引用统一
    get_thread_pool()                              # 阻塞任务线程池预热（惰性单例）
    graph = get_graph()                            # 显式预热：compile 只此一次
    logger.info("[lifecycle] 应用初始化完成（database/migrations/thread-pool/graph 就绪）")

    yield ApplicationRuntime(graph=graph)

    # ---- 释放（与初始化逆序：先让在跑的阻塞任务收尾，再关其依赖的资源） ----
    try:
        shutdown_thread_pool()   # 等待 THREAD_POOL_SHUTDOWN_WAIT 秒让在跑段收尾
    except Exception as exc:
        logger.warning(f"[lifecycle] 线程池释放异常（忽略）：{type(exc).__name__}: {exc}")
    try:
        await asyncio.to_thread(saver.close_checkpointer)
    except Exception as exc:
        logger.warning(f"[lifecycle] checkpointer 释放异常（忽略）：{type(exc).__name__}: {exc}")
    await database.dispose_engine()
    logger.info("[lifecycle] 应用资源已释放（thread-pool/checkpointer/database）")
