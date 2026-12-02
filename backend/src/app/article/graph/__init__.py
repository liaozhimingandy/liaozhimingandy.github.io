"""文章生成工作流包（自包含：仅依赖第三方库，不依赖 app.core / app.article）。

图需要的一切都在本目录内：节点、状态、边、装配、Checkpointer、提示词与配置。
可直接整目录复制进 Aegra / LangGraph Server 运行时，不需要业务 API 层。

    settings.py  图运行配置（LLM / Checkpointer 环境变量，.env 自动加载）
    logger.py    日志出口（loguru 单例）
    prompts.py   提示词加载器 + prompts/ 提示词正文
    config.py    LLM 连接参数与 HTTP 客户端
    state.py     ArticleState TypedDict + 审核决定常量
    nodes.py     7 个节点函数（只做状态更新）
    saver.py     Checkpointer：Postgres 生产 / SQLite 开发 / 内存兜底
    builder.py   StateGraph 装配 + 编译单例（同一进程只 compile 一次）
    edges.py     普通边/条件边/审核路由（wire_edges）
    runtime.py   Graph Runtime：run_graph_step/探测/resume/run_one
    service.py   GraphService 门面（路由层与独立 worker 的统一调用接口）

⚠️ 解耦约束：本包不得 import app.core / app.article 的其他模块，也不得
导入 FastAPI/router；业务 CLI（读写任务表）在 ../graph_cli.py，不属于图。
"""
from .builder import get_graph  # noqa: F401
from .edges import route_outline, wire_edges  # noqa: F401
from .service import GraphService, get_graph_service  # noqa: F401
from .config import LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, LLM_RETRIES  # noqa: F401
from .runtime import (  # noqa: F401
    has_checkpoint,
    initial_state_from_material,
    pending_interrupt,
    resume_command,
    run_graph_step,
    run_one,
)
from .state import ArticleState, REVIEW_MODIFY, REVIEW_PASS, REVIEW_REJECT  # noqa: F401
