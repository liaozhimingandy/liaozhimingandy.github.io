# 官方 LangGraph CLI：本地开发与一键构建

本项目同时保留两种运行方式，**互不冲突**：

| 方式 | 入口 | 用途 |
| --- | --- | --- |
| FastAPI + 自建 worker 容器 | `python -m app.article.worker` / `Dockerfile.worker` | 生产业务链路：`/v1/*` API、DB 任务队列、采集/聚合调度 |
| **官方 LangGraph Server（本文）** | `langgraph dev` / `langgraph build` | 用官方 CLI 本地调试图、在 Studio 里可视化审核、构建标准 Agent Server 镜像 |

官方 Server 自带 threads / runs / checkpoints / assistants API 与 Studio UI；
本项目的 `article` 图已在 `langgraph/langgraph.json` 中注册，可直接用 CLI 跑。

所有 LangGraph 专属文件集中在 `backend/langgraph/`：

```
backend/langgraph/
├── langgraph.json   # 官方 CLI 配置（唯一配置源）
└── README.md        # 本文：安装 / 开发 / 构建 / 边界
```

> 配置不在 `backend/` 根目录，因此**所有 CLI 命令都要显式带 `-c langgraph/langgraph.json`**
> （`validate` / `build` / `up` / `dockerfile` 用 `-c`，`dev` 用 `--config`）。
> 路径基准是配置文件所在目录，所以配置里的 `..` 指向 `backend/`。

## 1. 配置

`backend/langgraph/langgraph.json`：

```json
{
  "python_version": "3.14",
  "dependencies": [".."],
  "graphs": {
    "article": "app.article.graph.builder:server_graph"
  },
  "env": "../.env"
}
```

- `python_version: "3.14"`：CLI 默认基础镜像是 `langchain/langgraph-api:3.11`，而本项目依赖
  Python 3.14 内置的 `uuid.uuid7()`；显式指定后 CLI 改用官方 `langchain/langgraph-api:3.14`。
- `dependencies: [".."]`：从本目录向上一级安装 `backend/pyproject.toml` 项目（图节点依赖
  LLM/SQLAlchemy 等）。CLI 会把 `backend/` 作为额外构建上下文 `COPY --from=backend`。
  对应地，`pyproject.toml` 里用 `[tool.setuptools.packages.find] include = ["app*"]`
  显式声明只打包 `app`——否则 flat-layout 下 `app/sql/logs/standalone` 多个顶层目录
  会让 `pip install -e .` 报「Multiple top-level packages discovered」。
- `graphs.article`：指向 **`server_graph()` 工厂**，而不是 `get_graph()`。
  - 工厂返回**未编译**的 `StateGraph`，由平台调用 `compile()` 并注入自己的 checkpointer；
  - 生产 `get_graph()` 会调用 `saver.get_checkpointer()`，本地 `.env` 里配的是生产 Postgres DSN，
    误用会在本地开发时连上生产库并执行 checkpoint 建表。**已被守卫测试锁定**。
- `env: "../.env"`：加载 LLM 网关配置（Python 的 `.env` 不进 Git；构建镜像时 `backend/.dockerignore`
  会排除它，部署时通过环境变量注入即可）。

> 图路径用**包模块路径**（`app.article.graph.builder:...`），不要用文件路径
> `../app/article/graph/builder.py:...`——后者会被 CLI 当作独立模块加载，
> 节点里的相对导入（`from .edges import ...`）会报 `attempted relative import with no known parent package`；
> 且文件路径相对本目录解析，迁移配置后更容易写错。

## 2. 安装 CLI（一次）

在本项目虚拟环境内安装（图依赖只在这里，不能用 `uvx` 隔离环境）：

```bash
cd backend
uv pip install --python .venv/Scripts/python.exe "langgraph-cli[inmem]"
# Unix: uv pip install --python .venv/bin/python "langgraph-cli[inmem]"

# 关键：0.19.x 的 inmem extra 需要 langgraph-api-core-bin（Go core），
# 国内镜像源尚未同步该包，必须从官方 PyPI 补装：
uv pip install --python .venv/Scripts/python.exe --index-url https://pypi.org/simple \
  "langgraph-api[inmem]==0.19.1"
```

校验：

```bash
./.venv/Scripts/langgraph.exe validate -c langgraph/langgraph.json   # valid, 1 graph found
./.venv/Scripts/langgraph.exe --version
```

## 3. 本地开发（无需 Docker）

