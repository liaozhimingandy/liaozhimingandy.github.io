"""图包内置提示词加载器。

提示词随图包一起发布（graph/prompts/），复制进 Aegra / LangGraph Server
时无需再带业务目录。目录结构：

    graph/prompts/
    ├── outline/         生成大纲
    │   ├── system.md
    │   └── user.md
    ├── outline_revise/  按人工意见修订大纲
    ├── draft/           生成母稿
    ├── multi_platform/  多平台改编
    └── check/           自动质检

文件缺失返回空串；进程内缓存，热更新调试用 reload_prompt()。
"""

from __future__ import annotations

from pathlib import Path

from .logger import logger

PROMPT_DIR = Path(__file__).resolve().parent / "prompts"
VALID_ROLES = ("system", "user")

_CACHE: dict[tuple[str, str], str] = {}


def get_prompt(func: str, role: str = "user") -> str:
    """读取某功能的提示词原文；role 仅接受 system/user，其余按 user。"""
    role = role if role in VALID_ROLES else "user"
    key = (func, role)
    if key not in _CACHE:
        path = PROMPT_DIR / func / f"{role}.md"
        try:
            _CACHE[key] = path.read_text(encoding="utf-8").strip()
        except OSError:
            logger.info(f"[prompt] 提示词文件缺失：{path}")
            _CACHE[key] = ""
    return _CACHE[key]


def reload_prompt(func: str | None = None, role: str | None = None) -> None:
    """清缓存重新读盘：都传只清一项，都不传全清。"""
    if func is None:
        _CACHE.clear()
        return
    roles = (role,) if role in VALID_ROLES else VALID_ROLES
    for r in roles:
        _CACHE.pop((func, r), None)


def list_prompts() -> dict[str, list[str]]:
    """盘点现有提示词：{"outline": ["system", "user"], ...}。"""
    out: dict[str, list[str]] = {}
    if not PROMPT_DIR.is_dir():
        return out
    for sub in sorted(PROMPT_DIR.iterdir()):
        if not sub.is_dir():
            continue
        roles = [r for r in VALID_ROLES if (sub / f"{r}.md").is_file()]
        if roles:
            out[sub.name] = roles
    return out
