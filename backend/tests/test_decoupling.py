"""架构解耦守卫测试：workflow 核心不得依赖 FastAPI。

固化分层约束（对应重构验收标准「工作流核心模块不依赖 FastAPI」）：
    1. 子进程模拟「未安装 FastAPI」环境，import 工作流核心必须成功；
    2. 源码扫描：workflow 核心文件与 standalone 入口不得出现 Web 层导入；
    3. GraphService.run 便捷接口委托 runner.run_one（同一套执行逻辑）。

这类测试防止未来有人把 router/Depends 又塞回 workflow 包——
一旦违反，CI 直接红。
"""

from __future__ import annotations

import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parents[1]

# workflow 核心：允许 import 的只有 langgraph/langchain/httpx2/loguru/
# pydantic-settings/sqlmodel 等非 Web 依赖
WORKFLOW_CORE_FILES = [
    "src/app/article/__init__.py",
    "src/app/article/graph/__init__.py",
    "src/app/article/graph/settings.py",
    "src/app/article/graph/logger.py",
    "src/app/article/graph/prompts.py",
    "src/app/article/graph/config.py",
    "src/app/article/graph/state.py",
    "src/app/article/graph/nodes.py",
    "src/app/article/graph/saver.py",
    "src/app/article/graph/builder.py",
    "src/app/article/graph/edges.py",
    "src/app/article/graph/runtime.py",
    "src/app/article/graph/service.py",
    "src/app/article/worker.py",
    "standalone/run_workflow.py",
]

_FORBIDDEN_SNIPPETS = ("from fastapi", "import fastapi", "Depends", "HTTPException",
                       "from starlette", "import starlette")


class TestNoFastAPIInWorkflowCore(unittest.TestCase):
    """源码级守卫：workflow 核心与独立入口不得引用 Web 层。"""

    def test_core_files_have_no_web_imports(self) -> None:
        for rel in WORKFLOW_CORE_FILES:
            src = (BACKEND_DIR / rel).read_text(encoding="utf-8")
            for snippet in _FORBIDDEN_SNIPPETS:
                self.assertNotIn(
                    snippet, src,
                    f"{rel} 出现 Web 层依赖 {snippet!r}——workflow 不得依赖 FastAPI")

    def test_import_workflow_without_fastapi_installed(self) -> None:
        """子进程屏蔽 fastapi/starlette 后 import 工作流核心必须成功。

        sys.modules 里塞 None 会让后续 import fastapi 直接 ImportError，
        等价于「环境里没装 FastAPI」。
        """
        code = (
            "import sys\n"
            "sys.modules['fastapi'] = None\n"
            "sys.modules['starlette'] = None\n"
            "sys.modules['fastapi.testclient'] = None\n"
            "import app.article.graph.service as gs\n"
            "import app.article.graph.builder as gb\n"
            "import app.article.graph_cli as gr\n"
            "assert callable(gb.get_graph) and callable(gs.get_graph_service)\n"
            "print('STANDALONE_IMPORT_OK')\n"
        )
        proc = subprocess.run([sys.executable, "-c", code], cwd=BACKEND_DIR,
                              capture_output=True, text=True, timeout=120)
        self.assertEqual(proc.returncode, 0,
                         f"无 FastAPI 环境导入工作流失败：\n{proc.stderr[-2000:]}")
        self.assertIn("STANDALONE_IMPORT_OK", proc.stdout)

    def test_graph_package_has_no_appcore_imports(self) -> None:
        """图包自包含：目录内不得出现 app.core / 业务模块的相对导入。"""
        graph_dir = BACKEND_DIR / "src/app/article/graph"
        forbidden = ("from ...core", "from ... import", "from .. import",
                     "from ..service", "from ..models", "import app.core",
                     "from app.core", "import app.article")
        offenders = []
        for py in sorted(graph_dir.glob("*.py")):
            for line in py.read_text(encoding="utf-8").splitlines():
                stripped = line.strip()
                if stripped.startswith(forbidden):
                    offenders.append(f"{py.name}: {stripped}")
        self.assertEqual(offenders, [], f"图包仍依赖业务层：{offenders}")

    def test_import_portal_models_and_worker_without_fastapi(self) -> None:
        """无 FastAPI 环境：portal.models（建表路径）+ worker 入口必须可导入。

        回归背景：app/portal/__init__.py 曾顶层 import router（FastAPI），
        导致 LangGraph worker 镜像（不装 fastapi）在 init_tables ->
        `from ..portal import models` 时直接 ModuleNotFoundError，worker
        容器无法完成初始化。现在路由经 PEP 562 惰性导出，此测试防回归。
        """
        code = (
            "import sys\n"
            "sys.modules['fastapi'] = None\n"
            "sys.modules['starlette'] = None\n"
            "from app.portal import models\n"
            "from app.article.worker import ArticleWorker, main\n"
            "from app.core.config import get_settings\n"
            "get_settings()\n"
            "print('PORTAL_WORKER_IMPORT_OK')\n"
        )
        proc = subprocess.run([sys.executable, "-c", code], cwd=BACKEND_DIR,
                              capture_output=True, text=True, timeout=120)
        self.assertEqual(proc.returncode, 0,
                         f"无 FastAPI 环境导入 portal.models/worker 失败：\n{proc.stderr[-2000:]}")
        self.assertIn("PORTAL_WORKER_IMPORT_OK", proc.stdout)

    def test_standalone_script_help_runs_without_fastapi(self) -> None:
        """standalone 入口 --help 可独立运行（argparse，不触 DB/LLM）。

        是否真不依赖 FastAPI 由上面两个测试保证（源码扫描 + 屏蔽导入）；
        本测试只验证脚本能独立启动。
        """
        import os

        proc = subprocess.run([sys.executable, "standalone/run_workflow.py", "--help"],
                              cwd=BACKEND_DIR, capture_output=True, text=True,
                              timeout=120, env=dict(os.environ))
        self.assertEqual(proc.returncode, 0, proc.stderr[-1000:])
        self.assertIn("--event-id", proc.stdout)


