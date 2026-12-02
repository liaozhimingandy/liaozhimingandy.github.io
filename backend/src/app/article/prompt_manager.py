"""兼容垫片：提示词加载已迁入图包 `graph/prompts.py`。

提示词现在随图一起发布（`graph/prompts/`），图包可脱离业务模块单独运行。
保留本模块只为兼容旧 import 路径，新代码请直接：
    from .graph.prompts import get_prompt
"""

from .graph.prompts import (  # noqa: F401
    PROMPT_DIR,
    VALID_ROLES,
    get_prompt,
    list_prompts,
    reload_prompt,
)

__all__ = ["PROMPT_DIR", "VALID_ROLES", "get_prompt", "list_prompts", "reload_prompt"]
