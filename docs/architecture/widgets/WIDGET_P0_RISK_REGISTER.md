# WIDGET P0 风险登记册

- 审计日期：2026-12-03
- 基线：`main@8206db0` + 当前未提交工作树
- 分级定义：
  - **P0**：必须先解决；不解决则不能开放第三方组件或执行远程不可信代码
  - **P1**：正式开放平台前解决；影响官方组件可靠性、版本兼容或平台完整性
  - **P2**：后续优化；开发者体验、调试、性能、市场运营
- 状态：本轮只登记，不修复

## 0. 最重要的 5 个技术风险

1. **R-P0-01：第三方组件没有 JS 安全沙箱。** Shadow DOM 只隔离 DOM/CSS，组件与宿主共享 `window`、`localStorage`、token 和主应用内存。
2. **R-P0-02：没有 Capability Broker / 权限模型。** Context 直接暴露 Storage/HTTP/Device/Router；HTTP 可请求任意 URL，权限声明不执行。
3. **R-P0-03：运行时只认 12 个硬编码 tag，且 `normalizeCard` 丢弃未知 kind。** 即使有第三方包，也无法安装、渲染、持久化或跨设备同步。
4. **R-P0-04：`widget-update` 没有实例身份与来源校验。** 事件只有 `widget` 名，不校验 `cardId`/版本，嵌套组件可把数据写到错误卡片。
5. **R-P0-05：发布链路是“作者自行发布”，无审核/签名/客户端完整性校验。** 服务端只做形状/大小检查，开放市场会引入供应链风险。

---

## P0 风险

### R-P0-01 第三方组件无 JS 安全沙箱

| 项 | 内容 |
| --- | --- |
| 问题描述 | 运行时组件通过 Vue/Lit 直接进入主应用 JS 环境；只有 Studio 预览 iframe 有 `sandbox="allow-scripts"`。 |
| 代码证据 | `LitWidgetCell.vue:78-126` 直接 `import()`；`widget-context.ts:4-11` 明确“同一套 JS 环境”；`WidgetStudioView.vue:498-503` 只有预览 iframe。 |
| 影响范围 | 一旦开放第三方组件：登录态、用户配置、云同步令牌、主应用内存、DOM/事件、网络请求全部可被读取或篡改。 |
| 发生条件 | 第三方脚本被安装并在 `LitWidgetCell` 中执行。 |
| 风险等级 | **P0** |
| 建议解决方式 | 运行时使用独立 iframe + 独立 Origin + `sandbox`（不含 `allow-same-origin`）+ postMessage；第三方不得直接 `import()` 到主应用。 |
| 是否阻碍下一阶段 | **是**。不解决不得进入第三方安装/运行。 |

### R-P0-02 缺少 Capability Broker 与权限执行

| 项 | 内容 |
| --- | --- |
| 问题描述 | `WidgetContext` 直接实现并暴露 Storage/HTTP/Device/Router；Manifest `permissions` 只是声明，没有运行时授权、拒绝、审计。Web HTTP 直接 `fetch(url)`，无域名白名单、响应大小、频率限制。 |
| 代码证据 | `widget-context.ts:47-49, 274-283, 544-567`；`sdk.ts:54-55`；`WidgetStudioView.vue:537`（permissions 仅表单）。 |
| 影响范围 | 第三方组件可任意出站请求、读取本地 storage、调用定位/剪贴板/路由；用户无法授权/撤销；数据可外传。 |
| 发生条件 | 第三方组件运行并获得 Context。 |
| 风险等级 | **P0** |
| 建议解决方式 | 引入 Broker：每个能力有权限、用户授权记录、调用审计、URL allowlist、大小/频率/超时限制；服务端对敏感 API 二次校验。 |
| 是否阻碍下一阶段 | **是**。与 R-P0-01 同步解决。 |

### R-P0-03 运行时硬编码 tag + 未知 kind 被丢弃

