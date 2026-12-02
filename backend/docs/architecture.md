# 后端架构文档（FastAPI + LangGraph）

> 依据 FastAPI（Bigger Applications / Lifespan）、LangGraph（Application
> Structure / Graph API / Persistence）、SQLAlchemy 2.0（asyncio 扩展）官方
> 规范实施。版本以 `pyproject.toml` / `uv.lock` 为准。

## 1. 最终目录结构

```text
backend/
├── main.py                    # FastAPI 入口：create_app + lifespan，无业务逻辑
├── pyproject.toml / uv.lock   # 依赖（uv 管理，标准 src layout）
├── Dockerfile                 # 生产镜像（PYTHONPATH=/app/src）
│
├── src/                       # 标准 src layout：唯一可安装包目录
│   └── app/
│       ├── core/              # 基础设施层（全入口共享）
│       │   ├── config.py      # Settings 单例（pydantic-settings，.env）
│       │   ├── database.py    # AsyncEngine / async_sessionmaker / get_session / session_scope
│       │   ├── thread_pool.py # 统一阻塞任务线程池（run_blocking / shutdown）
│       │   ├── lifecycle.py   # create_application()：三入口统一生命周期
│       │   ├── logger.py      # loguru 日志出口
│       │   └── ...
│       ├── api_common.py      # api_error + 鉴权依赖（Router 层公共件）
│       ├── auth.py            # Logto/dev/passthrough 鉴权
│       ├── portal/            # 门户模块（router/service/models）
│       └── article/           # 文章业务模块
│           ├── router.py      # /v1/articles/* 业务 HTTP 接口
│           ├── graph_router.py# /graph/* 调试接口（SSE 流式/快照/图结构）
│           ├── graph_schemas.py # graph 接口 Pydantic 契约
│           ├── service.py     # ArticleService：业务任务编排（三入口共用）
│           ├── worker.py      # 独立 worker 进程（任务表即队列）
│           ├── scheduler.py   # 采集/聚合调度（asyncio 任务）
│           ├── collector/cluster # 新闻采集与聚类（阻塞调用走线程）
│           ├── dal/article.py # Repository（全 async def，只 flush 不 commit）
│           ├── models.py      # SQLModel 表模型
│           ├── graph_cli.py   # CLI 业务适配器（python -m app.article.graph_cli）
│           └── graph/         # 自包含 LangGraph 图包（可整目录复制进 Aegra）
│               ├── settings.py # 图运行配置（LLM / Checkpointer，.env 自动加载）
│               ├── logger.py  # 独立日志出口（loguru 单例）
│               ├── prompts.py # 提示词加载器（带进程内缓存）
│               ├── prompts/   # 5 组提示词正文 outline/draft/multi_platform/check…
│               ├── state.py   # ArticleState + 审核常量
│               ├── nodes.py   # 7 个节点（同步实现，在线程池中执行）
│               ├── edges.py   # 边注册 + 审核条件路由
│               ├── builder.py # build_graph(checkpointer) 唯一装配 + compile 单例
│               ├── config.py  # LLM 连接（httpx2.Client，verify=False + 分段超时）
│               ├── saver.py   # Checkpointer（Postgres 池/SQLite/Memory）+ 关闭
│               ├── runtime.py # 执行原语（run_step/探测/resume/initial_state）
│               └── service.py # GraphService 门面（无状态单例）
├── standalone/run_workflow.py # 独立运行入口（--event-id / --task-id / --input）
└── tests/                     # pytest（含架构守卫 test_decoupling.py）
```

未创建 `infrastructure/`、`domain/`、`application/` 等空目录：当前规模下
dal/models/service 已承担对应职责，不为目录形式造空文件（规范允许）。

## 2. 整体架构与三条调用链

```text
FastAPI(main.py) ──► Router ──► ArticleService ──► GraphService ──► runtime ──► compiled graph
Standalone(run_workflow.py) ─────┘                    │                        │
Worker(worker.py) ──► TaskDAO.claim(CAS) ─────────────┘                        ▼
                                                        线程池(run_blocking / worker.pool)
                                                              │
                                        checkpointer(saver) ◄── 节点执行（LLM httpx2）
```

- **FastAPI 请求链**：`请求 → Router(依赖注入 get_session/principal) →
  ArticleService → 任务表登记 → run_generation_segment(run_blocking 统一池)
  → GraphService.run_step → 图段执行 → 段级落库`。
