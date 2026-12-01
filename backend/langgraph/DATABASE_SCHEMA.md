# Aegra / LangGraph 数据库表结构与运维手册

> 适用范围：`backend/langgraph/aegra.json` + `aegra-article:latest` 镜像
> （aegra-api 0.9.25 / langgraph-checkpoint-postgres 3.2.1）。
> 本文的表结构从**干净 PostgreSQL 16 实例首次启动 Aegra 后实际导出**，共 12 张表，
> 全部位于 `public` schema。表中主键多为 `text` 类型的 UUID 字符串，时间字段均为
> `timestamptz`。

## 1. 谁在写这些表

| 写入方 | 表 | 说明 |
| --- | --- | --- |
| Aegra 控制面（启动时 Alembic 迁移） | `alembic_version`、`thread`、`assistant`、`assistant_versions`、`runs`、`crons` | 管理 assistant / thread / run / 定时任务 |
| LangGraph 持久层（checkpointer / store 自行建表） | `checkpoints`、`checkpoint_blobs`、`checkpoint_writes`、`checkpoint_migrations`、`store`、`store_migrations` | 图状态快照、channel 值、pending writes、跨 thread KV |
| 业务 FastAPI 服务（另一个库） | `article_generation_task` 等业务表 | **不在本文范围**，不要与 Aegra 库混用 |

## 2. 表清单速查

| 表名 | 归属 | 作用 | 主要写入时机 | 数据增长 |
| --- | --- | --- | --- | --- |
| `alembic_version` | Aegra | 记录控制面迁移版本 | 启动迁移时 | 1 行，几乎不变 |
| `assistant` | Aegra | assistant 当前定义（绑定 graph、配置、版本） | 启动同步默认 assistant、用户创建/更新 | 少量 |
| `assistant_versions` | Aegra | assistant 历史版本 | assistant 配置/上下文变更 | 随变更次数增长 |
| `thread` | Aegra | 会话元数据与状态 | 创建 thread、run 状态变化 | 随会话数增长 |
| `runs` | Aegra | 每次 run 的记录、输入输出、租约 | 创建/执行/结束 run | **增长最快**，重点运维对象 |
| `crons` | Aegra | 定时 run 定义与调度状态 | 创建 cron、调度器领取 | 少量 |
| `checkpoints` | LangGraph | 每个检查点的状态快照（JSONB） | 图每次写入 checkpoint | 随 run 步数增长 |
| `checkpoint_blobs` | LangGraph | channel 值的序列化大对象 | checkpoint 写入 channel | 随状态体积增长 |
| `checkpoint_writes` | LangGraph | 尚未提交/中断恢复用的写入记录 | HITL interrupt、任务中间写入 | 随中断次数增长 |
| `checkpoint_migrations` | LangGraph | checkpointer schema 版本 | checkpointer 初始化 | 1~少量，勿删 |
| `store` | LangGraph | 跨 thread 的 KV（支持 TTL） | 应用写 store | 取决于业务使用 |
| `store_migrations` | LangGraph | store schema 版本 | store 初始化 | 1~少量，勿删 |

## 3. 字段详解

### 3.1 `alembic_version`（版本标记，勿手工删除）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `version_num` | varchar NOT NULL | 当前 Alembic revision；唯一索引 `alembic_version_pkc` |

### 3.2 `assistant`（assistant 当前定义）

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `assistant_id` | text PK | `gen_random_uuid()::text` | assistant 唯一 ID |
| `name` | text NOT NULL | — | 显示名；默认 assistant 名为 `article` |
| `description` | text | — | 描述 |
| `graph_id` | text NOT NULL | — | 对应 `aegra.json` 里的图 ID（本项目为 `article`） |
| `config` | jsonb NOT NULL | `{}` | 该 assistant 的图配置 |
| `user_id` | text NOT NULL | — | 归属用户；noop 鉴权下为 `anonymous` |
| `created_at` / `updated_at` | timestamptz NOT NULL | `now()` | 创建/更新时间 |
| `context` | jsonb NOT NULL | `{}` | 运行时上下文 |
| `version` | integer NOT NULL | `1` | 当前版本号，更新时递增 |
| `metadata` | jsonb NOT NULL | `{}` | 自定义元数据 |