class TestGraphServiceRun(unittest.IsolatedAsyncioTestCase):
    """统一调用接口：run 便捷入口与分段接口共用同一执行逻辑。"""

    async def test_run_delegates_to_runner(self) -> None:
        from app.article.graph.service import GraphService

        svc = GraphService()
        material = {"id": 1, "event_title": "标题", "source_contents": ["正文"]}
        with mock.patch("app.article.graph.runtime.run_one",
                        return_value={"final_article": "定稿"}) as p:
            state = svc.run(material, "t-run", auto_approve=True)
        self.assertEqual(state["final_article"], "定稿")
        p.assert_called_once_with(material, "t-run", auto_approve=True)


class TestInfrastructureGuards(unittest.TestCase):
    """基础设施守卫：连接不导入建、池参数 Settings 化、线程池统一管理。"""

    def test_db_engine_not_created_at_import(self) -> None:
        """数据库连接不能在模块导入阶段创建（官方规范 6.1）。

        create_async_engine 只允许出现在函数体内部（惰性构建）；
        模块级只允许 None 单例占位。
        """
        src = (BACKEND_DIR / "src/app/core/database.py").read_text(encoding="utf-8")
        for i, line in enumerate(src.splitlines(), start=1):
            if "create_async_engine(" in line:
                self.assertTrue(
                    line.lstrip().startswith(("engine =", "engine = create", " ")),
                    f"database.py 第 {i} 行在模块级创建引擎（import 即连接）：{line.strip()}")

    def test_db_pool_settings_applied(self) -> None:
        """连接池参数必须来自 Settings（官方规范 6.2），不允许硬编码。"""
        from app.core import database
        from app.core.config import Settings

        settings = Settings(
            _env_file=None,
            AP_DATABASE_URL="postgresql+psycopg://u:p@h:5432/d",
            AP_PG_POOL_MAX=3,
            AP_DB_MAX_OVERFLOW=5,
            AP_DB_POOL_RECYCLE=900,
            AP_DB_POOL_PRE_PING=False,
            AP_DB_ECHO=True,
        )
        with mock.patch.object(database, "get_settings", lambda: settings):
            engine = database._build_engine()
        try:
            pool = engine.pool
            self.assertEqual(pool.size(), 3)
            self.assertEqual(pool._max_overflow, 5)
            self.assertEqual(pool._recycle, 900)
            self.assertIs(pool._pre_ping, False)
            self.assertEqual(pool._timeout, 15.0)
            self.assertIs(engine.echo, True)
        finally:
            engine.sync_engine.dispose()

    def test_graph_package_has_no_db_session(self) -> None:
        """Graph 层不拥有业务数据库 Session（官方规范第九节）。

        图包已自包含：节点/装配/运行时/配置/提示词均不触碰业务库；
        业务 CLI（读写任务表）已移到 ../graph_cli.py，不属于图包。
        """
        forbidden = ("AsyncSession", "session_scope", "get_session", "get_engine")
        graph_dir = BACKEND_DIR / "src/app/article/graph"
        offenders: list[str] = []
        for py in sorted(graph_dir.glob("*.py")):
            src = py.read_text(encoding="utf-8")
            for kw in forbidden:
                if kw in src:
                    offenders.append(f"{py.name}:{kw}")
        self.assertEqual(offenders, [],
                         f"graph 包出现数据库 Session 依赖：{offenders}")

    def test_threadpool_only_created_in_core_and_worker(self) -> None:
        """ThreadPoolExecutor 只允许统一池模块与 worker 执行引擎两处创建
        （官方规范 7.2：不允许业务模块各自建池）。"""
        allowed = {"src/app/core/thread_pool.py", "src/app/article/worker.py"}
        offenders: list[str] = []
        for py in BACKEND_DIR.rglob("*.py"):
            rel = py.relative_to(BACKEND_DIR).as_posix()
            if rel.startswith((".venv", "venv", "logs", "scripts")) or "/." in rel:
                continue
            if rel in allowed or rel.startswith("tests"):
                continue
            if "ThreadPoolExecutor(" in py.read_text(encoding="utf-8", errors="ignore"):
                offenders.append(rel)
        self.assertEqual(offenders, [], f"越权创建线程池：{offenders}")