| 项 | 内容 |
| --- | --- |
| 问题描述 | `registry.ts` 是 12 个内置组件的静态表；`LitWidgetCell` 只渲染 12 个固定 tag；`storage.normalizeCard` 丢弃不在 `VALID_WIDGETS` 的 kind。没有安装/注册/卸载 API。 |
| 代码证据 | `registry.ts:16-28, 45-58`；`LitWidgetCell.vue:35-43, 156-221`；`storage.ts:107, 130-134`；`MarketPanel.vue:552-564`（已发布卡片无安装按钮）。 |
| 影响范围 | 第三方组件无法进入画布；即使手工写入 card，刷新/云同步后会被删除。 |
| 发生条件 | 尝试安装第三方组件。 |
| 风险等级 | **P0** |
| 建议解决方式 | 动态 Package Registry + `WidgetInstance {packageId, version, tag}`；把 `VALID_WIDGETS` 改为“已安装包 + 内置包”集合；新增安装/卸载/更新 API。 |
| 是否阻碍下一阶段 | **是**。这是“能否安装”的前置条件。 |

### R-P0-04 更新事件缺少实例身份与来源校验

| 项 | 内容 |
| --- | --- |
| 问题描述 | `WidgetUpdateDetail` 只有 `widget` 与 `data`；宿主不校验 `detail.widget === card.widget`，也没有 `cardId`/`version`/`requestId`。事件 `composed` 冒泡可跨 Shadow DOM。 |
| 代码证据 | `sdk.ts:34-37, 60-71`；`LitWidgetCell.vue:139-152`；`LitWidgetCell.vue:156-221` 各分支监听。 |
| 影响范围 | 嵌套/恶意组件可伪造事件，把数据写到冒泡路径上的宿主卡片；多实例隔离依赖树位置而非协议。 |
| 发生条件 | 组件嵌套、第三方伪造事件、组件 bug 误 dispatch。 |
| 风险等级 | **P0**（开放第三方前） |
| 建议解决方式 | 事件携带 `instanceId/cardId/widget/version/protocolVersion/requestId`；宿主只接受与当前实例匹配的事件；必要时用 `CustomEvent` 的 `source` 或 broker 通道鉴权。 |
| 是否阻碍下一阶段 | **是**。否则多实例/第三方数据完整性不可保证。 |

### R-P0-05 发布链路无审核、签名与客户端完整性校验

| 项 | 内容 |
| --- | --- |
| 问题描述 | 作者可自行 `publish` 并设为 public；服务端只校验脚本非空、≤1.5MB、不含 `</script`，存 `sha256`；客户端下载脚本不校验 `X-Widget-SHA256`；无审核队列/签名/扫描。 |
| 代码证据 | `backend/src/app/widgets/router.py:204-225, 241-291, 322-355`；`frontend/src/services/widgets.ts:124-140`（只 `res.text()`，未校验 header）；`models.py:9-12`。 |
| 影响范围 | 恶意/被篡改脚本可进入公开目录；供应链攻击；下架/回滚无强制客户端处理。 |
| 发生条件 | 开放第三方发布/安装。 |
| 风险等级 | **P0**（开放市场前） |
| 建议解决方式 | 审核状态机、自动扫描、人工审核、发布签名、客户端包 hash 校验、版本回滚/下架广播、禁用包处理。 |
| 是否阻碍下一阶段 | **是**。发布可信度不解决，不应开放市场。 |

---

## P1 风险

### R-P1-01 `widgetVersion` 未持久化，版本闭环失效

| 项 | 内容 |
| --- | --- |
| 问题描述 | `addWidgetCard` 不写 `widgetVersion`；`normalizeCard` 不复制 `raw.widgetVersion`；云同步归一化后丢失。Registry 实际总走“未声明 → 最新版”。 |
| 代码证据 | `useNavigation.ts:247-263`；`storage.ts:175-185`；`cloudSyncPlaceholder.ts:375`；`LitWidgetCell.vue:95`。 |
| 影响范围 | 多设备版本降级、回滚、兼容性声明失效；云端要求 v2 时本地无法可靠选择 v1。 |
| 发生条件 | 页面刷新、云同步、复制卡片后的版本恢复。 |
| 风险等级 | **P1** |
| 建议解决方式 | 在 `addWidgetCard` 写入 `widgetVersion`；`normalizeCard` 保留并校验；补端到端测试。 |
| 是否阻碍下一阶段 | 是，P1 统一 Contract 必须先修。 |