唯一索引：`idx_assistant_user`（user_id）、`idx_assistant_user_assistant`（user_id, assistant_id）、
`idx_assistant_user_graph_config`（user_id, graph_id, md5(config::text)）；
GIN 索引：`idx_assistant_metadata_gin`（metadata jsonb_path_ops），用于 metadata 搜索。

### 3.3 `assistant_versions`（assistant 版本历史）

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `assistant_id` | text PK（联合） | — | 外键 → `assistant.assistant_id`，`ON DELETE CASCADE` |
| `version` | integer PK（联合） | — | 版本号 |
| `graph_id` | text NOT NULL | — | 当时的图 ID |
| `config` / `context` | jsonb | — | 当时的配置与上下文 |
| `created_at` | timestamptz NOT NULL | `now()` | 版本创建时间 |
| `metadata` | jsonb NOT NULL | `{}` | 版本元数据 |
| `name` / `description` | text | — | 当时的名称与描述 |

### 3.4 `thread`（会话）

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `thread_id` | text PK | — | 会话 ID |
| `status` | text NOT NULL | `idle` | 取值：`idle` / `busy` / `interrupted` / `error` |
| `metadata_json` | jsonb NOT NULL | `{}` | 会话元数据；GIN 索引 `idx_thread_metadata_gin` |
| `user_id` | text NOT NULL | — | 归属用户；索引 `idx_thread_user` |
| `created_at` / `updated_at` | timestamptz NOT NULL | `now()` | 创建/更新时间 |

### 3.5 `runs`（运行记录，重点运维表）

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `run_id` | text PK | `gen_random_uuid()::text` | run ID |
| `thread_id` | text NOT NULL | — | 外键 → `thread.thread_id`，`ON DELETE CASCADE` |
| `assistant_id` | text | — | 外键 → `assistant.assistant_id`，`ON DELETE CASCADE` |
| `status` | text NOT NULL | `pending` | 取值：`pending` / `running` / `success` / `error` / `timeout` / `interrupted` |
| `input` | jsonb | `{}` | run 输入 |
| `config` | jsonb | — | 传入的 RunnableConfig |
| `output` | jsonb | — | 成功后的输出 |
| `error_message` | text | — | 失败原因 |
| `user_id` | text NOT NULL | — | 归属用户 |
| `created_at` / `updated_at` | timestamptz NOT NULL | `now()` | 创建/更新时间 |
| `context` | jsonb | — | 运行时上下文 |
| `execution_params` | jsonb | — | 执行参数（durability、stream_mode 等） |
| `claimed_by` | text | — | 多副本 Redis 模式下持有租约的 worker 名 |
| `lease_expires_at` | timestamptz | — | 租约到期时间；超时由 reaper 回收 |

索引：`idx_runs_lease_reaper`（status, lease_expires_at）、`idx_runs_status`、`idx_runs_created_at`、
`idx_runs_thread_id`、`idx_runs_assistant_id`、`idx_runs_user`。

### 3.6 `crons`（定时任务）

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `cron_id` | text PK | `gen_random_uuid()::text` | 定时任务 ID |
| `assistant_id` | text NOT NULL | — | 外键 → `assistant.assistant_id`，`ON DELETE CASCADE` |
| `thread_id` | text | — | 外键 → `thread.thread_id`，`ON DELETE CASCADE`；可为空 |
| `user_id` | text NOT NULL | — | 归属用户 |
| `schedule` | text NOT NULL | — | 调度表达式 |
| `payload` / `metadata` | jsonb NOT NULL | `{}` | 运行输入与元数据 |
| `on_run_completed` | text | — | 完成后的动作（如删除临时 thread） |
| `enabled` | boolean NOT NULL | `true` | 是否启用 |
| `end_time` / `next_run_date` | timestamptz | — | 结束时间 / 下次执行时间 |
| `created_at` / `updated_at` | timestamptz NOT NULL | `now()` | 创建/更新时间 |
| `claimed_until` | timestamptz | — | 调度领取锁，防止多副本重复触发 |

索引：`idx_cron_next_run`（enabled, next_run_date）、`idx_cron_assistant_id`、`idx_cron_thread_id`、`idx_cron_user`。

### 3.7 `checkpoints`（LangGraph 状态快照）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `thread_id` | text PK（联合） | 会话 ID |
| `checkpoint_ns` | text PK（联合） | 检查点命名空间；单图通常为 `''`，子图为对应路径 |
| `checkpoint_id` | text PK（联合） | 检查点 ID |
| `parent_checkpoint_id` | text | 父检查点，用于回放分支 |
| `type` | text | 检查点类型 |
| `checkpoint` | jsonb NOT NULL | 状态快照主体 |
| `metadata` | jsonb NOT NULL | 元数据（默认 `{}`） |