class TestUnifiedThreadPool(unittest.IsolatedAsyncioTestCase):
    """统一线程池：单例、run_blocking 通路、停机释放。"""

    def tearDown(self) -> None:
        from app.core.thread_pool import shutdown_thread_pool

        shutdown_thread_pool()

    async def test_run_blocking_and_singleton(self) -> None:
        from app.core.thread_pool import get_thread_pool, run_blocking

        result = await run_blocking(lambda a, b: a + b, 2, 3)
        self.assertEqual(result, 5)
        pool1 = get_thread_pool()
        pool2 = get_thread_pool()
        self.assertIs(pool1, pool2)  # 惰性单例

    async def test_shutdown_resets_pool(self) -> None:
        from app.core.thread_pool import get_thread_pool, shutdown_thread_pool

        get_thread_pool()
        shutdown_thread_pool()
        self.assertIsNone(__import__("app.core.thread_pool",
                                     fromlist=["_POOL"])._POOL)
        shutdown_thread_pool()  # 幂等

    async def test_worker_shutdown_cancels_and_closes(self) -> None:
        """worker 优雅停机：取消在飞协程并关闭执行线程池（官方规范十四.8）。"""
        import asyncio as _asyncio

        from app.article.worker import ArticleWorker

        worker = ArticleWorker(poll_interval=0.01, concurrency=1)
        holder = _asyncio.Event()
        running = _asyncio.create_task(holder.wait())
        worker._tasks.add(running)
        await worker.shutdown()
        self.assertTrue(running.done())
        self.assertTrue(worker.pool._shutdown)


if __name__ == "__main__":
    unittest.main()