```bash
cd backend
./.venv/Scripts/langgraph.exe dev --config langgraph/langgraph.json --no-browser --allow-blocking
```

- API：`http://127.0.0.1:2024`（默认端口）
- API Docs：`http://127.0.0.1:2024/docs`
- Studio UI：`https://smith.langchain.com/studio/?baseUrl=http://127.0.0.1:2024`
- `--allow-blocking`：本项目节点是同步函数（内部走线程池调用 LLM），开发服务器默认会因
  同步 I/O 报错，本地加此开关；部署到 Agent Server 时同样需要在配置中允许阻塞。
- 若想用 IDE 断点调试：`--debug-port 5678`；不想自动重载：`--no-reload`。

### 3.1 冒烟测试

```bash
curl -s http://127.0.0.1:2024/ok
# {"ok":true,"services":{"database":"skipped","core_api":"healthy"}}

curl -s -X POST http://127.0.0.1:2024/assistants/search \
  -H 'Content-Type: application/json' -d '{}'
# 返回 graph_id = "article" 的 assistant
```

跑一次带人工审核的图（会在大纲节点停下）：

```bash
THREAD=$(curl -s -X POST http://127.0.0.1:2024/threads \
  -H 'Content-Type: application/json' -d '{}' | python -c "import sys,json;print(json.load(sys.stdin)['thread_id'])")

curl -s -X POST "http://127.0.0.1:2024/threads/$THREAD/runs/wait" \
  -H 'Content-Type: application/json' \
  -d '{"assistant_id":"article","input":{
        "event_title":"示例事件","event_summary":"示例摘要",
        "source_contents":["正文素材..."],"source_urls":[],"need_review":true}}'
```

响应里出现 `__interrupt__`（`stage: outline`）即 HITL 断点正常；审核通过则恢复：

```bash
curl -s -X POST "http://127.0.0.1:2024/threads/$THREAD/runs/wait" \
  -H 'Content-Type: application/json' \
  -d '{"assistant_id":"article","command":{"resume":{"decision":"pass","suggest":""}}}'
```

`need_review: false` 时不中断，一次跑完大纲→母稿→质检→多平台→终稿（多次 LLM 调用，
耗时通常在分钟级）。Studio UI 里也能直接看到断点、点击恢复，比 curl 更直观。

## 4. 一键构建镜像

```bash
cd backend
./.venv/Scripts/langgraph.exe build -c langgraph/langgraph.json -t article-agent:dev
```

CLI 会按官方基础镜像（`langchain/langgraph-api:3.14`）生成 Dockerfile、安装 `dependencies`、
拷贝 `langgraph/langgraph.json` 和代码，最终产出标准 Agent Server 镜像；
产物可用 `langgraph up --image article-agent:dev` 启动。

提醒：

- 构建出的镜像是官方 **licensed Agent Server**：运行时必须提供
  `LANGSMITH_API_KEY`（有 LangGraph Cloud 权限的账号）或
  `LANGGRAPH_CLOUD_LICENSE_KEY`，否则启动即报 `License verification failed`。
  本地免 key 调试请直接用 `langgraph dev`（内存运行时，无需 license）。
- 构建上下文里 `.env` 被 `.dockerignore` 排除，**镜像内没有 LLM 密钥**；
  运行容器时通过环境变量注入 `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`。
- 若 `langgraph build` 卡在拉取基础镜像，可先 `docker pull langchain/langgraph-api:latest` 或
  使用 `--no-pull` 配合本地已有基础镜像。
- 安全提示：可在 `langgraph/langgraph.json` 顶层加 `"image_distro": "wolfi"` 改用 Wolfi 基础镜像。

类生产本地验证（可选，需要 Docker + LangSmith API key，生产需要 license）：

```bash
./.venv/Scripts/langgraph.exe up -c langgraph/langgraph.json --wait --port 8123
```

## 5. 已知边界

- 官方 Server 使用自己的 checkpointer/threads，与本项目 FastAPI 侧 `article_generation_task`
  队列表是**两套独立运行模式**；当前生产链路仍由自建 worker 消费任务表。
- `langgraph dev` 的进程内运行会把状态持久化到本地目录（`.langgraph_api/`），不要把它当生产存储。
- 图节点内部同步 LLM 调用依赖线程池；`--allow-blocking` 只是开发期开关，正式接入 Agent Server
  时应评估节点异步化（与 FastAPI 侧的 `run_blocking` 统一池思路一致）。