### R-P1-02 无统一 mount/unmount，Context 不释放

| 项 | 内容 |
| --- | --- |
| 问题描述 | `LitWidgetCell` 卸载只 `generation += 1`；没有 `context.dispose()`、请求取消、统一 unmount 协议。各组件自行 `disconnectedCallback`。 |
| 代码证据 | `LitWidgetCell.vue:128-136`；`widget-context.ts:124-128, 544-567`。 |
| 影响范围 | 定时器/请求/原生 pending 残留；第三方组件可绕过清理；页面切换分类时资源累积。 |
| 发生条件 | 卡片删除、切分类、页面卸载、版本切换。 |
| 风险等级 | **P1** |
| 建议解决方式 | Runtime 定义 `mount/unmount/dispose`；Context 提供 `dispose()`；统一 AbortController/定时器注册表。 |
| 是否阻碍下一阶段 | 是，P2 Runtime 的前置。 |

### R-P1-03 官方组件清理不统一，`numcn` 残留 timer

| 项 | 内容 |
| --- | --- |
| 问题描述 | `also-numcn` 有 `copyTimer`（`also-numcn.ts:17, 72`）但无 `disconnectedCallback`；`hotsearch/quote` 异步请求无卸载 token/abort。 |
| 代码证据 | `also-numcn.ts` 全文无 `disconnectedCallback`；`also-hotsearch.ts:84-105`；`also-quote.ts:63-94`。 |
| 影响范围 | 卸载后仍可能 `requestUpdate`/写 storage/占用网络；资源小但不可控。 |
| 发生条件 | 复制后 1.2s 内删除卡片；请求未完成时切分类。 |
| 风险等级 | **P1** |
| 建议解决方式 | 补组件清理；Runtime 提供统一 `onDispose` 回调，组件注册 timer/abort。 |
| 是否阻碍下一阶段 | 否，但应在 P2 Runtime 前修。 |

### R-P1-04 原生存储失败静默降级为内存

| 项 | 内容 |
| --- | --- |
| 问题描述 | `nativeStorage.set/remove` 捕获异常后写/删 `memoryStore`，Promise 正常 resolve，只 `console.warn`。组件误以为持久化成功。 |
| 代码证据 | `widget-context.ts:420-436`。 |
| 影响范围 | 用户看到“已保存”，刷新后丢失；跨设备不同步。 |
| 发生条件 | 原生桥未实现/存储失败/权限不足。 |
| 风险等级 | **P1** |
| 建议解决方式 | 返回 `StorageResult {persisted:boolean, degraded:boolean}` 或抛可识别错误；UI 明示“仅本会话”。 |
| 是否阻碍下一阶段 | 否，但 App 复用前必须修。 |

### R-P1-05 JSBridge 平台超时/取消不一致

| 项 | 内容 |
| --- | --- |
| 问题描述 | `callNative` 对 Electron/Tauri 的 `alsoHost.invoke` 直接返回原生 Promise，绕过 8s 超时；pending 是模块级全局表，无按 Context 取消；无响应 Schema 校验/并发上限。 |
| 代码证据 | `widget-context.ts:153-207`，尤其 `163`。 |
| 影响范围 | 原生调用可能永久 pending；组件卸载后回调仍触发；不同平台错误行为不一致。 |
| 发生条件 | Electron/Tauri 桥异常、组件卸载、原生无响应。 |
| 风险等级 | **P1** |
| 建议解决方式 | 所有平台统一 timeout；Context 持有一个 pending 分区并在 dispose 时 reject/清理；响应 schema 校验。 |
| 是否阻碍下一阶段 | 否，但多端复用前必须修。 |

### R-P1-06 全屏/剪贴板/定位的平台语义不一致

