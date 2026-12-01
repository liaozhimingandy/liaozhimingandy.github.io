"""本地开发启动入口（Windows 兼容）。

用法：在 backend 目录执行
    .venv/Scripts/python.exe dev_run.py            # 默认 127.0.0.1:8003
    PORT=8004 .venv/Scripts/python.exe dev_run.py  # 自定义端口

为什么需要这个文件：
  uvicorn 在 Windows 上默认使用 ProactorEventLoop，而 psycopg 的异步引擎
  （asyncpg 风格 socket）依赖 SelectorEventLoop——Proactor 下连接会直接报错
  （NotImplementedError / 事件循环不兼容）。这里在 uvicorn 启动前把它的
  loop factory 换成 SelectorEventLoop，一劳永逸。

端口选 8003：默认 8002 被本机另一个项目（article 后端）占用。
"""

from __future__ import annotations

import asyncio
import os
import sys

if sys.platform == "win32":
    # 必须在 uvicorn.run 之前打补丁。
    # uvicorn 0.54 的 asyncio_loop_factory(use_subprocess) 返回「工厂类」：
    # Windows 非 subprocess 时返回 asyncio.ProactorEventLoop——正是与 psycopg
    # 异步引擎不兼容的根源。这里替换为返回 SelectorEventLoop 工厂的函数。
    import uvicorn.loops.asyncio as _uvicorn_asyncio

    def _selector_loop_factory(*_args: object, **_kwargs: object) -> type[asyncio.AbstractEventLoop]:
        return asyncio.SelectorEventLoop

    _uvicorn_asyncio.asyncio_loop_factory = _selector_loop_factory

import uvicorn

if __name__ == "__main__":
    # 本地开发默认关闭 article 采集调度器：导航联调不需要，还避免采集任务
    # 周期性抓取/写图干扰调试（需要时可设 ARTICLE_SCHEDULER_ENABLED=1）。
    os.environ.setdefault("ARTICLE_SCHEDULER_ENABLED", "0")
    host = os.environ.get("AP_BIND_ADDR", "127.0.0.1")
    port = int(os.environ.get("PORT", "8003"))
    uvicorn.run("main:app", host=host, port=port, reload=False)