- **Standalone 链**：`python -m standalone.run_workflow → create_application()
  → ArticleService.run()/run_generation_segment → 同一 graph → 结果落库 → 退出码`。
- **Worker 链**：`python -m app.article.worker → create_application() →
  轮询任务表 → TaskDAO.claim(CAS 领取) → probe_resume_plan 规划 →
  run_generation_segment(executor=worker.pool) → 心跳/状态落库`。

三入口共用同一套 `ArticleService`、`GraphService`、`build_graph` 装配与
`create_application()` 生命周期（守卫测试固化）。

## 3. ArticleGraph（7 节点）

```text
generate_material ─► generate_outline ─► human_outline_review (interrupt)
                                              │ pass ─► generate_draft ─► human_final_review (interrupt)
                                              │ modify ─► re_generate_outline ─┐
                                              └ reject ─► END ◄────────────────┘
human_final_review: pass ─► generate_multi_platform ─► END ; reject ─► END（终审 modify 降级 reject）
```

- State：`ArticleState`（TypedDict，纯数据——素材/大纲/草稿/审核字段），
  禁入 Session/Request/LLM Client/二进制（图片落盘 `/images/`，State 存路径）。
- 节点为**同步实现**，原因：LLM SDK（langchain-openai → openai/httpx2）同步
  通道 + 工作流段整体在线程池执行，async 节点反而会把阻塞调用带回事件循环。
  这是与官方「优先 async 节点」条款的**有意偏差**，随 LLM SDK 异步化后再迁移。
- 编译：`builder.build_graph(checkpointer=None)` 全仓唯一装配
  （守卫：`StateGraph(` 源码扫描），`get_graph()` 进程内 compile 单例，
  由 `create_application()` 预热一次。

## 4. 生命周期

```text
create_application()  [core/lifecycle.py]
  init:  Settings → init_db(建表+降级内存) → 幂等迁移(3 组) →
         线程池预热 → get_graph() compile 一次
  yield: ApplicationRuntime(graph=…)
  exit:  shutdown_thread_pool(等收尾) → close_checkpointer(连接池) → dispose_engine
```

- FastAPI：`main.py lifespan = async with create_application(): + 调度器/种子`
- Worker：`_amain = async with create_application(): + run_forever / finally shutdown()`
- Standalone：`_run = async with create_application(): + 一次性执行`

不在模块 import 时建任何连接（守卫测试）；Engine/Checkpointer/线程池全部惰性单例。

## 5. 数据库异步架构

- `create_async_engine(postgresql+psycopg://…)`（psycopg3 异步方言）；
  开发/测试 `sqlite+aiosqlite`（StaticPool 内存库）。**无同步 Engine**。
- 池参数全部 Settings 化：`AP_PG_POOL_MAX(size)`、`AP_DB_MAX_OVERFLOW`、
  `AP_DB_POOL_TIMEOUT`、`AP_DB_POOL_RECYCLE`、`AP_DB_POOL_PRE_PING`、
  `AP_DB_ECHO`、`AP_PG_CONNECT_TIMEOUT`（守卫测试断言生效）。
- 连接总量估算（多进程部署须对照 PostgreSQL max_connections）：
  `API进程 × (size+overflow) + Worker进程 × (size+overflow) + checkpointer 池(4) + 运维余量`。
- Session 生命周期：请求级 `get_session`（FastAPI Depends，请求结束关闭）；
  后台任务 `session_scope()`（commit/rollback 出口）；不同 Task 不共享；
  Session 不进 State、不挂单例。`expire_on_commit=False, autoflush=False`。
- Repository（`dal/article.py`，30 个方法全 async def）：只 flush 不 commit，
  事务出口在 service 层；不建 Engine、不建 Session。

## 6. 线程池

- `core/thread_pool.py`：`get_thread_pool()`（大小 = `THREAD_POOL_MAX_WORKERS`），
  `run_blocking(fn, *args, executor=None)`，`shutdown_thread_pool()`（幂等，
  等待 `THREAD_POOL_SHUTDOWN_WAIT` 秒）。inline 模式的图段/checkpoint 探测/
  collector 图片下载全部走统一池。
- worker 持有独立执行池（`ARTICLE_WORKER_CONCURRENCY`，named threads）——
  它是 worker 的执行引擎，随 worker 生命周期管理（守卫：全仓只允许这两处
  创建 ThreadPoolExecutor）。
- 已知限制：asyncio 取消不能终止已在线程中运行的同步函数——worker 停机时
  在跑图段停在 running，靠心跳超时（`ARTICLE_WORKER_STALE_SECONDS`）由其他
  worker 接管续跑。

