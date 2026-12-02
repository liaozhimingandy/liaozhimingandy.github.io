"""自媒体热点文章流水线包。

模块职责（采集/聚合/生成三阶段解耦，数据层统一走 SQLModel + core.database）：
    collector.py       采集：微博/百度热搜 -> SearXNG -> 正文/图片入库（定时/手动）
    cluster.py         聚合：SimHash + 向量把 pending topic 合并成 event（定时执行）
    llm.py             生成：兼容垫片（实现已拆分到 graph/ 包，保留旧 import 路径）
    graph/             自包含图包：settings/logger/prompts + config/state/nodes/
                       saver/builder/edges/runtime/service（可整目录复制进 Aegra）
    graph_cli.py       CLI 业务适配器：重跑事件并落库（不属于图包）
    graph_router.py    SSE 流式与快照调试接口（/graph/*，article 层）
    scheduler.py       调度：采集/聚合两个 asyncio 周期任务，间隔可配
    service.py         服务层：素材组装、任务登记、事务边界（供 API 路由调用）
    models.py          领域模型：SQLModel 表模型（建表走 create_all）+ Pydantic 视图
    dal/               数据访问层：BaseDAO 泛型基类 + 各表 DAO（只 flush 不 commit）
    image_store.py     图片落盘：候选提取、过滤校验、下载保存
    prompt_manager.py  提示词兼容垫片：实际加载器在图包 graph/prompts.py
    pipeline.py        命令行编排：--stage collect|cluster|all

分层：router.py（路由层）-> service（事务出口）-> dal（DAO）-> SQLModel。
运行约束：包内一律相对导入，须以 python -m app.article.xxx 方式运行。

⚠️ 解耦约束：本包 __init__ 与 graph/ 包 __init__ 均不得导入 router 等
Web 层模块——独立运行（standalone/run_workflow.py、worker、CLI）不装
FastAPI 也必须能 import 工作流；路由由 main.py 直接从子模块导入挂载。
"""
