"""图包自包含配置：只声明图运行所需的环境变量。

为什么独立于 app.core.config：
    图要能被整体复制进 Aegra / LangGraph Server 运行时，不能依赖业务侧的
    Settings、数据库、鉴权等模块。这里用同样的一组环境变量名（LLM_*、
    AP_PG_*、AP_CHECKPOINT_SQLITE），保持本地开发与生产语义不变。

注意：
    - 本地开发自动加载 backend/.env（与 app.core.config 同一份文件）；
    - 容器/Agent Server 用系统环境变量（优先级高于 .env）；
    - 只读图需要的字段，extra="ignore" 让 .env 里其余业务配置不报错。
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from urllib.parse import quote

from pydantic_settings import BaseSettings, SettingsConfigDict


def _find_env_file() -> str | None:
    """从当前文件向上找最近的 .env。

    图在仓库里位于 backend/src/app/article/graph，能找到 backend/.env；
    被复制到 Agent Server 的 /app/graph/article 后，向上没有 .env，
    自动返回 None，完全依赖容器环境变量（不会因 parents 层数变化崩溃）。
    """
    for parent in Path(__file__).resolve().parents:
        candidate = parent / ".env"
        if candidate.is_file():
            return str(candidate)
    return None


class GraphSettings(BaseSettings):
    """图运行配置（字段名即环境变量名，大小写不敏感）。"""

    model_config = SettingsConfigDict(
        env_file=_find_env_file(),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # ---- LLM（节点调用） ----
    LLM_BASE_URL: str = "https://llm.alsoapp.com/v1"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "aim-1"
    LLM_RETRIES: int = 2

    # ---- Checkpointer（仅生产图使用；Agent Server 会注入自己的实现） ----
    AP_DATABASE_URL: str = ""
    AP_PG_HOST: str = ""
    AP_PG_PORT: str = "5432"
    AP_PG_NAME: str = ""
    AP_PG_USER: str = ""
    AP_PG_PASSWORD: str = ""
    AP_PG_SSLMODE: str = ""
    AP_CHECKPOINT_SQLITE: str = ""

    @property
    def database_dsn(self) -> str:
        """psycopg 可用的 DSN；关键项缺失返回空串（调用方降级）。

        与 app.core.config.Settings.database_dsn 同语义：显式 DSN 优先，
        分散变量组装时对 user/password/dbname 做百分号编码。
        """
        explicit = self.AP_DATABASE_URL.strip()
        if explicit:
            return explicit
        host = self.AP_PG_HOST.strip()
        user = self.AP_PG_USER.strip()
        dbname = self.AP_PG_NAME.strip()
        if not (host and user and dbname):
            return ""
        port = self.AP_PG_PORT.strip() or "5432"
        password = self.AP_PG_PASSWORD
        creds = f"{quote(user, safe='')}:{quote(password, safe='')}@" if password \
            else f"{quote(user, safe='')}@"
        url = f"postgresql://{creds}{host}:{port}/{quote(dbname, safe='')}"
        sslmode = self.AP_PG_SSLMODE.strip()
        if sslmode:
            url += f"?sslmode={quote(sslmode, safe='')}"
        return url


@lru_cache
def get_graph_settings() -> GraphSettings:
    """进程内单例，与业务 Settings 相互独立。"""
    return GraphSettings()


def reload_graph_settings() -> GraphSettings:
    """清缓存后按当前环境变量重建（测试/热更新用）。"""
    get_graph_settings.cache_clear()
    return get_graph_settings()
