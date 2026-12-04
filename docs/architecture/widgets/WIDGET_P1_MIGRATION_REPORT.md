# WIDGET P1：迁移报告

- 阶段：P1 统一 Widget Contract
- 日期：2026-12-03
- 范围：`frontend/` 与 `docs/architecture/widgets/`
- 状态：**P1 = COMPLETE（等待人工验收）**
- 未改：数据库 Schema、正式用户数据、后端服务、部署配置、生产环境

## 1. 代码改动总览

### 新增

| 文件 | 作用 |
| --- | --- |
| `frontend/src/widgets/widget-contract.ts` | 统一身份、Manifest、SemVer、Config、Data、Events、Lifecycle、Context 类型与 patch 校验 |
| `frontend/src/widgets/official-widgets.ts` | 12 个官方组件唯一 Manifest 元数据源 |
| `frontend/tests/widget-contract.test.ts` | Contract / Registry / Patch 单元测试 7 项 |
| `frontend/tests/widget-runtime.integration.test.ts` | Vue + Lit 真实运行时集成测试 5 项 |
| `docs/architecture/widgets/WIDGET_P1_CONTRACT_ARCHITECTURE.md` | P1 架构文档 |
| `docs/architecture/widgets/WIDGET_P1_API_REFERENCE.md` | P1 API 文档 |
| `docs/architecture/widgets/WIDGET_P1_MIGRATION_REPORT.md` | 本文件 |
| `docs/architecture/widgets/WIDGET_P1_TEST_REPORT.md` | 测试报告 |

### 修改

| 文件 | 主要改动 |
| --- | --- |
| `frontend/src/widgets/sdk.ts` | 移除 `createContext` 导出；重导出公开 Contract；`emitWidgetUpdate` 新身份签名；`defineWidget` 支持 Manifest 登记与冲突检查；`widgetData` 走 Contract |
| `frontend/src/widgets/widget-context.ts` | Context 类型迁移到 Contract；`createContext` 支持 `{widgetId,instanceId,cardId,permissions}`；Storage 命名空间 `widgetId:cardId`；HTTP 支持 `AbortSignal` |
| `frontend/src/widgets/registry.ts` | 以 official Manifest 为源；SemVer 精确/降级/错误码；加载缓存；Registry 校验 |
| `frontend/src/navigation/components/LitWidgetCell.vue` | 动态 `<component :is="tag">`；生成 `instanceId`；注入 Context/Config/Data；事件来源校验；ResizeObserver；Host 生命周期钩子 |
| `frontend/src/navigation/types.ts` | `NavCard` 增加 `widgetId/config`；`widgetVersion` 改 `WidgetVersionRef`；`ALL_WIDGET_KINDS` 补 folder/anniversary |
| `frontend/src/navigation/storage.ts` | 归一化保留/补齐 `widgetId/widgetVersion/config`；修复 folder/anniversary 被丢弃 |
| `frontend/src/navigation/defaults.ts` | 新卡片写官方 `widgetId/widgetVersion` |
| `frontend/src/navigation/useNavigation.ts` | `addWidgetCard()` 写官方身份/版本；folder/anniversary 取官方尺寸 |
| `frontend/src/widgets/also-*.ts`（12 个） | 统一 `defineWidget` + Manifest 登记；数据更新传 `this.config`；必要组件使用 `widgetData`/`createWidgetItemId` |
| `frontend/tests/nav-layout.test.ts` | 跟进 `:config.prop="widgetConfig"` 与 SemVer 断言 |
| `frontend/tests/nav-storage.test.ts` | 新增旧卡片 widgetId/版本归一化兼容测试 |
| `frontend/package.json` / `frontend/package-lock.json` | 新增 `happy-dom@21.0.4` devDependency |

### 删除

无源文件删除。测试运行时会生成临时 `.LitWidgetCell.p1-generated.ts`，测试结束自动删除，不进入工作树。

## 2. 12 个官方组件迁移状态

| # | 组件 | widgetId | 状态 | 说明 |
| --- | --- | --- | --- | --- |
| 1 | `also-clock` | `also.clock` | 已迁移 | `defineWidget` + Manifest；无 data 回写 |
| 2 | `also-weather` | `also.weather` | 已迁移 | 更新只回传 `cached`，不覆盖 `data.city`；权限 http/location/storage |
| 3 | `also-hotsearch` | `also.hotsearch` | 已迁移 | 更新传 `this.config`；storage/http |
| 4 | `also-note` | `also.note` | 已迁移 | 更新传 `this.config`；条目 ID 用 `createWidgetItemId` |
| 5 | `also-anniversary` | `also.anniversary` | 已迁移 | `widgetData` 默认值兜底；无 Context 能力 |
| 6 | `also-folder` | `also.folder` | 已迁移 | `widgetData`；router |
| 7 | `also-todo` | `also.todo` | 已迁移 | 更新传 `this.config`；条目 ID 用 `createWidgetItemId` |
| 8 | `also-ai` | `also.ai` | 已迁移 | router |
| 9 | `also-quote` | `also.quote` | 已迁移 | 更新传 `this.config`；http |
| 10 | `also-offwork` | `also.offwork` | 已迁移 | `widgetData`；无 Context 能力 |
| 11 | `also-bigclock` | `also.bigclock` | 已迁移 | fullscreen；浏览器全屏逻辑保留 |
| 12 | `also-numcn` | `also.numcn` | 已迁移 | clipboard；`disconnectedCallback` 清理 copyTimer |

