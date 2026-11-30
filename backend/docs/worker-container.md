# LangGraph Worker 容器部署指南

## 为什么要独立容器

文章生成工作流（LangGraph）是分钟级 CPU/LLM 密集任务，与 HTTP API 混在一个
进程里会互相拖累（API 进程还要承担采集/聚合调度）。worker 执行模式把职责
拆开，**`article_generation_task` 表就是队列**：

| 进程 | 职责 | 执行模式 |
| --- | --- | --- |
| `fastapi-ap`（API） | 任务登记（POST /generate 入队）、审批决定落表、失败重试 | `ARTICLE_EXECUTION_MODE=worker`（不执行任何 LangGraph 代码） |
| `fastapi-ap-worker`（worker） | 常驻轮询任务表 → CAS 领取 → ThreadPoolExecutor 执行图段 → 段级落库/心跳 | 镜像内默认 `ARTICLE_EXECUTION_MODE=worker` |

两种模式互斥：切到 worker 模式后 **API 侧必须同样设为 worker**，否则同一任务
可能被 API 内联协程与 worker 双重消费。

## 镜像

| 镜像 | Dockerfile | 依赖清单 | 说明 |
| --- | --- | --- | --- |
| `fastapi-ap` | `backend/Dockerfile` | `requirements.txt` | API：uvicorn :8080 + `/v1/health` 探针 |
| `fastapi-ap-worker` | `backend/Dockerfile.worker` | `requirements.worker.txt`（精简子集） | worker：无 HTTP 端口，只连数据库 |

worker 精简项：不装 fastapi/uvicorn/PyJWT（Web/鉴权）、requests/trafilatura
（采集）、jieba/numpy/simhash（聚类可选件）——worker 不启动 scheduler，
cluster 模块不会被 import。版本与 `requirements.txt` 严格对齐。

由 `.github/workflows/build-images.yml` 的 matrix 一次构建并推送两个镜像到
GHCR / Docker Hub / 阿里云 ACR，标签策略一致（`dev` / `sha-<commit>` /
`latest` / `APP_VERSION`）。

本地构建：

```bash
cd backend
docker build -f Dockerfile.worker -t fastapi-ap-worker:local .
```

## 部署（docker compose）

参考 `backend/docker-compose.worker.yml` 示例，要点：

1. **两个服务共用同一份 `.env`**（数据库 DSN / LLM 网关 / 鉴权配置一致）；
2. API 服务显式设置 `ARTICLE_EXECUTION_MODE: "worker"`；
3. worker 镜像默认即 worker 模式，按需覆盖：
   - `ARTICLE_WORKER_CONCURRENCY`（执行并发度 = 线程池线程数，默认 2）；
   - `ARTICLE_WORKER_POLL_INTERVAL`（轮询间隔，默认 3s）；
   - `ARTICLE_WORKER_STALE_SECONDS`（心跳失联阈值，默认 900s，
     **必须大于单个工作流节点最长耗时**）；
4. worker 不暴露端口、无 HTTP 探针：存活监控用容器进程状态 + 任务表心跳
   （失联任务由其他 worker 自动接管续跑，业务层自愈）；
5. **横向扩容**：`docker compose up -d --scale langgraph-worker=3` 即可，
   CAS 领取（DB 行级裁决）保证多 worker 不重不漏；
6. 停机：`stop_grace_period` 内优雅收尾；超时未完成的段由心跳超时被接管。

## 数据库与检查点

- worker 启动时执行幂等迁移（`core.lifecycle` → `article_service.migrate_*`），
  多个 worker 与 API 并发执行迁移是安全的（幂等设计）；
- LangGraph 检查点须与 API 共用同一存储（生产：Postgres，`AP_PG_*` /
  `AP_DATABASE_URL`；检查点 DSN 缺省与业务库一致），断点续跑/审批恢复
  才能跨进程工作。

## 冒烟验证

```bash
# 依赖导入冒烟（CI verify 同款）
docker run --rm --entrypoint python <worker-image> -c \
  "from app.article.worker import ArticleWorker, main; print('ok')"

# 真实启动（无 DSN 时降级 SQLite 内存库，只验证进程能常驻）
timeout 15 docker run --rm --entrypoint python <worker-image> -m app.article.worker
# 预期日志：lifecycle 初始化完成 -> [article-worker] worker 启动：id=... 并发=2 ...
```
