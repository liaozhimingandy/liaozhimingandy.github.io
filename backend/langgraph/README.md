# LangGraph Agent Server：Aegra 私有部署

本项目同时保留三种入口，**互不冲突**：

| 方式 | 入口 | 用途 |
| --- | --- | --- |
| FastAPI + 自建 worker 容器 | `python -m app.article.worker` / `Dockerfile.worker` | 生产业务链路：`/v1/*` API、DB 任务队列、采集/聚合调度 |
| 官方 `langgraph dev`（可选） | `langgraph dev --config langgraph/langgraph.json` | 本地快速调试图、Studio 可视化审核（需保留该配置文件） |
| **Aegra 私有部署（本文重点）** | `docker compose up -d --build` | 自有 Postgres + Redis 上跑标准 Agent Protocol API，**不需要许可证 key** |

Aegra（<https://github.com/aegra/aegra>，文档 <https://docs.aegra.dev/guides/deployment>）
是 Apache 2.0 的开源自托管 Agent Protocol Server，兼容 LangGraph SDK / Studio / Agent Chat UI，
提供 threads / runs / checkpoints / assistants 与 HITL 中断恢复。它不依赖 LangSmith 云，
也不需要 `LANGSMITH_API_KEY` 或 `LANGGRAPH_CLOUD_LICENSE_KEY`。

所有 Agent Server 专属文件集中在 `backend/langgraph/`：

```
backend/langgraph/
├── langgraph.json                # 官方 CLI 本地调试配置
├── aegra.json                    # Aegra 部署配置（唯一部署配置源）
├── article_graph.py              # Aegra 图入口：复用 server_graph()
├── Dockerfile.aegra              # Aegra 私有部署镜像
├── requirements.aegra.txt        # 镜像专用最小依赖（与业务 API 依赖隔离）
├── docker-compose.yml            # 只跑 api 容器；PG/Redis 外部提供
├── .env.example                  # compose 变量模板
├── DATABASE_SCHEMA.md            # 表结构与运维手册（本文第 7 节入口）
└── README.md                     # 本文
```

## 1. 配置

`backend/langgraph/aegra.json`：

```json
{
  "dependencies": ["../graph"],
  "graphs": {
    "article": "../graph/article/article_graph.py:server_graph"
  }
}
```

容器内目录约定：

```
/app/graph/article/                  # article 图包（builder/nodes/settings/prompts…）
/app/graph/article/article_graph.py  # 薄入口：from article.builder import server_graph
/app/langgraph/aegra.json            # 配置
```

- `dependencies: ["../graph"]`：Aegra 按**配置文件目录**解析并插入 `sys.path`，
  即把 `/app/graph` 加进路径，使 `article` 成为可导入包；镜像同时设
  `PYTHONPATH=/app/graph` 兜底。
- `graphs` 路径相对配置文件目录：`../graph/article/article_graph.py`。
- 图入口在 `article` 包内，但被 Aegra 以**文件方式**加载，因此入口必须用
  绝对包导入 `from article.builder import server_graph`（包内模块之间仍可用相对导入）。
- `server_graph()` 返回**未编译**的 `StateGraph`，由 Aegra 注入自己的 checkpointer 并编译。
  不要改成 `get_graph()`——后者会调用业务侧 `get_checkpointer()`，在部署环境连错数据库并建表。
  **已被守卫测试锁定**。
- `langgraph.json`（如保留）仅供本地 `langgraph dev` 使用；当前部署链路只依赖 `aegra.json`。

Aegra 配置解析顺序：`AEGRA_CONFIG` 环境变量 → `aegra.json` → `langgraph.json`。
镜像 CMD 显式传 `--config aegra.json`，不会误读调试配置。

## 2. 本地开发 CLI（可选）

在本项目虚拟环境内安装（图依赖只在这里）：

```bash
cd backend
uv pip install --python .venv/Scripts/python.exe "langgraph-cli[inmem]"
uv pip install --python .venv/Scripts/python.exe --index-url https://pypi.org/simple \
  "langgraph-api[inmem]==0.19.1"
uv pip install --python .venv/Scripts/python.exe -e .
```

启动：

```bash
cd backend
./.venv/Scripts/langgraph.exe dev --config langgraph/langgraph.json --no-browser --allow-blocking
```

- API：`http://127.0.0.1:2024`，Docs：`/docs`
- Studio：`https://smith.langchain.com/studio/?baseUrl=http://127.0.0.1:2024`
- `--allow-blocking`：官方 dev server 会拦截同步节点；Aegra 没有这个限制，CMD 无需该参数。
- 进程内状态落在 `backend/.langgraph_api/`，不要当生产存储。

## 3. 镜像依赖边界

Aegra 0.9.x 自带 FastAPI / SQLAlchemy / LangGraph 运行栈，因此
`requirements.aegra.txt` 只列图运行所需最小依赖，不安装 `backend` 根包：

```
aegra-cli==0.9.9
aegra-api==0.9.25
loguru>=0.7
pydantic-settings>=2.7
httpx2>=2.16
langchain-openai>=1.8.5
```

图包 `app.article.graph` 已自包含（`settings.py` 读环境变量、`logger.py` 走 loguru、
`prompts/` 内置提示词），不再 import `app.core` / `app.article` 其他模块，因此
无需 `sqlmodel` / `sqlalchemy` / `aiosqlite` 等业务库依赖。