class TestSingleGraphAssembly(unittest.TestCase):
    """官方架构守卫：全仓只允许 builder.py 一处 StateGraph 装配。"""

    def test_stategraph_only_in_builder(self) -> None:
        offenders: list[str] = []
        for py in BACKEND_DIR.rglob("*.py"):
            rel = py.relative_to(BACKEND_DIR).as_posix()
            if rel.startswith((".venv", "venv", "logs", "scripts", "tests")) or "/." in rel:
                continue
            if rel in ("src/app/article/graph/builder.py",):
                continue
            src = py.read_text(encoding="utf-8", errors="ignore")
            if "StateGraph(" in src:
                offenders.append(rel)
        self.assertEqual(offenders, [],
                         f"以下文件自行装配 StateGraph（第二份 Graph 构建）：{offenders}")

    def test_server_graph_never_touches_checkpointer(self) -> None:
        """官方 CLI 图工厂不得触发 saver（本地 .env 配的是生产库 DSN）。

        LangGraph Server 会自动接管持久化并注入平台 checkpointer；工厂
        若调用 get_checkpointer() 会在本地开发时连上生产 Postgres 并建表。
        """
        from langgraph.graph import StateGraph

        from app.article.graph import builder

        with mock.patch.object(
            builder, "get_checkpointer",
            side_effect=AssertionError("server_graph 不应初始化 checkpointer"),
        ):
            graph = builder.server_graph()
            compiled = graph.compile()
        self.assertIsInstance(graph, StateGraph)
        self.assertIsNone(compiled.checkpointer)

    def test_langgraph_json_points_to_safe_factory(self) -> None:
        """Agent Server 配置必须用 server_graph，且指向容器内 article 包。"""
        import json

        cli_cfg_path = BACKEND_DIR / "langgraph" / "langgraph.json"
        if cli_cfg_path.exists():  # 本地 CLI 调试配置（可选，Aegra 部署不依赖）
            cfg = json.loads(cli_cfg_path.read_text(encoding="utf-8"))
            self.assertIn("server_graph", cfg["graphs"]["article"])
            self.assertNotIn("get_graph", cfg["graphs"]["article"])
        # 文档随配置同目录，避免两处维护
        langgraph_dir = BACKEND_DIR / "langgraph"
        self.assertTrue((langgraph_dir / "README.md").is_file())
        # Aegra 私有部署：配置、图入口、镜像、最小依赖、编排文件
        for name in (
            "aegra.json",
            "article_graph.py",
            "Dockerfile.aegra",
            "requirements.aegra.txt",
            "docker-compose.yml",
            ".env.example",
            "DATABASE_SCHEMA.md",
        ):
            self.assertTrue((langgraph_dir / name).is_file(), f"缺少 langgraph/{name}")
        for legacy in ("Dockerfile.langhost", "requirements.langhost.txt"):
            self.assertFalse((langgraph_dir / legacy).exists(), f"残留旧文件 {legacy}")

        # Aegra 只接受文件路径；图包目标目录 /app/agent/article，配置是 /app/aegra.json。
        aegra_cfg = json.loads((langgraph_dir / "aegra.json").read_text(encoding="utf-8"))
        self.assertEqual(aegra_cfg["dependencies"], ["./agent"])
        self.assertEqual(
            aegra_cfg["graphs"]["article"],
            "./agent/article/article_graph.py:server_graph",
        )
        entry = (langgraph_dir / "article_graph.py").read_text(encoding="utf-8")
        self.assertIn("from article.builder import server_graph", entry)
        self.assertNotIn("get_graph", entry)

        # 镜像依赖必须与 FastAPI 侧隔离：CLI 与 API 同版本锁定。
        req_lines = [
            line.strip()
            for line in (langgraph_dir / "requirements.aegra.txt")
            .read_text(encoding="utf-8")
            .splitlines()
            if line.strip() and not line.lstrip().startswith("#")
        ]
        self.assertIn("aegra-cli==0.9.9", req_lines)
        self.assertIn("aegra-api==0.9.25", req_lines)
        self.assertTrue(
            all(not line.lower().startswith("fastapi") for line in req_lines),
            "Aegra 镜像不得安装 fastapi",
        )

        # Dockerfile 用 Aegra 官方 serve 命令，不需要 --allow-blocking。
        dockerfile = (langgraph_dir / "Dockerfile.aegra").read_text(encoding="utf-8")
        self.assertIn("aegra", dockerfile)
        self.assertIn("serve", dockerfile)
        self.assertNotIn("--allow-blocking", dockerfile)
        # 只复制自包含图包到 /app/agent/article，不再整包 COPY src/。
        self.assertIn(
            "COPY src/app/article/graph/*.py /app/agent/article/", dockerfile,
            "Aegra 镜像应把图包复制到 /app/agent/article",
        )
        self.assertIn(
            "COPY src/app/article/graph/prompts/ /app/agent/article/prompts/",
            dockerfile,
            "提示词必须随图包进镜像",
        )
        self.assertIn(
            "COPY langgraph/article_graph.py /app/agent/article/article_graph.py",
            dockerfile,
            "薄入口必须位于 article 包内",
        )
        self.assertIn("PYTHONPATH=/app/agent", dockerfile, "PYTHONPATH 必须与图包目录一致")
        self.assertNotIn("PYTHONPATH=/app/graph", dockerfile, "不得残留旧 /app/graph 布局")
        self.assertNotIn("/app/graph", dockerfile, "Dockerfile 不得残留旧图包路径")
        self.assertNotIn("COPY src/ /app/src/", dockerfile)
        self.assertNotIn("/app/src/app/article/graph", dockerfile)

        # compose 只跑 api，且不再要求许可证 key。
        compose = (langgraph_dir / "docker-compose.yml").read_text(encoding="utf-8")
        self.assertNotIn("langgraph-postgres:", compose)
        self.assertNotIn("langgraph-redis:", compose)
        self.assertNotIn("LANGGRAPH_CLOUD_LICENSE_KEY", compose)
        self.assertIn("aegra-api", compose)
        self.assertNotIn("langhost", compose)

    def test_dockerignore_excludes_runtime_artifacts(self) -> None:
        """采集图片/日志/dev 状态不得进入镜像（曾使镜像凭空多 543MB）。"""
        lines = [
            line.strip()
            for line in (BACKEND_DIR / ".dockerignore").read_text(encoding="utf-8").splitlines()
        ]
        for path in ("src/app/article/images/", "logs/", ".langgraph_api/"):
            self.assertIn(path, lines, f".dockerignore 缺少运行时产物排除项：{path}")

    def test_src_layout_path_anchors_point_to_backend(self) -> None:
        """标准 src layout：基于 __file__ 的路径锚点必须回指 backend/ 根。

        从 backend/app/core 迁到 backend/src/app/core 后曾漏改 parents 层数，
        导致 .env 加载失败（管理员白名单为空→管理接口误 403）、日志落错目录。
        """
        from app.core import config as app_config
        from app.core import logger as app_logger

        self.assertEqual(app_config.BACKEND_DIR, BACKEND_DIR)
        self.assertEqual(app_config.PROJECT_ROOT, BACKEND_DIR.parent)
        self.assertTrue((BACKEND_DIR / ".env").is_file())
        self.assertEqual(app_logger._LOG_DIR, BACKEND_DIR / "logs")

    def test_pyproject_declares_src_layout(self) -> None:
        """打包配置必须 where=src，否则 editable install 找不到 app 包。"""
        import tomllib

        with (BACKEND_DIR / "pyproject.toml").open("rb") as f:
            pyproject = tomllib.load(f)
        find = pyproject["tool"]["setuptools"]["packages"]["find"]
        self.assertEqual(find["where"], ["src"])
        self.assertEqual(find["include"], ["app*"])