| 项 | 内容 |
| --- | --- |
| 问题描述 | Web fullscreen 是 `documentElement`（整页），Native `isActive()` 固定 false，bigclock 直接用元素全屏；Web clipboard 失败静默，Native reject；Web 定位未授权时直接跳过 GPS 并最终北京兜底，没有拒绝状态。 |
| 代码证据 | `widget-context.ts:314-391, 484-523, 456-480`；`also-bigclock.ts:90, 100, 185-187, 214`。 |
| 影响范围 | 同一组件跨端行为不同；用户无法知道定位/复制失败；全屏退出状态不同步。 |
| 发生条件 | 跨平台运行、权限拒绝、非安全上下文。 |
| 风险等级 | **P1** |
| 建议解决方式 | 明确能力语义（页面级/元素级/窗口级）；统一错误码；定位返回 `PermissionDenied`；剪贴板统一 reject。 |
| 是否阻碍下一阶段 | 否，但多端前必须统一。 |

### R-P1-07 无数据 Schema 与版本迁移

| 项 | 内容 |
| --- | --- |
| 问题描述 | `WidgetCardConfig.data` 是泛型断言；`widgetData()` 无默认/校验；只有 note/hotsearch 专用迁移；Manifest 无 `configSchema`。 |
| 代码证据 | `sdk.ts:84-88`；`storage.ts:151-173`；`sdk.ts:43-58`。 |
| 影响范围 | 新版本读取旧数据可能崩溃/丢字段；第三方无法生成配置表单；云同步不可验证。 |
| 发生条件 | 组件升级、跨版本云同步、第三方配置。 |
| 风险等级 | **P1** |
| 建议解决方式 | Manifest 增 `configSchema/dataSchema`；Runtime 做校验与 `migrate()`；保留旧版本字段兼容策略。 |
| 是否阻碍下一阶段 | 是，P1 Contract 的前置。 |

### R-P1-08 多版本 tag 唯一性未强制

| 项 | 内容 |
| --- | --- |
| 问题描述 | 文档要求不同版本不同 tag；代码不校验；后端只校验 tag 格式；`defineWidget` 对重复 tag 静默 false。 |
| 代码证据 | `registry.ts:13-14`；`sdk.ts:77-80`；`backend/router.py:81-85`。 |
| 影响范围 | 新版本可能实际不生效，页面仍跑旧类；版本升级不可预测。 |
| 发生条件 | 同包多版本复用同一 tag。 |
| 风险等级 | **P1** |
| 建议解决方式 | 发布时校验同包 tag 唯一；Registry 注册时检测冲突并报错；版本映射显式化。 |
| 是否阻碍下一阶段 | 否，但 P2 Runtime 前必须修。 |

### R-P1-09 SDK 与 Runtime 未分离

| 项 | 内容 |
| --- | --- |
| 问题描述 | `sdk.ts` 重导出 `createContext`，把宿主 Runtime 实现带入 SDK；没有独立包边界。 |
| 代码证据 | `sdk.ts:13-14`；`widget-context.ts:544-567`。 |
| 影响范围 | 第三方依赖体积大、API 边界模糊、难以做 SDK 版本兼容。 |
| 发生条件 | 独立发布 SDK 或第三方接入。 |
| 风险等级 | **P1** |
| 建议解决方式 | 拆分 `@alsoapp/widget-sdk`（类型 + emit + manifest）与 Runtime/Adapters。 |
| 是否阻碍下一阶段 | 是，P5 Developer SDK 的前置。 |

### R-P1-10 三处静态 kind/tag 映射

| 项 | 内容 |
| --- | --- |
| 问题描述 | `NavCard`、`MarketPanel`、`LitWidgetCell` 各自维护 12 项映射；新增组件需多处同步。 |
| 代码证据 | `NavCard.vue:36-52`；`MarketPanel.vue:303-317`；`LitWidgetCell.vue:35-43, 156-221`。 |
| 影响范围 | 漏改导致预览/画布不一致；第三方无法扩展。 |
| 发生条件 | 新增/替换组件。 |
| 风险等级 | **P1**（技术债务） |
| 建议解决方式 | 由单一 Registry 提供 `component/tag` 元数据；宿主用动态组件/元素渲染。 |
| 是否阻碍下一阶段 | 是，P3/P4 动态注册的前置。 |

### R-P1-11 Studio 预览不注入 Context

