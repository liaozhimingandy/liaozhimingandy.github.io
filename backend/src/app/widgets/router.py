"""小组件发布 API（Widget Studio 后端）。

路由（Django 风格，统一 /v1 前缀并以 / 结尾）：
  GET    /v1/widgets/                     我的组件包列表（作者身份来自鉴权）
  POST   /v1/widgets/                     新建草稿包
  GET    /v1/widgets/catalog/             公开目录（published + public，不含脚本、不含系统包）
  GET    /v1/widgets/system/              系统动态组件清单（不含脚本）
  GET    /v1/widgets/{widget_id}/         我的组件包详情 + 版本列表
  PATCH  /v1/widgets/{widget_id}/         修改名称/简介/可见性/状态
  DELETE /v1/widgets/{widget_id}/         删除自己的包（连同版本）
  POST   /v1/widgets/{widget_id}/versions/ 上传新版本（服务端分配递增版本号）
  POST   /v1/widgets/{widget_id}/versions/{version}/publish/  发布该版本
  GET    /v1/widgets/{widget_id}/versions/{version}/script/   读取源码（作者或公开已发布）
  GET    /v1/widgets/{widget_id}/versions/{version}/runtime/  读取运行时产物（优先预编译）

安全契约：
  1. author_sub 只来自 Principal，body 里的作者字段一律忽略；
  2. 服务端不执行/不编译脚本，只存源码、前端编译产物与各自 sha256；预览由前端负责；
  3. 只有作者能读草稿脚本；匿名只能读 published + public 包的已发布版本。
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlmodel import delete, select
from sqlmodel.ext.asyncio.session import AsyncSession

from ..api_common import _api_error, optional_principal, require_principal
from ..auth import Principal
from ..core.database import get_session
from ..portal.models import utcnow
from .models import (
    SYSTEM_WIDGET_AUTHOR, WidgetPackage, WidgetVersion, WIDGET_STATUSES, WIDGET_VISIBILITIES,
)

router = APIRouter()

_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$")
_TAG_RE = re.compile(r"^[a-z][a-z0-9]*-[a-z0-9-]+$")
_PERMISSIONS = {"storage", "http", "location", "router", "clipboard", "fullscreen", "auth"}
_MAX_SCRIPT_BYTES = 1_500_000
_MAX_COMPILED_BYTES = 2_000_000

# AI 提示词模板（服务端缓存）：与前端动态加载的 fallback 共用同一份 Markdown。
# 文件在镜像构建时随 backend 源码一起 COPY，进程启动时读一次，之后只读内存。
_PROMPT_TEMPLATE_PATH = Path(__file__).with_name("prompt_template.md")
_PROMPT_TEMPLATE = _PROMPT_TEMPLATE_PATH.read_text(encoding="utf-8").strip()
_PROMPT_TEMPLATE_SHA256 = hashlib.sha256(_PROMPT_TEMPLATE.encode("utf-8")).hexdigest()


class WidgetPromptRequest(BaseModel):
    slug: str = Field(default="my-widget", max_length=64)
    tag: str = Field(default="also-my-widget", max_length=80)
    source: str = Field(default="", max_length=_MAX_SCRIPT_BYTES)


def _prompt_slug(value: str) -> str:
    slug = (value or "my-widget").strip()
    return slug if _SLUG_RE.match(slug) else "my-widget"


def _prompt_tag(value: str, slug: str) -> str:
    tag = (value or f"also-{slug}").strip().lower()
    return tag if _TAG_RE.match(tag) else f"also-{slug}"


@router.post("/v1/widgets/prompt/", tags=["widgets-public"])
async def build_widget_prompt(payload: WidgetPromptRequest) -> PlainTextResponse:
    """复制到聊天大模型前的完整规范。

    模板由服务端缓存（启动读一次 + 进程内常量），客户端不必把 6KB 规范
    打进首屏/Studio 路由包；后端仍按请求参数拼上当前 Studio 上下文。
    """
    slug = _prompt_slug(payload.slug)
    tag = _prompt_tag(payload.tag, slug)
    source = payload.source.strip() or "（当前没有源码；收到需求后从零生成）"
    context = (
        "\n\n## 当前 Studio 上下文（生成时请沿用）\n"
        f"- slug: {slug}\n- tag: {tag}\n\n"
        "## 用户需求\n"
        "[尚未填写。请在这里补充具体需求；如果为空，请先向用户提问，不要直接生成代码。]\n\n"
        "## 当前 .widget 源码（可选参考）\n"
        f"````widget\n{source}\n````"
    )
    return PlainTextResponse(
        content=_PROMPT_TEMPLATE + context,
        media_type="text/plain; charset=utf-8",
        headers={
            "X-Prompt-Template-SHA256": _PROMPT_TEMPLATE_SHA256,
            "Cache-Control": "no-store",
        },
    )


def _looks_like_widget_sfc(source: str) -> bool:
    """`.widget` 单文件源码必须自带 template 与 manifest 块。

    这类源码末尾天然有 `</script>` 闭合标签，服务端仍只存文本、不执行；
    允许它是为了支持「发布 .widget → 市场一键安装 → 浏览器动态编译」链路。
    """
    head = source.lstrip().lower()
    if not head.startswith('<template'):
        return False
    return '<manifest' in head and '<script' in head

WidgetVisibility = Literal["private", "public"]
WidgetStatus = Literal["draft", "published", "disabled"]


class WidgetCreateRequest(BaseModel):
    slug: str = Field(min_length=3, max_length=64)
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=2000)
    icon: str = Field(default="", max_length=500)
    author_name: str = Field(default="", max_length=80)
    visibility: WidgetVisibility = "private"


class WidgetPatchRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=2000)
    icon: str | None = Field(default=None, max_length=500)
    author_name: str | None = Field(default=None, max_length=80)
    visibility: WidgetVisibility | None = None
    status: WidgetStatus | None = None


class WidgetVersionRequest(BaseModel):
    manifest: dict[str, Any] = Field(default_factory=dict)
    script: str = Field(min_length=1)
    # 前端发布时生成的可执行函数体。服务端不编译，只校验大小并原样存档。
    compiled: str | None = None
    publish: bool = False


class WidgetPublishRequest(BaseModel):
    # 给「草稿版本后来才发布」补编译产物；已有 compiled 时只允许留空或相同内容。
    compiled: str | None = None


def _compiled_text(raw: str | None) -> str:
    value = (raw or "").strip()
    if not value:
        return ""
    if len(value.encode("utf-8")) > _MAX_COMPILED_BYTES:
        raise _api_error(413, "COMPILED_TOO_LARGE", "编译产物超过 2MB 上限")
    return value


def _validate_slug(slug: str) -> str:
    value = slug.strip().lower()
    if not _SLUG_RE.match(value):
        raise _api_error(400, "INVALID_SLUG", "slug 只能是小写字母/数字/连字符，3~64 位，首尾不能是连字符")
    return value


def _normalize_manifest(raw: dict[str, Any], *, slug: str, version: int, fallback_name: str) -> dict[str, Any]:
    """校验 manifest 的最小必要字段，避免发布出无法加载的包。"""
    tag = str(raw.get("tag") or f"also-{slug}").strip().lower()
    if not _TAG_RE.match(tag):
        raise _api_error(422, "INVALID_TAG", "tag 必须是包含连字符的自定义元素名，如 also-my-widget")
    size = raw.get("defaultSize") or "medium"
    if size not in ("small", "medium", "large"):
        raise _api_error(422, "INVALID_SIZE", "defaultSize 只能是 small/medium/large")
    permissions = raw.get("permissions") or []
    if not isinstance(permissions, list) or any(p not in _PERMISSIONS for p in permissions):
        raise _api_error(422, "INVALID_PERMISSIONS", "permissions 含未声明能力")
    name = str(raw.get("name") or fallback_name).strip()[:80] or fallback_name
    return {
        "slug": slug,
        "name": name,
        "version": version,
        "tag": tag,
        "description": str(raw.get("description") or "")[:2000],
        "defaultSize": size,
        "permissions": permissions,
        "author": str(raw.get("author") or "")[:80],
    }


def _is_public(row: WidgetPackage, ver: WidgetVersion) -> bool:
    return row.status == "published" and row.visibility == "public" and ver.status == "published"


async def _get_own(session: AsyncSession, widget_id: str, principal: Principal) -> WidgetPackage:
    try:
        pk = UUID(widget_id)
    except (ValueError, AttributeError):
        raise _api_error(404, "WIDGET_NOT_FOUND", "组件包不存在") from None
    row = await session.get(WidgetPackage, pk)
    if row is None or row.author_sub == SYSTEM_WIDGET_AUTHOR or row.author_sub != principal.sub:
        raise _api_error(404, "WIDGET_NOT_FOUND", "组件包不存在")
    return row


async def _get_readable_version(
    session: AsyncSession, widget_id: str, version: int, principal: Principal | None,
) -> tuple[WidgetPackage, WidgetVersion]:
    try:
        pk = UUID(widget_id)
    except (ValueError, AttributeError):
        raise _api_error(404, "WIDGET_NOT_FOUND", "组件包不存在") from None
    row = await session.get(WidgetPackage, pk)
    if row is None:
        raise _api_error(404, "WIDGET_NOT_FOUND", "组件包不存在")
    ver = (await session.exec(
        select(WidgetVersion).where(
            WidgetVersion.widget_id == row.id, WidgetVersion.version == version,
        )
    )).first()
    if ver is None:
        raise _api_error(404, "VERSION_NOT_FOUND", "版本不存在")
    owner = principal is not None and principal.sub == row.author_sub
    if not owner and not _is_public(row, ver):
        raise _api_error(404, "WIDGET_NOT_FOUND", "组件包或版本未公开")
    return row, ver


@router.get("/v1/widgets/", tags=["widgets"])
async def list_my_widgets(
    principal: Principal = Depends(require_principal),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rows = (await session.exec(
        select(WidgetPackage).where(WidgetPackage.author_sub == principal.sub)
        .order_by(WidgetPackage.updated_at.desc())
    )).all()
    items = [row.to_public() for row in rows]
    return {"items": items, "count": len(items)}


@router.post("/v1/widgets/", tags=["widgets"])
async def create_widget(
    payload: WidgetCreateRequest,
    principal: Principal = Depends(require_principal),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    slug = _validate_slug(payload.slug)
    exists = (await session.exec(
        select(WidgetPackage).where(
            WidgetPackage.author_sub == principal.sub, WidgetPackage.slug == slug,
        )
    )).first()
    if exists is not None:
        raise _api_error(409, "WIDGET_EXISTS", "该 slug 已被你使用")
    row = WidgetPackage(
        slug=slug,
        name=payload.name.strip(),
        description=payload.description.strip(),
        icon=payload.icon.strip(),
        author_sub=principal.sub,
        author_name=payload.author_name.strip(),
        visibility=payload.visibility,
        status="draft",
        latest_version=0,
        manifest={},
    )
    session.add(row)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise _api_error(409, "WIDGET_EXISTS", "该 slug 已被你使用") from None
    await session.refresh(row)
    return {"item": row.to_public()}


@router.get("/v1/widgets/catalog/", tags=["widgets-public"])
async def public_catalog(
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rows = (await session.exec(
        select(WidgetPackage).where(
            WidgetPackage.status == "published",
            WidgetPackage.visibility == "public",
            WidgetPackage.author_sub != SYSTEM_WIDGET_AUTHOR,
        ).order_by(WidgetPackage.updated_at.desc()).limit(200)
    )).all()
    items = []
    for row in rows:
        data = row.to_public()
        data.pop("author_sub", None)
        items.append(data)
    return {"items": items, "count": len(items)}


@router.get("/v1/widgets/system/", tags=["widgets-public"])
async def system_catalog(
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    """系统动态组件清单（不含源码）；脚本仍由版本 script 接口读取。"""
    rows = (await session.exec(
        select(WidgetPackage).where(
            WidgetPackage.status == "published",
            WidgetPackage.author_sub == SYSTEM_WIDGET_AUTHOR,
        ).order_by(WidgetPackage.slug)
    )).all()
    items = []
    for row in rows:
        data = row.to_public()
        data.pop("author_sub", None)
        items.append(data)
    return {"items": items, "count": len(items)}


@router.get("/v1/widgets/{widget_id}/", tags=["widgets"])
async def get_my_widget(
    widget_id: str,
    principal: Principal = Depends(require_principal),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    row = await _get_own(session, widget_id, principal)
    versions = (await session.exec(
        select(WidgetVersion).where(WidgetVersion.widget_id == row.id)
        .order_by(WidgetVersion.version.desc())
    )).all()
    return {
        "item": row.to_public(),
        "versions": [v.to_public() for v in versions],
        "count": len(versions),
    }


@router.patch("/v1/widgets/{widget_id}/", tags=["widgets"])
async def patch_widget(
    widget_id: str,
    payload: WidgetPatchRequest,
    principal: Principal = Depends(require_principal),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    row = await _get_own(session, widget_id, principal)
    if payload.status is not None and payload.status not in WIDGET_STATUSES:
        raise _api_error(422, "INVALID_STATUS", "status 非法")
    if payload.visibility is not None and payload.visibility not in WIDGET_VISIBILITIES:
        raise _api_error(422, "INVALID_VISIBILITY", "visibility 非法")
    if payload.status == "published" and row.latest_version <= 0:
        raise _api_error(409, "NO_PUBLISHED_VERSION", "至少发布一个版本后才能上线组件包")
    for field in ("name", "description", "icon", "author_name", "visibility", "status"):
        value = getattr(payload, field)
        if value is not None:
            setattr(row, field, value.strip() if isinstance(value, str) else value)
    row.updated_at = utcnow()
    await session.commit()
    await session.refresh(row)
    return {"item": row.to_public()}


@router.delete("/v1/widgets/{widget_id}/", tags=["widgets"])
async def delete_widget(
    widget_id: str,
    principal: Principal = Depends(require_principal),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    row = await _get_own(session, widget_id, principal)
    await session.exec(delete(WidgetVersion).where(WidgetVersion.widget_id == row.id))
    await session.delete(row)
    await session.commit()
    return {"ok": True}


@router.post("/v1/widgets/{widget_id}/versions/", tags=["widgets"])
async def create_version(
    widget_id: str,
    payload: WidgetVersionRequest,
    principal: Principal = Depends(require_principal),
    session: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    row = await _get_own(session, widget_id, principal)
    script = payload.script.strip()
    size = len(script.encode("utf-8"))
    compiled = _compiled_text(payload.compiled)
    if not script:
        raise _api_error(422, "EMPTY_SCRIPT", "脚本不能为空")
    if size > _MAX_SCRIPT_BYTES:
        raise _api_error(413, "SCRIPT_TOO_LARGE", "脚本超过 1.5MB 上限")
    if "</script" in script.lower() and not _looks_like_widget_sfc(script):
        raise _api_error(422, "INVALID_SCRIPT", "请发布自包含 ESM/JS 脚本；.widget SFC 源码需包含 template/manifest 块")
    script_sha = hashlib.sha256(script.encode("utf-8")).hexdigest()
    last = (await session.exec(
        select(WidgetVersion).where(WidgetVersion.widget_id == row.id)
        .order_by(WidgetVersion.version.desc()).limit(1)
    )).first()

    # 幂等：同一份源码 + 同一份 manifest 不重复生成版本。
    # 如果最新版本还是草稿，用户点「发布」时直接把它转为 published。
    if last is not None and last.sha256 == script_sha:
        incoming_manifest = _normalize_manifest(
            payload.manifest, slug=row.slug, version=last.version, fallback_name=row.name,
        )
        if incoming_manifest == last.manifest:
            changed = False
            if compiled and last.status != "published":
                if not last.compiled or last.compiled != compiled:
                    last.compiled = compiled
                    last.compiled_sha256 = hashlib.sha256(compiled.encode("utf-8")).hexdigest()
                    last.compiled_size = len(compiled.encode("utf-8"))
                    changed = True
            if payload.publish and not (last.compiled or compiled).strip():
                raise _api_error(
                    422, "COMPILED_REQUIRED",
                    "发布前必须提交预编译产物；SFC 编译器只在 Widget Studio 运行",
                )
            if payload.publish and last.status != "published":
                last.status = "published"
                last.published_at = utcnow()
                changed = True
            if payload.publish and row.status != "published":
                row.status = "published"
                changed = True
            if payload.publish:
                row.latest_version = max(row.latest_version, last.version)
                row.manifest = last.manifest
            if changed:
                row.updated_at = utcnow()
                await session.commit()
                await session.refresh(last)
                await session.refresh(row)
            return {
                "item": last.to_public(),
                "package": row.to_public(),
                "reused": True,
                "unchanged": not changed,
            }

    version = row.latest_version + 1
    # latest_version 只表示「最高已发布版本」，草稿版本可能已经更高；
    # 新版本号必须取全部版本的最大值 +1，否则重复保存草稿会撞唯一约束。
    if last is not None:
        version = max(version, last.version + 1)
    manifest = _normalize_manifest(
        payload.manifest, slug=row.slug, version=version, fallback_name=row.name,
    )
    ver = WidgetVersion(
        widget_id=row.id,
        version=version,
        manifest=manifest,
        script=script,
        sha256=hashlib.sha256(script.encode("utf-8")).hexdigest(),
        size=size,
        compiled=compiled,
        compiled_sha256=hashlib.sha256(compiled.encode("utf-8")).hexdigest() if compiled else "",
        compiled_size=len(compiled.encode("utf-8")),
        status="published" if payload.publish else "draft",
    )
    if payload.publish:
        if not compiled.strip():
            raise _api_error(
                422, "COMPILED_REQUIRED",
                "发布前必须提交预编译产物；SFC 编译器只在 Widget Studio 运行",
            )
        ver.published_at = utcnow()
        row.latest_version = version
        row.manifest = manifest
        row.status = "published"
    session.add(ver)
    row.updated_at = utcnow()
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise _api_error(409, "VERSION_CONFLICT", "版本号冲突，请重试") from None
    await session.refresh(ver)
    return {"item": ver.to_public(), "package": row.to_public()}


@router.post("/v1/widgets/{widget_id}/versions/{version}/publish/", tags=["widgets"])
async def publish_version(
    widget_id: str,
    version: int,
    principal: Principal = Depends(require_principal),
    session: AsyncSession = Depends(get_session),
    payload: WidgetPublishRequest | None = None,
) -> dict[str, Any]:
    row = await _get_own(session, widget_id, principal)
    ver = (await session.exec(
        select(WidgetVersion).where(
            WidgetVersion.widget_id == row.id, WidgetVersion.version == version,
        )
    )).first()
    if ver is None:
        raise _api_error(404, "VERSION_NOT_FOUND", "版本不存在")
    compiled = _compiled_text(payload.compiled if payload else None)
    if compiled:
        if ver.compiled and ver.compiled != compiled:
            raise _api_error(409, "COMPILED_CONFLICT", "该版本已有不同的编译产物，请发布新版本")
        if not ver.compiled:
            ver.compiled = compiled
            ver.compiled_sha256 = hashlib.sha256(compiled.encode("utf-8")).hexdigest()
            ver.compiled_size = len(compiled.encode("utf-8"))
    if not (ver.compiled or compiled).strip():
        raise _api_error(
            422, "COMPILED_REQUIRED",
            "发布前必须提交预编译产物；SFC 编译器只在 Widget Studio 运行",
        )
    if ver.status != "published":
        ver.status = "published"
        ver.published_at = utcnow()
    row.latest_version = max(row.latest_version, version)
    row.manifest = ver.manifest
    row.status = "published"
    row.updated_at = utcnow()
    await session.commit()
    await session.refresh(ver)
    await session.refresh(row)
    return {"item": ver.to_public(), "package": row.to_public()}


@router.get("/v1/widgets/{widget_id}/versions/{version}/script/", tags=["widgets"])
async def download_script(
    widget_id: str,
    version: int,
    principal: Principal | None = Depends(optional_principal),
    session: AsyncSession = Depends(get_session),
) -> Response:
    row, ver = await _get_readable_version(session, widget_id, version, principal)
    return Response(
        content=ver.script,
        media_type="text/javascript; charset=utf-8",
        headers={
            "X-Widget-SHA256": ver.sha256,
            "X-Widget-Version": str(ver.version),
            "Cache-Control": "public, max-age=31536000, immutable" if _is_public(row, ver)
            else "private, no-store",
        },
    )


@router.get("/v1/widgets/{widget_id}/versions/{version}/runtime/", tags=["widgets"])
async def download_runtime(
    widget_id: str,
    version: int,
    principal: Principal | None = Depends(optional_principal),
    session: AsyncSession = Depends(get_session),
) -> Response:
    """运行时产物：发布版本只返回发布时预编译的函数体；草稿可返回源码供作者调试。

    正式组件不依赖客户端编译器：没有 compiled 的发布版本由前端提示升级/重装。
    """
    row, ver = await _get_readable_version(session, widget_id, version, principal)
    compiled = ver.compiled.strip()
    content = compiled or ver.script
    checksum = ver.compiled_sha256 if compiled else ver.sha256
    media_type = "text/javascript; charset=utf-8"
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "X-Widget-Format": "function" if compiled else "sfc",
            "X-Widget-SHA256": checksum,
            "X-Widget-Source-SHA256": ver.sha256,
            "X-Widget-Version": str(ver.version),
            "Cache-Control": "public, max-age=31536000, immutable" if _is_public(row, ver)
            else "private, no-store",
        },
    )