> 版本说明：国内 PyPI 镜像目前同步到 `aegra-cli 0.9.9` / `aegra-api 0.9.25`，
> 官方最新为 0.13.x。升级时两个版本必须一起改，并把 `PIP_INDEX_URL` 指向官方源
> （或等镜像同步），否则 CLI/API 版本错配会导致启动失败。

镜像只复制图包源码与提示词到 `/app/graph/article/`，并把薄入口复制为
`/app/graph/article/article_graph.py`；不复制 `.env`、采集图片和业务 API 层。

## 4. 构建镜像

```bash
cd backend
docker build -f langgraph/Dockerfile.aegra -t aegra-article:latest .
```

默认 pip 源是清华 PyPI 镜像；换源或走代理：

```bash
docker build -f langgraph/Dockerfile.aegra -t aegra-article:latest \
  --build-arg PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple .

# 容器里的 127.0.0.1 指向容器自身，代理必须写 host.docker.internal
docker build -f langgraph/Dockerfile.aegra -t aegra-article:latest \
  --build-arg HTTP_PROXY=http://host.docker.internal:7890 \
  --build-arg HTTPS_PROXY=http://host.docker.internal:7890 \
  --add-host=host.docker.internal:host-gateway .
```

代理/镜像源只在构建阶段通过 `ARG` 生效，不会写进镜像运行时环境变量。

## 5. 私有部署（宿主机不装 CLI）

前置条件：

- Docker + Docker Compose v2.24+（`env_file.required: false` 需要该版本）；
- Windows 上请用 Docker 容器跑 `aegra serve`：官方文档说明 Windows 宿主机的
  ProactorEventLoop 与 psycopg 不兼容，`aegra dev` 可在 Windows 用，生产请用 Docker 或 Linux；
- 外部 PostgreSQL（Aegra 用它存 threads/checkpoints）；
- Redis 可选：`REDIS_BROKER_ENABLED=false` 时单实例进程内执行；
  多副本生产设 `true` 并提供 `REDIS_URL`；
- LLM 网关可达；**不需要** LangSmith key 或 license key。

```bash
cd backend/langgraph
cp .env.example .env
# 必填：DATABASE_URL、LLM_API_KEY
docker compose up -d --build

curl http://127.0.0.1:8123/health
curl http://127.0.0.1:8123/ready
curl http://127.0.0.1:8123/info
curl -s -X POST http://127.0.0.1:8123/assistants/search \
  -H 'Content-Type: application/json' -d '{}'
# 返回 graph_id = "article" 的 assistant
```

关键约定：

- compose 只定义一个 `aegra-api` 服务；PG/Redis 用外部的，DSN 写在 `.env`。
- `.env` 同时用于 compose 变量替换和容器环境注入，`.env.example` 列出全部变量。
- 容器内部端口 `2026`，宿主机默认映射 `8123`；镜像 CMD 固定
  `aegra serve --host 0.0.0.0 --port 2026 --config aegra.json`。
- Aegra 默认启动时执行 Alembic 迁移；多副本时设 `RUN_MIGRATIONS_ON_STARTUP=false`，
  发布前单独跑一次 `aegra db upgrade`。
- 默认 `AUTH_TYPE=noop`（不校验请求方）。正式对外时改为 `custom` 并在 `aegra.json`
  配 `auth.path`，或前置网关做鉴权。
- 对外可用 Traefik：把 `aegra-api` 接入已有 `proxy` 外部网络并加路由 labels
  （写法参考 `backend/docker-compose.yml`）。

常用运维：

```bash
docker compose ps
docker compose logs -f aegra-api
docker compose restart aegra-api
docker compose down          # 状态在外部 PG，停止容器不会丢
```

## 6. 已知边界

- Aegra 使用自己的 checkpointer/threads，与本项目 FastAPI 侧 `article_generation_task`
  队列表是**两套独立运行模式**；当前生产业务链路仍由自建 worker 消费任务表。
- `langgraph dev` 状态落在本地 `.langgraph_api/`；Aegra 持久化到外部 Postgres，两者不互通。
- 图节点内部同步 LLM 调用仍建议在节点内走线程池；Aegra 不像官方 dev server 那样拦截同步节点，
  但事件循环被 CPU 密集任务阻塞的老问题仍要靠 `run_blocking()` 解决。
- Aegra 是第三方项目，升级前先看 release；`requirements.aegra.txt` 锁定 CLI/API 版本。

## 7. 数据库表结构与运维

Aegra 与 LangGraph 会在外部 Postgres 的 `public` schema 下自动创建 **12 张表**：
控制面 6 张（`thread` / `assistant` / `assistant_versions` / `runs` / `crons` / `alembic_version`），
LangGraph 持久层 6 张（`checkpoints` / `checkpoint_blobs` / `checkpoint_writes` /
`checkpoint_migrations` / `store` / `store_migrations`）。

字段定义、索引与级联关系、状态流转、常用巡检 SQL、清理与备份策略见
[`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md)。重点提醒：删除 `thread` 不会级联清理
`checkpoint_*` 表；当前锁定的 0.9.25 版本没有自动 TTL 清扫，长期运行需自行归档。
