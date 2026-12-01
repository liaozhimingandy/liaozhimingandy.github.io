"""Aegra 的图入口。

Aegra 0.9.x 通过配置文件所在目录下的文件路径加载图，不支持
`app.article.graph.builder:server_graph` 这种包模块路径。这个小文件放在
`backend/langgraph/` 下，只负责把生产侧同一个工厂函数暴露给 Aegra，
避免复制图定义，也避免相对导入在文件加载方式下失效。

`server_graph()` 返回**未编译**的 StateGraph，由 Agent Server 注入自己的
checkpointer 后编译；不要在这里换成会自行初始化 checkpointer 的工厂。
"""

from app.article.graph.builder import server_graph

__all__ = ["server_graph"]