统一约定：

- 均使用 `defineWidget(tag, ctor, officialWidgetManifest(key))`。
- 均从 Host 注入的 `WidgetCardConfig` 读取数据。
- 需要回写的组件使用 `emitWidgetUpdate(this, this.config, ...)`。
- 不需要的生命周期钩子不强行添加；Host 调用时自动跳过。
- 现有 UI、业务逻辑、视觉样式未删除或替换。

## 3. 旧 API 兼容

| 旧用法 | P1 处理 |
| --- | --- |
| `emitWidgetUpdate(this, 'note', data)` | 保留字符串第二参数重载；如果没有 Host 身份，返回 `false` 不发事件 |
| `widgetId()` 作为条目 ID | 保留 deprecated 别名，指向 `createWidgetItemId()`；官方 note/todo 已迁移 |
| `WidgetCardConfig` 旧字段 | 保持 `cardId/widgetId/title/w/h/size/data`；新增 `instanceId/version/layout/config/editing/compact` |
| `resolveWidget(key, version)` 返回 `null` | 保留；新增 `resolveWidgetResult()` 提供错误码 |
| Registry `version: 1` 数字 | 通过 `legacyVersion=1` 映射到 `1.0.0`；旧卡片数字不直接破坏 |
| `createContext(widgetId)` 字符串调用 | 仍兼容；Host 内部已改为身份对象 |

## 4. 数据兼容

- 未改数据库 Schema。`NavCard` 仍在 `nav_home/state` JSON 内。
- `normalizeState()` 对旧卡片：
  - 按 `kind` 补稳定 `widgetId`（官方 `also.*`）；
  - 缺失/非法 `widgetVersion` 补 `1.0.0`；
  - 旧数字版本保留，Registry 按 legacy 映射；
  - 保留 `config`，不丢用户配置。
- `folder/anniversary` 原先不在市场描述列表，storage 白名单会丢弃；P1 补入 `ALL_WIDGET_KINDS`，属于修复而非数据删除。
- 旧云同步数据可读；首次归一化可能使缺失版本的旧卡片内容指纹变化，按现有同步冲突流程处理，不做静默覆盖。
- 不要求用户重装组件或重新配置卡片。

## 5. Registry 变更

- 12 个 Manifest 统一从 `official-widgets.ts` 生成，Registry 不再维护第二份版本表。
- 版本选择支持 SemVer 精确、旧数字降级、未声明取最新、非法/不存在明确错误。
- 加载缓存按 `widgetId@version`，失败清缓存。
- `validateWidgetRegistry()` 检查 id/tag/SemVer/tag 冲突/Host 兼容。
- 仍只支持静态 `import()` 的官方组件；不实现第三方动态注册/市场。

## 6. Host 变更

- `LitWidgetCell.vue` 删除 12 个硬编码 `<also-*>` 模板，改为 Registry 返回 tag 的动态元素。
- 每次 `reload()` 生成 `wi-*`，Context/Config 都绑定该实例。
- 事件处理：
  1. 校验 `widget-update` 协议/字段；
  2. 校验 `widgetId/instanceId/cardId/version`；
  3. 用 `applyWidgetDataPatch()` 生成新对象；
  4. 通过 Vue 事件交给 `NavCard` 持久化。
- 生命周期：
  - ready 后 CREATE → MOUNT → ACTIVATE；
  - data/config/layout/editing 变化 UPDATE；
  - reload/卸载 DEACTIVATE → UNMOUNT → DESTROY。
- 尺寸：`ResizeObserver` 测实际宽高写入 `layout.dimensions`；无 API 时降级。

## 7. 未完成事项

- P2 Runtime 状态机、实例管理器、资源管理器、错误恢复未实现。
- P3 权限授权、HTTP 白名单、配额、Capability Broker 未实现。
- P4 iframe 沙箱、第三方安装/远程执行/市场未实现。
- P5 独立开发者 SDK/Studio 未实现。
- P6 审核、签名、发布、回滚未实现。
- P7 多端 Native Bridge 未重写。
- `widget-ready/widget-error/widget-state-change/widget-config-change/widget-resize` 只有类型与名称，未全部接线；文档不得宣称已生效。
- 云同步只验证结构/归一化兼容，没有真实跨设备网络同步测试。

## 8. 风险与回滚

| 风险 | 说明 | 回滚 |
| --- | --- | --- |
| 版本字段归一化改变内容指纹 | 旧卡片首次补 `1.0.0` 可能触发一次同步差异 | 保留原始 `nav_home/state` 备份；按现有冲突合并处理 |
| 事件身份校验更严格 | 旧组件若仍用字符串入口且无身份，不再发事件 | 组件迁移到 `emitWidgetUpdate(this, this.config, ...)`；兼容入口仍保留但拒绝无身份事件 |
| Custom Element 已注册不能注销 | 同 tag 不能热替换新构造器 | P1 只发布 v1；后续多版本用不同 tag，P2 Runtime 处理切换 |
| 动态 `<component :is>` | Vue 对未知标签按原生元素渲染，需测试覆盖 | 已有真实 Vue + Lit 集成测试；失败显示错误占位 |

P1 没有数据库迁移脚本，因为不需要 Schema 变更；代码层归一化可重复执行且幂等。