class TestLifecycle(unittest.IsolatedAsyncioTestCase):
    """统一生命周期：create_application 初始化顺序与资源释放。"""

    async def test_create_application_wires_and_disposes(self) -> None:
        from langgraph.checkpoint.memory import MemorySaver

        from app.core import database
        from app.core.lifecycle import create_application

        # 内存库 + 隔离 checkpointer + 迁移打桩（迁移仅对 Postgres 生效）
        database.use_memory_engine()
        self.addCleanup(database.dispose_engine)
        with mock.patch("app.article.graph.builder.get_checkpointer",
                        return_value=MemorySaver()), \
             mock.patch("app.core.database.init_db",
                        new=mock.AsyncMock(return_value=True)), \
             mock.patch("app.core.database.dispose_engine",
                        new=mock.AsyncMock()) as p_dispose, \
             mock.patch("app.article.service.migrate_task_columns",
                        new=mock.AsyncMock()), \
             mock.patch("app.article.service.migrate_time_columns",
                        new=mock.AsyncMock()), \
             mock.patch("app.article.service.migrate_article_columns",
                        new=mock.AsyncMock()):
            async with create_application() as rt:
                # graph 已预热编译：同一对象重复获取（惰性单例语义）
                self.assertIsNotNone(rt.graph)
                from app.article.graph.builder import get_graph
                self.assertIs(get_graph(), rt.graph)
            # 退出阶段释放数据库引擎（checkpointer 连接池同路径释放）
            p_dispose.assert_awaited_once()

    def test_close_checkpointer_idempotent(self) -> None:
        """资源正确关闭：未初始化时 close 是 no-op，重复调用幂等。"""
        from types import SimpleNamespace

        from app.article.graph import saver

        saver._CHECKPOINTER = None
        saver.close_checkpointer()      # 未初始化：no-op
        saver.close_checkpointer()      # 幂等

        fake = SimpleNamespace(pool=mock.Mock(), conn=mock.Mock())
        saver._CHECKPOINTER = fake
        saver.close_checkpointer()
        self.assertIsNone(saver._CHECKPOINTER)
        fake.pool.close.assert_called_once()
        fake.conn.close.assert_called_once()
