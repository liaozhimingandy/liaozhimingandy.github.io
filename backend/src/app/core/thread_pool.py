"""统一线程池：承载无法异步化的阻塞任务（FastAPI / Standalone 共用）。

职责边界（对应官方「线程池只用于阻塞任务」的规范）：
    - inline 模式的 LangGraph 工作流段（同步 LLM SDK，无法 async 化）；
    - checkpoint / interrupt 同步探测；
    - 其他同步第三方 SDK / 同步 I/O。

不放入线程池的内容：
    - 数据库访问（SQLAlchemy AsyncEngine 全异步，直接 await）；
    - HTTP 请求（httpx2.AsyncClient 可用时直接异步）。

管理约定：
    1. 池大小由 Settings.THREAD_POOL_MAX_WORKERS 配置，进程内惰性单例；
    2. 应用生命周期内初始化（core.lifecycle 预热）、停机时统一关闭；
    3. 不允许业务模块各自 new ThreadPoolExecutor（worker 进程的执行池
       例外——它是 worker 的执行引擎，并发度由 ARTICLE_WORKER_CONCURRENCY
       独立控制，且随 worker 生命周期管理）；
    4. 停机等待 THREAD_POOL_SHUTDOWN_WAIT 秒后强制收尾：asyncio 取消
       不能终止已在线程里运行的同步函数，只能等其自然结束或放弃等待。

用法：
    from app.core.thread_pool import run_blocking, shutdown_thread_pool

    result = await run_blocking(sync_fn, arg1, arg2)          # 统一池
    result = await run_blocking(sync_fn, executor=worker_pool)  # 指定池
"""

from __future__ import annotations

import asyncio
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable

from .logger import logger

_POOL: ThreadPoolExecutor | None = None


def get_thread_pool() -> ThreadPoolExecutor:
    """取统一线程池（惰性单例，大小来自 Settings）。"""
    global _POOL
    if _POOL is None:
        from .config import get_settings

        workers = max(1, int(get_settings().THREAD_POOL_MAX_WORKERS))
        _POOL = ThreadPoolExecutor(max_workers=workers, thread_name_prefix="ap-blocking")
        logger.info(f"[thread-pool] 统一阻塞任务线程池就绪（workers={workers}）")
    return _POOL


async def run_blocking(fn: Callable[..., Any], *args: Any,
                       executor: ThreadPoolExecutor | None = None) -> Any:
    """在线程池里执行同步函数（事件循环不被阻塞）。

    executor=None 时用统一池；worker 等调用方可传自己的执行池。
    """
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(executor or get_thread_pool(), fn, *args)


def shutdown_thread_pool() -> None:
    """关闭统一线程池（应用停机时调用；幂等）。

    等待 Settings.THREAD_POOL_SHUTDOWN_WAIT 秒让在跑任务收尾；
    超时后放弃等待（cancel_futures 只能取消还没开跑的任务，已在
    线程中执行的同步函数无法强制终止——由调用方语义保证其可安全放弃）。
    """
    global _POOL
    pool = _POOL
    _POOL = None
    if pool is None:
        return
    from .config import get_settings

    wait = max(0, int(get_settings().THREAD_POOL_SHUTDOWN_WAIT))
    pool.shutdown(wait=wait > 0, cancel_futures=True)
    logger.info("[thread-pool] 统一线程池已关闭")