## 7. Checkpointer（与业务库独立资源）

- `saver.py` 优先级：PostgresSaver（psycopg_pool 连接池 min1/max4，autocommit，
  prepare_threshold=None 适配 PgBouncer）→ SqliteSaver（`AP_CHECKPOINT_SQLITE`）
  → MemorySaver 兜底；`close_checkpointer()` 幂等，由生命周期统一关闭。
- 业务库 Engine 与 checkpointer 连接池是两类独立资源：各自的池/事务/关闭路径，
  不共享 Session（守卫：graph 包无 Session 依赖）。

## 8. Task / Thread / Checkpoint

- Task = `article_generation_task` 表（task_id/event_id/thread_id/status/
  review_decision/claimed_by/heartbeat_at/…）；Thread = thread_id
  （`event_{id}_{uuid}`，任务创建时生成，恢复用原值）；Checkpoint = 按
  thread_id 存于 checkpointer。
- 状态机：`queued → running → waiting_approval ⇄ running → done/failed/
  cancelled`；取消仅允许 queued/waiting_approval/failed（幂等，running/done 拒绝）。
- 一致性：审批决定先落表后消费（worker 清字段防重复消费）；进程死在
  「interrupt 与落库之间」由 `probe_resume_plan` 还原审批卡；`_finalize_done`
  有 done 幂等护栏；CAS 领取（`TaskDAO.claim`）防多 worker 重复执行。
- State 演进兼容：改 ArticleState 字段会使旧 checkpoint 恢复失败——
  新增字段给默认值（`.get()` 兜底），不删改旧字段；重大变更须换 thread_id 前缀。

## 9. 并发隔离

- 每任务独立 thread_id（守卫测试：双线程并发 run_graph_step 状态互不串扰）。
- inline 全局 `_GENERATION_LOCK` 串行（LLM 网关单并发）；worker 并发 =
  线程池大小，CAS 领取防重。后台协程 `_spawn_background` 强引用防 GC。
- graph_router 同步路由用 `def`（FastAPI 自动放线程池），不阻塞 SSE 事件循环。

## 10. 异常处理

- `api_error()` 统一 HTTP 错误结构（`src/app/api_common.py`）；业务层结构化异常
  `GeneratorUnavailableError`/`EventBusyError`（含前缀兼容）→ 503/409。
- 段级瞬时故障重试（3 次、指数退避、checkpoint 续跑不重耗 LLM）；
  worker 单任务异常收敛到任务表，不拖垮进程；单轮扫描失败下一轮重试。

## 11. 架构守卫（tests/test_decoupling.py，14 项）

workflow 核心禁 FastAPI（源码扫描 + 屏蔽导入子进程）｜单一 StateGraph 装配｜
graph 包无 DB Session｜线程池仅两处创建｜连接不导入建｜池参数 Settings 化｜
生命周期 wire/dispose｜checkpointer 关闭幂等｜统一池单例/释放｜worker 优雅停机。

## 12. 测试与运行

- 后端：`uv run --directory backend --with pytest python -m pytest tests/ -q`
  → **241 passed, 1 skipped**（含 4 subtests）。
- 三种运行方式：
  - FastAPI：`uv run --directory backend python main.py`
  - Standalone：`python -m standalone.run_workflow --event-id 2 [--task-id] [--input]`
  - Worker：`python -m app.article.worker`（配 `ARTICLE_EXECUTION_MODE=worker`，
    两种模式互斥）

## 13. 已知偏差与遗留风险

1. **节点为同步实现**（上文 §3 说明，受 LLM SDK 同步通道限制）。
2. **LangGraph Server 为独立运行方式**：`langgraph/langgraph.json` 用未编译
   工厂 `server_graph()` 接入官方 CLI（与生产 `get_graph()` 的 checkpointer 隔离），
   详见 `langgraph/README.md`；生产业务链路仍走 FastAPI + worker。
3. **response_model 未全端点覆盖**：portal/configs 已用，article 返回裸 dict
   ——建议后续统一，改动面大未并入本轮。
4. **心跳为段级粒度**：单节点超 900s 会被误判失联接管，部署时按最长节点调
   `ARTICLE_WORKER_STALE_SECONDS`。
5. **collector 图片下载并发**由统一池大小（默认 4）决定，原为临时池 8，
   如需更高并发调 `THREAD_POOL_MAX_WORKERS`。
