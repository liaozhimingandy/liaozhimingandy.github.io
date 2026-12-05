"""小组件包与版本模型（Widget Studio / 第三方发布）。

设计目标：
  - 一个包（WidgetPackage）= 一个 slug 的作者身份与发布元信息；
  - 每个包下多个不可变版本（WidgetVersion），版本号从 1 递增；
  - 脚本只存文本与 sha256，不存远程 URL，避免运行时被任意地址替换；
  - 发布后 latest_version 指向最高已发布版本，前端按整数版本降级加载。

安全边界：
  - 服务端只做「形状 + 大小 + 归属」校验，不执行、不编译、不渲染用户脚本；
  - 预览由前端 sandbox iframe 完成（allow-scripts，无 same-origin）；
  - script 只能由作者读取；公开下载只允许 published + public 的版本。
"""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import JSON, Column, DateTime, Integer, Text, UniqueConstraint, Uuid
from sqlmodel import Field, SQLModel

from ..portal.models import iso_utc, utcnow, _uuid_pk, _tz_column

WIDGET_VISIBILITIES = ("private", "public")
WIDGET_STATUSES = ("draft", "published", "disabled")
# 系统组件包的内部作者标识；不参与用户列表与公开社区目录。
SYSTEM_WIDGET_AUTHOR = "also-system"


class WidgetPackage(SQLModel, table=True):
    """小组件包（widget_packages）。同一作者下 slug 唯一。"""

    __tablename__ = "widget_packages"
    __table_args__ = (
        UniqueConstraint("author_sub", "slug", name="uq_widget_packages_author_slug"),
    )

    id: UUID = _uuid_pk()
    slug: str = Field(max_length=64, index=True)
    name: str = Field(max_length=80)
    description: str = Field(default="", sa_column=Column(Text))
    icon: str = Field(default="", max_length=500)
    author_sub: str = Field(index=True)
    author_name: str = Field(default="", max_length=80)
    visibility: str = Field(default="private", max_length=20, index=True)
    status: str = Field(default="draft", max_length=20, index=True)
    latest_version: int = Field(default=0, sa_column=Column(Integer, nullable=False, default=0))
    manifest: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    created_at: datetime = _tz_column()
    updated_at: datetime = _tz_column()

    def to_public(self, *, include_manifest: bool = True) -> dict[str, Any]:
        data = {
            "id": str(self.id),
            "slug": self.slug,
            "name": self.name,
            "description": self.description,
            "icon": self.icon,
            "author_sub": self.author_sub,
            "author_name": self.author_name,
            "visibility": self.visibility,
            "status": self.status,
            "latest_version": self.latest_version,
            "created_at": iso_utc(self.created_at) or "",
            "updated_at": iso_utc(self.updated_at) or "",
        }
        if include_manifest:
            data["manifest"] = self.manifest
        return data


class WidgetVersion(SQLModel, table=True):
    """小组件版本（widget_versions）。版本一旦发布不可修改，只能发新版本。"""

    __tablename__ = "widget_versions"
    __table_args__ = (
        UniqueConstraint("widget_id", "version", name="uq_widget_versions_widget_version"),
    )

    id: UUID = _uuid_pk()
    widget_id: UUID = Field(sa_column=Column(Uuid(), index=True))
    version: int = Field(sa_column=Column(Integer, nullable=False))
    manifest: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    script: str = Field(default="", sa_column=Column(Text))
    sha256: str = Field(default="", max_length=64)
    size: int = Field(default=0)
    # 发布时由前端编译好的可执行函数体；空值表示历史版本，运行时回退到 script 现场编译。
    compiled: str = Field(default="", sa_column=Column(Text))
    compiled_sha256: str = Field(default="", max_length=64)
    compiled_size: int = Field(default=0)
    status: str = Field(default="draft", max_length=20, index=True)
    published_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    created_at: datetime = _tz_column()
    updated_at: datetime = _tz_column()

    def to_public(self) -> dict[str, Any]:
        return {
            "id": str(self.id),
            "widget_id": str(self.widget_id),
            "version": self.version,
            "manifest": self.manifest,
            "sha256": self.sha256,
            "size": self.size,
            "has_compiled": bool(self.compiled),
            "compiled_sha256": self.compiled_sha256,
            "compiled_size": self.compiled_size,
            "status": self.status,
            "published_at": iso_utc(self.published_at),
            "created_at": iso_utc(self.created_at) or "",
            "updated_at": iso_utc(self.updated_at) or "",
        }