索引：`checkpoints_thread_id_idx`（thread_id）。

### 3.8 `checkpoint_blobs`（channel 值）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `thread_id` / `checkpoint_ns` / `channel` / `version` | text PK（联合） | 定位某个 channel 的某个版本 |
| `type` | text NOT NULL | 序列化类型 |
| `blob` | bytea | 序列化后的 channel 值；可为 NULL（标记删除） |

索引：`checkpoint_blobs_thread_id_idx`（thread_id）。

### 3.9 `checkpoint_writes`（中间写入 / HITL 恢复）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `thread_id` / `checkpoint_ns` / `checkpoint_id` / `task_id` / `idx` | 联合 PK | 唯一确定一次写入 |
| `channel` | text NOT NULL | 目标 channel |
| `type` | text | 序列化类型 |
| `blob` | bytea NOT NULL | 写入值 |
| `task_path` | text NOT NULL | 任务路径，默认 `''` |

索引：`checkpoint_writes_thread_id_idx`（thread_id）。**HITL 中断恢复依赖这张表**，不要手工清空正在等待审核的 thread 数据。

### 3.10 `checkpoint_migrations` / `store_migrations`（版本标记，勿删）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `v` | integer PK | LangGraph 内部 schema 版本 |

### 3.11 `store`（跨 thread KV）

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `prefix` | text PK（联合） | — | 命名空间前缀 |
| `key` | text PK（联合） | — | 键 |
| `value` | jsonb NOT NULL | — | 值 |
| `created_at` / `updated_at` | timestamptz | `CURRENT_TIMESTAMP` | 创建/更新时间 |
| `expires_at` | timestamptz | — | 过期时间；部分索引 `idx_store_expires_at` |
| `ttl_minutes` | integer | — | TTL 分钟数 |

索引：`store_pkey`（prefix, key）、`store_prefix_idx`（prefix text_pattern_ops，支持前缀扫描）、`idx_store_expires_at`。

## 4. 索引与级联关系要点

| 类别 | 内容 | 运维含义 |
| --- | --- | --- |
| 级联删除 | `runs.thread_id`、`crons.thread_id` → `thread`，`runs.assistant_id`、`crons.assistant_id`、`assistant_versions.assistant_id` → `assistant`，均为 `ON DELETE CASCADE` | 删除 thread 会连带删除其 runs/crons；删除 assistant 会连带删除版本、runs、crons |
| 无级联 | `checkpoints` / `checkpoint_blobs` / `checkpoint_writes` **没有指向 thread 的外键** | 仅删除 `thread` 行不会清理 checkpoint 数据，需按 `thread_id` 单独处理（见第 7 节） |
| 搜索索引 | `thread.metadata_json`、`assistant.metadata` 上的 GIN（jsonb_path_ops） | 支撑 `threads/search`、`assistants/search` 的 metadata 过滤 |
| 租约索引 | `idx_runs_lease_reaper`（status, lease_expires_at） | 多副本模式下 reaper 扫描过期租约依赖它，不要删除 |
| 唯一约束 | `idx_assistant_user_graph_config`（user_id, graph_id, md5(config::text)） | 同一用户下同名图+相同配置只允许一个 assistant |

## 5. 状态流转与运行机制

- **run 生命周期**：`pending` → `running` → `success` / `error` / `timeout` / `interrupted`。
- **Redis 模式**（`REDIS_BROKER_ENABLED=true`）：worker 领取 pending run 时写入 `claimed_by`
  和 `lease_expires_at` 并置为 `running`；心跳续租；租约过期后 reaper 将其重置为 `pending`
  重新入队；长时间停留在 pending 的 run 由 `STUCK_PENDING_THRESHOLD_SECONDS`（默认 120 秒）
  扫描兜底。当前 `.env.example` 默认是 `false`，run 作为进程内 asyncio 任务执行，这两个字段通常为空。
- **HITL**：图在 `interrupt` 前写入 `checkpoints` / `checkpoint_blobs`，未提交的写入留在
  `checkpoint_writes`；恢复时从这些表重建状态。正在等待审核的 thread 不要清理。
