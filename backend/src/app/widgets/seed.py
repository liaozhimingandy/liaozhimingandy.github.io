"""系统小组件种子：把非内置组件源码幂等写入数据库。

时钟 / 下班倒计时 / 天气预报仍由前端 Registry 直接加载；
其余组件在这里作为系统包写入 `widget_packages / widget_versions`，
前端通过 `/v1/widgets/system/` 获取清单，再按 id + version 拉取源码动态运行。
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from ..core.database import get_engine
from ..portal.models import utcnow
from .models import SYSTEM_WIDGET_AUTHOR, WidgetPackage, WidgetVersion

_CATALOG_PATH = Path(__file__).with_name("system_widgets.json")


async def ensure_widget_runtime_columns() -> None:
    """给存量 Postgres 的 widget_versions 补 compiled 列（幂等）。

    create_all 只建新表、不改已有表；新库由模型直接建列，SQLite 内存库跳过。
    必须在任何 WidgetVersion 查询前执行，否则 ORM 会因缺列报错。
    """
    engine = get_engine()
    if engine.url.get_backend_name() != "postgresql":
        return
    async with engine.begin() as conn:
        await conn.execute(text(
            "ALTER TABLE widget_versions "
            "ADD COLUMN IF NOT EXISTS compiled TEXT NOT NULL DEFAULT ''"
        ))
        await conn.execute(text(
            "ALTER TABLE widget_versions "
            "ADD COLUMN IF NOT EXISTS compiled_sha256 VARCHAR(64) NOT NULL DEFAULT ''"
        ))
        await conn.execute(text(
            "ALTER TABLE widget_versions "
            "ADD COLUMN IF NOT EXISTS compiled_size INTEGER NOT NULL DEFAULT 0"
        ))


def _load_catalog() -> list[dict[str, Any]]:
    payload = json.loads(_CATALOG_PATH.read_text(encoding="utf-8"))
    items = payload.get("items")
    if not isinstance(items, list):
        raise RuntimeError("system_widgets.json 缺少 items")
    return items


def _manifest(item: dict[str, Any], version: int) -> dict[str, Any]:
    return {
        "slug": item["slug"],
        "name": item["name"],
        "description": item.get("description", ""),
        "version": version,
        "tag": item["tag"],
        "defaultSize": item.get("defaultSize", "medium"),
        "permissions": item.get("permissions", []),
        "author": "Also 系统",
    }


async def seed_system_widgets(session: AsyncSession) -> int:
    """幂等写入系统组件；源码变化时自动发布新版本。"""
    await ensure_widget_runtime_columns()
    written = 0
    for item in _load_catalog():
        source = str(item["source"]).strip()
        if not source:
            continue
        compiled = str(item.get("compiled") or "").strip()
        package_id = UUID(str(item["id"]))
        digest = hashlib.sha256(source.encode("utf-8")).hexdigest()
        compiled_digest = hashlib.sha256(compiled.encode("utf-8")).hexdigest() if compiled else ""
        row = await session.get(WidgetPackage, package_id)
        latest = (await session.exec(
            select(WidgetVersion).where(WidgetVersion.widget_id == package_id)
            .order_by(WidgetVersion.version.desc()).limit(1)
        )).first()

        if row is None:
            row = WidgetPackage(
                id=package_id,
                slug=item["slug"],
                name=item["name"],
                description=item.get("description", ""),
                icon="",
                author_sub=SYSTEM_WIDGET_AUTHOR,
                author_name="Also 系统",
                visibility="public",
                status="published",
                latest_version=0,
                manifest={},
            )
            session.add(row)

        row.slug = item["slug"]
        row.name = item["name"]
        row.description = item.get("description", "")
        row.author_sub = SYSTEM_WIDGET_AUTHOR
        row.author_name = "Also 系统"
        row.visibility = "public"
        row.status = "published"

        if latest is not None and latest.sha256 == digest and latest.compiled_sha256 == compiled_digest:
            row.latest_version = latest.version
            row.manifest = latest.manifest
            continue

        version = 1 if latest is None else latest.version + 1
        manifest = _manifest(item, version)
        version_row = WidgetVersion(
            widget_id=package_id,
            version=version,
            manifest=manifest,
            script=source,
            sha256=digest,
            size=len(source.encode("utf-8")),
            compiled=compiled,
            compiled_sha256=compiled_digest,
            compiled_size=len(compiled.encode("utf-8")),
            status="published",
            published_at=utcnow(),
        )
        session.add(version_row)
        row.latest_version = version
        row.manifest = manifest
        written += 1

    await session.commit()
    return written
