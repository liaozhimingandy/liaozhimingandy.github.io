"""图包独立日志出口。

图必须能脱离 app.core 单独运行（复制进 Aegra 等 Agent Server 时，
不携带业务层的日志配置）。这里只导出 loguru 的进程级单例：
业务进程里 app.core.logger 已配置的 sink 依然生效；Aegra 容器里
loguru 的默认 stderr sink 即可输出到容器日志。
"""

from loguru import logger

__all__ = ["logger"]
