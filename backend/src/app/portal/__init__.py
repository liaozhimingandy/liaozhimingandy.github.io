"""Also Apps 门户包：SQLModel 模型 + DAL + 服务层。

分层：router.py / admin_router.py / configs_router.py（路由层，本包统一导出）
    -> service.PortalService / ConfigService（事务出口）
    -> dal/*DAO -> SQLModel -> DB

表：portal_apps / app_categories / application_categories /
    user_app_favorites / user_app_recent_visits / tool_configs
建表走 SQLModel.metadata.create_all（core.database.init_db），不写 DDL 文件。

⚠️ 解耦约束：路由模块依赖 FastAPI，本包 __init__ 不做顶层导入——
core.database.init_tables() 建表时会 `from ..portal import models`（触发本
__init__），LangGraph worker 镜像不装 FastAPI 也必须能完成建表。
路由经 PEP 562 __getattr__ 惰性导出，`from app.portal import router` 用法
不变（main.py 直接挂载）。
"""

from .service import ConfigService, PortalService, ToolRecord  # noqa: F401

# 服务层无 Web 依赖，可顶层导入；路由统一惰性（见模块文档）
# 映射：包属性名 -> (子模块, 模块内路由对象名)；admin/configs 模块内都叫 router
_LAZY_ROUTER_ATTRS = {
    "router": (".router", "router"),
    "admin_router": (".admin_router", "router"),
    "configs_router": (".configs_router", "router"),
}

__all__ = (
    "ConfigService",
    "PortalService",
    "ToolRecord",
    *_LAZY_ROUTER_ATTRS.keys(),
)


def __getattr__(name: str):
    """PEP 562 模块级惰性导入：路由属性首次访问时才加载 FastAPI 路由模块。"""
    entry = _LAZY_ROUTER_ATTRS.get(name)
    if entry is None:
        raise AttributeError(f"module 'app.portal' has no attribute {name!r}")
    module_path, attr = entry
    from importlib import import_module

    value = getattr(import_module(module_path, __name__), attr)
    globals()[name] = value  # 缓存：下次访问直接命中，不再触发 __getattr__
    return value
