"""工作流图装配：StateGraph 组装 + 编译单例。

⚠️ 并发约束（重要）：
    1. graph 全局单例：compile() 只执行一次（首次 get_graph() 时编译并缓存），
       绝不能在接口/线程里反复编译——每次 compile 都会重建整个图与节点绑定。
    2. 同一个 thread_id 不能同时发起多次 stream：两次并发 stream 会交错写
       同一条 checkpoint 链，state 会互相污染。sqlite checkpointer 还有文件锁
       问题（多进程并发写同一库文件会报 database is locked），生产必须切换
       PostgresSaver（本包 saver.py 已预留切换位置：配置 database_dsn 即生效）。
       跨进程的全局串行需外部队列（Celery）——见 runner.py 尾部注释。
"""

from langgraph.graph import StateGraph

from .edges import wire_edges
from .nodes import (
    auto_check,
    generate_draft,
    generate_multi_platform,
    generate_outline,
    human_final_review,
    human_review_outline,
    re_generate_outline,
)
from .saver import get_checkpointer
from .state import ArticleState

_GRAPH = None


def assemble_graph() -> StateGraph:
    """只装配节点与边，返回**未编译**的 StateGraph。

    全仓唯一一份边/节点装配：FastAPI、standalone、worker 的生产图走
    get_graph()（惰性单例）；测试或特殊场景需要隔离 checkpointer 时，
    显式传 MemorySaver 等实例复用**同一份装配**——不允许在别处手写
    第二套 StateGraph 装配（由 test_decoupling 的源码扫描守卫）。

    LangGraph Server 官方 CLI（langgraph dev / build / up）也走这里：
    平台会自动接管持久化并注入自己的 checkpointer，因此工厂必须返回
    未编译的 StateGraph，不能触发 saver.get_checkpointer()（本地 .env
    里配的是生产库 DSN，误连会在库上执行 checkpoint 建表）。
    """
    builder = StateGraph(ArticleState)
    for name, fn in (
        ("generate_outline", generate_outline),
        ("human_review_outline", human_review_outline),
        ("re_generate_outline", re_generate_outline),
        ("generate_draft", generate_draft),
        ("generate_multi_platform", generate_multi_platform),
        ("auto_check", auto_check),
        ("human_final_review", human_final_review),
    ):
        builder.add_node(name, fn)

    wire_edges(builder)
    return builder


def build_graph(checkpointer=None):
    """装配并编译工作流图（可显式注入 checkpointer）。"""
    return assemble_graph().compile(
        checkpointer=checkpointer if checkpointer is not None
        else get_checkpointer()
    )


def server_graph() -> StateGraph:
    """LangGraph Server 图工厂（langgraph.json 的 graphs 入口）。

    返回未编译图，由官方 Server 调用 compile() 并注入平台 checkpointer；
    因此不会读取 .env 里的 AP_PG_* 生产库配置。
    """
    return assemble_graph()


def get_graph():
    """编译后的工作流图单例：同一进程只 compile 一次（首次调用时缓存）。

    生产图使用默认 checkpointer（Postgres/SQLite/Memory 按 saver.py 优先级）。
    """
    global _GRAPH
    if _GRAPH is None:
        _GRAPH = build_graph()
    return _GRAPH
