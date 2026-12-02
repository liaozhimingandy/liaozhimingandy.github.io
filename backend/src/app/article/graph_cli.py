"""CLI 独立运行适配器（python -m app.article.graph_cli）。

职责边界（对应官方 Application Structure）：本模块只做命令行参数解析与
独立初始化，全部执行逻辑委托 graph/runtime.py——不再维护与 FastAPI/worker
不同的第二套执行逻辑。运行时原语（run_graph_step 等）已迁移到 runtime.py，
旧引用路径由 llm.py 垫片与本文件的再导出兼容。

    py -3.13 -m app.article.graph_cli --event-id 2 --auto-approve
    （旧的 python -m app.article.llm 入口保留，内部委托到这里）
"""

import argparse
import asyncio
from uuid import uuid7

from ..core.logger import logger
from .graph.config import LLM_MODEL
from .graph.runtime import run_one  # noqa: F401  兼容旧引用（CLI 与垫片共用）


async def _cli_main(args) -> None:
    """CLI：重跑指定事件。走 SQLModel 自动建表（postgres/内存按环境配置）。"""
    from ..core import database, session_scope
    from .service import ArticleService

    await database.init_db()
    async with session_scope() as session:
        material = await ArticleService(session).get_material(args.event_id)
        if material is None:
            logger.error(f"❌ 指定事件不存在：event={args.event_id}")
            return
        run_id = str(uuid7())
        thread_id = f"event_{material.id}_{run_id}"
        state = run_one(material.model_dump(), thread_id, auto_approve=args.auto_approve)
        if not state:
            return
        # CLI 直接落库（与 service._finalize_done 相同的持久化语义）
        status = "done" if state.get("final_review") == "pass" else "review"
        article_id = await ArticleService(session).save_generation_result(
            material, thread_id,
            article_id=str(uuid7()),
            state=state, model_name=LLM_MODEL,
        )
    logger.info(f"[cli] 已落库：article={article_id}, event={args.event_id} -> {status}")


def cli(argv=None) -> int:
    """CLI 入口（python -m app.article.graph_cli）。"""
    parser = argparse.ArgumentParser(description="重跑指定事件的生成工作流")
    parser.add_argument("--event-id", type=int, required=True,
                        help="要重跑的事件 id（旧文章保留为历史版本）")
    parser.add_argument(
        "--auto-approve",
        action="store_true",
        help="自动通过大纲审核与终审，适合批量/非交互运行",
    )
    asyncio.run(_cli_main(parser.parse_args(argv)))
    return 0


if __name__ == "__main__":
    raise SystemExit(cli())

