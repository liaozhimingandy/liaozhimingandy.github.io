"""API 公共层：错误构造与鉴权依赖（portal / article 两个业务包共用）。

此前这些符号定义在 portal/router.py，article 层跨包导入其下划线私有函数，
两个业务限界上下文互相耦合。统一提升到 app 层公共模块：
    - api_error          统一错误体 {"error": code, "message": ..., **extra}
    - get_auth_provider  鉴权 provider（runtime.wire 在 lifespan 装配）
    - optional_principal 可选身份（公开接口允许匿名）
    - require_principal  强制身份（用户态接口必须登录）
    - require_admin      管理员校验（白名单为空 fail-closed）

portal/router.py 保留同名再导出（历史调用点兼容）。
"""

from __future__ import annotations

from typing import Any

from fastapi import Depends, HTTPException, Request

from .auth import AuthProvider, Principal, UnauthorizedError


def api_error(status: int, code: str, message: str, **extra: Any) -> HTTPException:
    """统一业务错误：HTTPException(detail={"error": code, "message": ..., **extra})。"""
    detail: dict[str, Any] = {"error": code, "message": message}
    detail.update(extra)
    return HTTPException(status_code=status, detail=detail)


# 历史别名：原有调用点/测试以 _api_error 引用
_api_error = api_error


def get_auth_provider(request: Request) -> AuthProvider:
    """鉴权 provider（runtime.wire 在 lifespan 装配到 app.state）。"""
    return request.app.state.auth_provider


def optional_principal(request: Request) -> Principal | None:
    """可选身份：公开接口允许匿名，带合法令牌时拿到 sub 用于私有数据过滤。"""
    provider = get_auth_provider(request)
    headers = {k: v for k, v in request.headers.items()}
    try:
        return provider.authenticate(headers=headers)
    except UnauthorizedError:
        return None


def require_principal(request: Request) -> Principal:
    """强制身份：用户态接口必须登录。"""
    provider = get_auth_provider(request)
    headers = {k: v for k, v in request.headers.items()}
    try:
        return provider.authenticate(headers=headers)
    except UnauthorizedError as exc:
        raise api_error(401, exc.code, str(exc)) from None


def require_admin(principal: Principal = Depends(require_principal)) -> Principal:
    """管理员校验：白名单为空时 fail-closed，绝不裸奔。"""
    from .core.config import get_settings

    admins = get_settings().portal_admin_sub_set
    if not admins or principal.sub not in admins:
        raise api_error(403, "FORBIDDEN", "需要管理员权限")
    return principal