| 项 | 内容 |
| --- | --- |
| 问题描述 | 预览 iframe 只执行脚本，不提供 `context`；脚手架说“宿主会注入”，实际没有。 |
| 代码证据 | `WidgetStudioView.vue:100-102, 498-503`。 |
| 影响范围 | 依赖 Storage/HTTP/Location/Router 的组件无法在 Studio 真实调试。 |
| 发生条件 | 开发 Context 组件。 |
| 风险等级 | **P1**（开发者体验/正确性） |
| 建议解决方式 | 预览沙箱内提供 mock Context + 日志/权限模拟；与真实 Broker 协议一致。 |
| 是否阻碍下一阶段 | 否，但 P5 前必须补。 |

### R-P1-12 无运行时集成测试

| 项 | 内容 |
| --- | --- |
| 问题描述 | 前端测试以源码字符串断言为主；没有真实挂载 Vue + Lit 的集成测试；后端只测发布 API。 |
| 代码证据 | `frontend/tests/nav-layout.test.ts:1202-1297`；`backend/tests/test_widgets.py:13-89`。 |
| 影响范围 | 生命周期、多实例、卸载清理、版本降级、云同步均无自动证据。 |
| 发生条件 | 任何改动。 |
| 风险等级 | **P1** |
| 建议解决方式 | 增加 jsdom/浏览器集成测试；mock Context；覆盖 mount/unmount/update/version。 |
| 是否阻碍下一阶段 | 是，P1/P2 验收需要测试基线。 |

---

## P2 风险

### R-P2-01 缺少开发者调试工具

- 描述：无组件日志面板、Context 调用追踪、错误堆栈聚合、性能火焰图。
- 代码证据：Studio 只有 `logs` 文本（`WidgetStudioView.vue:187-193`）。
- 影响：第三方开发效率低。
- 建议：Studio 增加 mock Context、调用日志、权限模拟、错误定位。
- 是否阻碍下一阶段：否。

### R-P2-02 缺少组件性能/资源配额

- 描述：无 CPU/内存/请求频率/渲染时间限制。
- 代码证据：Context 无配额；`LitWidgetCell` 无超时。
- 影响：恶意/低质量组件可拖慢页面。
- 建议：Runtime 加超时、请求并发、消息频率、渲染预算。
- 是否阻碍下一阶段：否（P4 沙箱时一起做）。

### R-P2-03 市场运营能力缺失

- 描述：无评分、下载量、举报、推荐、分类筛选（已有文字搜索）。
- 代码证据：`MarketPanel.vue:546-565` 只有目录卡片。
- 影响：市场不可运营。
- 建议：评分/举报/上架审核/推荐位。
- 是否阻碍下一阶段：否。

### R-P2-04 官方组件包不自包含

- 描述：folder/offwork/numcn 依赖宿主源码模块；第三方无法复用。
- 代码证据：`also-folder.ts:6`；`also-offwork.ts:6-7`；`also-numcn.ts:6`。
- 影响：SDK 示例不完整；组件不能独立分发。
- 建议：把通用工具下沉到 SDK 或组件内部。
- 是否阻碍下一阶段：否，但 P5 前应清理。

### R-P2-05 大 bundle / 无性能观测

- 描述：构建有 >500KB chunk 警告；无 Widget 级性能指标。
- 代码证据：本轮 `npm run build` 输出 `index-*.js 1,330.21 kB`。
- 影响：首屏与组件加载体验。
- 建议：代码分割、懒加载、性能采样。
- 是否阻碍下一阶段：否。

---

## 风险统计

| 等级 | 数量 | 其中阻碍下一阶段 |
| --- | ---: | ---: |
| P0 | 5 | 5 |
| P1 | 12 | 6 |
| P2 | 5 | 0 |

## 风险登记结论

- **当前可以继续维护官方内置组件，但不能开放第三方组件。**
- P0 的 5 项是“开放第三方”的硬门槛；其中 R-P0-01/02/03/04 是运行时安全与可用性，R-P0-05 是发布供应链。
- P1 中 R-P1-01/02/07/09/10/12 是进入 P1/P2 的前置；其余可在对应阶段修。
- 本轮未修复任何风险；以上仅为登记与建议。

**P0-E 状态：COMPLETE（审计交付，等待人工验收）。**