- **assistant**：启动时为 `aegra.json` 中每个图同步一个默认 assistant（本项目为 `article`）。
  配置/上下文变更会递增 `version` 并写入 `assistant_versions`。
- **crons**：调度器按 `enabled, next_run_date` 扫描，`claimed_until` 避免多副本重复执行。

## 6. 常用运维 SQL

```sql
-- 6.1 各表行数与占用空间
SELECT relname AS table_name, n_live_tup AS rows,
       pg_size_pretty(pg_total_relation_size(relid)) AS total_size
FROM pg_stat_user_tables
ORDER BY pg_total_relation_size(relid) DESC;

-- 6.2 查看未完成的 run（含卡住的租约）
SELECT run_id, thread_id, status, claimed_by, lease_expires_at, created_at
FROM runs
WHERE status IN ('pending', 'running')
ORDER BY created_at;

-- 6.3 租约已过期但尚未被 reaper 回收的 run（Redis 模式）
SELECT run_id, thread_id, claimed_by, lease_expires_at
FROM runs
WHERE status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at < now();

-- 6.4 某 thread 的 checkpoint 数量
SELECT count(*) FROM checkpoints WHERE thread_id = '_THREAD_ID_';

-- 6.5 assistant 版本历史
SELECT version, name, created_at FROM assistant_versions
WHERE assistant_id = '_ASSISTANT_ID_' ORDER BY version DESC;

-- 6.6 即将过期的 store 项
SELECT prefix, key, expires_at FROM store
WHERE expires_at IS NOT NULL AND expires_at < now() + interval '1 day';

-- 6.7 确认控制面迁移版本
SELECT version_num FROM alembic_version;
```

## 7. 清理、归档与备份

- **版本标记表**：`alembic_version`、`checkpoint_migrations`、`store_migrations` 表达 schema 版本，
  任何情况下都不要手工删除或改写。
- **checkpoint 清理**：Aegra 新版配置支持 `checkpointer.ttl`（`strategy: delete`、
  `default_ttl` 秒、`sweep_interval_minutes`、`sweep_limit`），但**当前锁定的 0.9.25 配置中未见该开关**，
  不会自动清扫。若长期运行，需按业务保留期自行归档/删除 `checkpoints`、`checkpoint_blobs`、
  `checkpoint_writes` 中对应 `thread_id` 的数据。
- **store TTL**：表里有 `expires_at` / `ttl_minutes` 字段，但 0.9.25 中同样未见后台清扫任务；
  读取时是否忽略过期项以实际 LangGraph 行为为准，容量管理仍需自行巡检。
- **runs / thread / crons**：没有内置保留期。按 `created_at` 定期归档；删除 thread 会通过 FK
  级联删除其 runs/crons，但不会删除 checkpoint 表数据。手工清理单个 thread 的完整顺序：

  ```sql
  DELETE FROM checkpoint_writes WHERE thread_id = $1;
  DELETE FROM checkpoint_blobs  WHERE thread_id = $1;
  DELETE FROM checkpoints       WHERE thread_id = $1;
  DELETE FROM thread            WHERE thread_id = $1;  -- 级联 runs / crons
  ```

  清理前确认该 thread 没有处于 `interrupted` 且仍等待人工审核的 run。
- **多副本迁移**：多个实例同时启动时可能争抢 Alembic 锁。设 `RUN_MIGRATIONS_ON_STARTUP=false`，
  发布时单独执行一次 `aegra db upgrade`（Helm pre-upgrade Job / init container / CI 均可）。
- **备份恢复**：用 `pg_dump -Fc` 对整库备份，包含上述 12 张表；恢复时版本表必须与代码版本匹配。
  可用 `aegra db current` 查看当前 revision。

## 8. 与官方 LangGraph / 自建 worker 的关系

- `checkpoints`、`checkpoint_blobs`、`checkpoint_writes`、`checkpoint_migrations` 由
  `langgraph-checkpoint-postgres` 创建，官方 LangGraph Server、`langgraph dev` 与 Aegra 用的是同一套
  持久化表结构；控制面表（`thread` / `assistant` / `runs` / `crons`）是 Aegra 自己的。
- 因此切换回官方 Agent Server 时，图状态可以复用，但 assistant / thread 元数据 API 的行为以官方实现为准。
- 本项目 FastAPI 业务链路使用独立数据库中的 `article_generation_task` 队列表，与这里的表互不干涉；
  两套部署不要共用同一个数据库。
