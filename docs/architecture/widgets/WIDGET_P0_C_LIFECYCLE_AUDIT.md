# WIDGET P0-C：Widget 完整生命周期闭环审计

- 审计日期：2026-12-03
- 基线：`main@8206db0` + 当前未提交工作树
- 审计对象：从导航页打开到 Widget 卸载的真实代码链路
- 审计性质：只读；未修改业务代码、数据库或部署配置

## 0. 结论摘要

当前生命周期是 **“Vue 组件生命周期 + 各 Widget 自行实现 Lit 生命周期”** 的拼接，不是一个统一的 Widget Runtime 生命周期。

- **官方 12 个组件的主链路：PARTIAL。** 注册、加载、渲染、数据回写、保存、云同步都成立；卸载清理、Context 释放、版本迁移不成立。
- **统一 mount/unmount：NOT_IMPLEMENTED。** 没有 `WidgetRuntime.mount()/unmount()`，只有 `LitWidgetCell` 的 `onMounted/onBeforeUnmount`。
- **Context 释放：NOT_IMPLEMENTED。** 卸载只 `generation += 1`，没有 `dispose()`。
- **跨实例数据污染：低概率但协议无防护。** Storage 按 `kind:card.id` 隔离；`widget-update` 没有 `cardId`，宿主不校验来源。
- **页面刷新状态恢复：PARTIAL。** `data/title/w/h` 可恢复；`widgetVersion` 丢失，实际加载版本由本地最新版决定。
- **多设备云同步：PARTIAL。** 通用卡片可同步；Widget 版本与第三方 kind 在归一化时丢失/丢弃。

## 1. 生命周期总图（Mermaid）

```mermaid
flowchart TD
    A[用户打开导航页] --> B[NavHomeView 读取 nav.state]
    B --> C[loadState / normalizeState]
    C --> D{卡片 kind 是 widget?}
    D -- 否 --> Z[按 link 卡片渲染，结束]
    D -- 是 --> E{widget kind 在 12 个内置 kind 中?}
    E -- 否 --> F[normalizeCard 丢弃卡片 / NavCard 无映射]
    E -- 是 --> G[NavCanvas 以 card.id 为 key 渲染]
    G --> H[NavCard 映射到 LitWidgetCell]
    H --> I[LitWidgetCell.reload]
    I --> J[createContext kind:card.id]
    J --> K[resolveWidget key, card.widgetVersion]
    K --> L{本地有可用版本?}
    L -- 否 --> M[渲染占位 + 重试]
    L -- 是 --> N[resolved.load 动态 import]
    N --> O[customElements.get tag]
    O -- 失败 --> M
    O -- 成功 --> P[ready=true，按 tag 条件分支渲染]
    P --> Q[Vue 以 .prop 注入 context + config]
    Q --> R[Lit connectedCallback / updated 初始化]
    R --> S[组件运行：定时器/请求/事件]
    S --> T[emitWidgetUpdate]
    T --> U[LitWidgetCell.onWidgetUpdate 浅合并]
    U --> V[NavCard → NavCanvas → NavHomeView]
    V --> W[nav.updateCardData 整份替换]
    W --> X[persist → localStorage]
    X --> Y[深度 watch 5s 防抖 → pushToCloud]
    Y --> AA[30s 轮询 pull / CAS 冲突]
    S --> AB[卡片删除 / 切分类 / 页面卸载]
    AB --> AC[Vue 卸载 LitWidgetCell]
    AC --> AD[generation += 1]
    AD --> AE[组件 disconnectedCallback]
    AE --> AF{组件自行清理?}
    AF -- 是 --> AG[清 timer/listener/请求 token]
    AF -- 否 --> AH[残留 timer / 请求 / 回调]
    AC --> AI[Context 未 dispose]
```

图中可清楚看到：**卸载分支没有统一的 Runtime 清理节点**，只有 `generation` 与各组件自管。

## 2. 逐环节审计表

| # | 环节 | 实际实现位置 | 数据如何传递 | 错误处理 | 生命周期清理 | 测试证据 | 状态 |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | 用户打开导航页 | `NavHomeView.vue:856-879` | 页面挂载，传入 `nav.cards.value` | 页面级错误不在本链路 | `onBeforeUnmount` 清 push/sync timer（174-178） | 无运行时集成测试 | COMPLETE |
| 2 | Vue 宿主读取卡片配置 | `storage.ts:121-185`，`loadState` | `localStorage → normalizeState → NavCard[]` | JSON 解析失败回退默认；未知 widget 丢弃 | 无 | `nav-storage.test.ts:78` 覆盖未知组件丢弃 | PARTIAL（版本丢失） |
| 3 | 识别 Widget Key / Version | `LitWidgetCell.vue:40-43, 95` | `card.widget` → `WidgetKey`；`card.widgetVersion` | 未知 key → fallback；版本未声明 → 最新 | 无 | `nav-layout.test.ts:1222-1226` 只测纯函数 | PARTIAL |
| 4 | Registry 选择本地版本 | `registry.ts:64-85` | `resolveWidget(key, requested)` → `{tag,version,load,degraded}` | 无版本 → null | 无 | 同上 | COMPLETE（函数级） |
| 5 | 动态加载 JS | `LitWidgetCell.vue:116-118`，`registry.ts:45-58` | `await resolved.load()` | try/catch → fallback + 重试 | 无取消/无缓存 Promise | 无运行时测试 | COMPLETE |
| 6 | Custom Element 注册 | 各 `also-*.ts` 顶层 `defineWidget`（如 `also-note.ts:88`） | 模块 side-effect 注册 tag | 已存在静默 false | 无旧定义卸载 | 无 | PARTIAL |
| 7 | 创建 WidgetContext | `LitWidgetCell.vue:93` | `createContext(`${key}:${card.id}`)` | 无异常分支 | 无 dispose | 无 | PARTIAL |
| 8 | 注入卡片配置 | `LitWidgetCell.vue:156-221` | Vue `.prop` 注入 `context/config` | 无 schema 校验 | 无 | 静态断言 `nav-layout.test.ts:1216-1217` | COMPLETE |
| 9 | Widget 初始化 | 各组件 `connectedCallback/updated` | 读 `config`/`context` | 组件各自处理 | 组件各自实现 | 无运行时测试 | PARTIAL（不统一） |
| 10 | Widget 渲染 | 各组件 Lit `render()` | Shadow DOM | 异常未捕获 | 无 | 无 | PARTIAL |
| 11 | 调用 Host 能力 | `widget-context.ts:544-567` | Storage/HTTP/Device/Router | 各能力不一致 | 无按实例取消 | 无 | PARTIAL |
| 12 | 触发数据更新 | `sdk.ts:60-71` | `widget-update` CustomEvent | 无来源校验 | 无 | 无 | PARTIAL |
| 13 | Host 验证更新来源 | `LitWidgetCell.vue:139-152` | `detail.data` | 只判断 `detail.data` 存在 | 无 | 无 | NOT_IMPLEMENTED |
| 14 | 合并卡片数据 | `LitWidgetCell.vue:151` | `{...data, ...detail.data}` | 无 schema 校验 | 无 | 无 | PARTIAL（浅合并） |
| 15 | 本地持久化 | `useNavigation.ts:273-278, 81-107` | 整份 `data` 替换 → `persist` | `saveError` 记录 | 写 localStorage | `nav-storage` 部分覆盖 | COMPLETE |
| 16 | 云端同步 | `NavHomeView.vue:225-229, 397-400`，`cloudSyncPlaceholder.ts:292-354` | 5s 防抖 PUT，30s 轮询 | 冲突弹窗、失败状态 | `onBeforeUnmount` 清 timer | 无云同步集成测试 | COMPLETE（通用状态） |
| 17 | Widget 卸载 | `LitWidgetCell.vue:136` | `generation += 1` | 无 | 仅防旧异步覆盖 | 无 | PARTIAL |
| 18 | 资源清理 | 各组件 `disconnectedCallback` | 各自清理 | 各自处理 | 依赖组件自觉 | 无 | PARTIAL |

## 3. 重点问题逐项回答

### 3.1 是否有统一的 mount / unmount 生命周期？

**NOT_IMPLEMENTED。**

- 没有 `WidgetRuntime` 或 `WidgetInstance` 生命周期协议。
- `LitWidgetCell` 的 `onMounted` 调 `reload()`（128），`onBeforeUnmount` 只 `generation += 1`（136）。
- 组件是否清理完全取决于每个 `also-*.ts` 是否实现 `disconnectedCallback`。
- 没有 `mount()` 返回值、`unmount()` Promise、`beforeUnmount` 钩子、错误边界。

### 3.2 Context 是否在组件卸载后正确释放？

**NOT_IMPLEMENTED。**

- `createContext()` 返回普通对象，没有 `dispose()` / `AbortController` / `pending` 清理接口（`widget-context.ts:544-567`）。
- 卸载时 `context.value` 没有被置空；旧 Context 被 Vue 引用直到组件实例回收。
- `native` 的 `pending` 是模块级全局 Map（`widget-context.ts:124-128`），不按 Context 分区，也没有卸载取消。
- Web 的 `fetch` 仍在飞时，没有 per-context abort；只有天气组件用 `loadToken` 自行忽略结果（`also-weather.ts:361-366`）。

### 3.3 定时器、事件监听、网络请求是否清理？

逐个组件：

| 组件 | 定时器/监听 | 卸载清理 | 结果 |
| --- | --- | --- | --- |
| clock | `setInterval` | `disconnectedCallback` 清（`also-clock.ts:110-122`） | 完整 |
| bigclock | `setInterval`、wheel、fullscreenchange | 清 timer/listener、退出全屏、关 dialog（`also-bigclock.ts:84-105`） | 完整 |
| weather | 30 分钟 `setInterval`、请求 token | 清 timer、`loadToken += 1`（`also-weather.ts:354-367`） | 完整 |
| offwork | `setInterval` | 清 timer（`also-offwork.ts:35-44`） | 完整 |
| numcn | `copyTimer` | **无 `disconnectedCallback`** | 残留 timer |
| hotsearch | 异步 `refresh`，无 timer | 无卸载 token/abort | 请求可能继续并写 storage |
| quote | 异步 `fetchQuote`，无 timer | 无卸载 token/abort | 请求可能继续 |
| note/todo/anniversary/folder/ai | 无定时器 | 无需 | 基本完整 |

**结论：官方组件清理不统一；`numcn` 的 `copyTimer` 是明确的残留点（`also-numcn.ts:17, 72`，无 `disconnectedCallback`）。**

### 3.4 卡片删除后是否仍有后台任务？

- Vue 会卸载 `LitWidgetCell`，组件 `disconnectedCallback` 被调用。
- 清得干净的组件：无后台任务。
- `numcn` 的 `copyTimer` 会继续到 1200ms，之后调用已卸载元素的 `requestUpdate()`；影响小，但属于泄漏。
- `hotsearch/quote` 的 fetch 可能继续到超时；完成后写 `context.storage`，即使元素已卸载。
- Context 的 native `pending` 不会因卸载取消；超时前仍占 Map。
- 若第三方组件不实现 `disconnectedCallback`，宿主没有兜底。

### 3.5 同一 Widget 多实例是否互相污染数据？

**Storage：理论隔离。**
`createContext(`${key}:${card.id}`)`（`LitWidgetCell.vue:93`）+ `storageKey` 前缀（`widget-context.ts:230-233`），两个 `weather` 卡片各自 key 不同。

**事件：协议不隔离。**
`WidgetUpdateDetail` 没有 `cardId`（`sdk.ts:34-37`），宿主不校验 `detail.widget`（`LitWidgetCell.vue:139-152`）。如果组件内部嵌套另一个 Widget，事件会冒泡到外层宿主。当前官方组件没有嵌套，所以没有已证实的污染；但第三方/嵌套场景是 P0 风险。

### 3.6 同一个 Widget 更新数据是否可能影响其他卡片？

- 正常路径：`NavCanvas` 用闭包把 `card.id` 绑定到 `@update-data`（`NavCanvas.vue:544`），只更新该卡片。
- 恶意/错误路径：伪造 `widget-update` 冒泡到别的 `LitWidgetCell`，而宿主没有来源校验，可能把数据写到“事件冒泡到的那个卡片”。
- 因此“正常路径安全，协议路径不安全”。

### 3.7 用户编辑 Grid 布局时，组件是否会被不必要地销毁/重建？

**不会被不必要重建。**

- `NavCanvas` 的 `:key="card.id"`（`NavCanvas.vue:506`）。
- 编辑态只改变 `editing` prop（`NavCanvas.vue:536`），不改变 key。
- 拖拽/重排只改变数组顺序与样式，`NavCard` 实例保留。
- 但切换分类时 `nav.cards` 指向另一个 board 的数组，旧 board 的所有卡片会卸载。这是产品预期，不是 bug，但意味着“切分类会重建组件”。

### 3.8 页面刷新后能否恢复组件状态？

**PARTIAL。**

- `loadState` 恢复 `data/title/w/h/size/widget`（`storage.ts:175-185`）。
- `widgetVersion` 不恢复（`storage.ts:175-185` 未复制 `raw.widgetVersion`）。
- 组件内部状态（未回传的 draft、滚动位置、临时 UI 状态）不恢复；只有 `data` 里的内容恢复。
- 例如 note 的未失焦文本不会保存；todo 的 `draft` 不持久化。
- 因此“业务数据可恢复，组件状态不完整”。

### 3.9 多设备云同步后能否正确选择本地可用版本？

**PARTIAL / 实际退化为最新版。**

- 云同步 `pull()` 调 `normalizeState()`（`cloudSyncPlaceholder.ts:375`）。
- `normalizeCard` 不保留 `widgetVersion`（`storage.ts:175-185`）。
- 未知 widget kind 被 `VALID_WIDGETS` 过滤（`storage.ts:107, 130-134`）。
- 结果：远端写着 v2，拉到本机后 `card.widgetVersion` 变成 `undefined`；`resolveWidget` 走“未声明 → 本地最新版”，而不是“请求 v2 → 本地 v1 降级”。
- 多设备版本声明因此没有真正生效。

### 3.10 Widget 加载失败是否会影响整个导航页面？

**不会白屏整页。**

- `LitWidgetCell` catch 后设置 `errorText`，渲染 `widget-fallback`（`LitWidgetCell.vue:121-125, 222-232`）。
- 单卡片 fallback 有“重试”按钮。
- 但没有全局错误边界；如果 Widget 在 `connectedCallback` / `render` 抛出未捕获异常，可能产生全局 `error` 事件，但不至于让 Vue 整页崩溃（取决于浏览器错误处理）。
- 加载失败不会阻断其他卡片。

## 4. 生命周期闭环评分

| 环节 | 完成度 | 说明 |
| --- | ---: | --- |
| 1 打开页面 | 100% | 入口稳定 |
| 2 读配置 | 80% | 通用字段完整，版本丢失 |
| 3 识别 key/version | 60% | key 有，version 不可靠 |
| 4 选版本 | 90% | 函数完整，输入缺失 |
| 5 动态加载 | 90% | 有错误兜底，无缓存/取消 |
| 6 注册 | 70% | 有防重复，无版本替换 |
| 7 创建 Context | 75% | 有实例隔离，无释放 |
| 8 注入配置 | 95% | `.prop` 正确 |
| 9 初始化 | 60% | 各组件自行实现 |
| 10 渲染 | 75% | 官方可用，异常无边界 |
| 11 宿主能力 | 60% | 接口全，约束弱 |
| 12 数据更新 | 75% | 路径通，身份弱 |
| 13 来源验证 | 0% | 未实现 |
| 14 数据合并 | 70% | 浅合并，无 schema |
| 15 本地保存 | 95% | 稳定 |
| 16 云同步 | 85% | 通用状态闭环，Widget 版本不闭环 |
| 17 卸载 | 55% | 依赖组件自觉 |
| 18 资源清理 | 55% | 不统一，numcn 残留 |

**整体闭环完成度约 72%，但“可开放第三方”所需的安全生命周期闭环约 20%。**

## 5. 测试证据与缺口

- 前端 250/250 通过（本轮运行），但 Widget 相关断言主要是源码字符串匹配（`frontend/tests/nav-layout.test.ts:1202-1297`），没有挂载真实 Vue + Lit 的运行时测试。
- 后端 `tests/test_widgets.py` 2/2 通过，只覆盖发布 API，不覆盖运行时安装/卸载。
- 没有测试覆盖：
  - 同一页面两个同类 Widget 的 storage 隔离与事件隔离
  - 卸载后 timer/请求/回调是否停止
  - `widgetVersion` 从新建到云同步再拉回的端到端一致性
  - 组件抛错/加载失败对整页的影响
  - 多设备版本降级

## 6. P0-C 结论

- 官方 12 个组件的“显示 + 数据保存 + 云同步”主链路成立。
- 但“生命周期”不是平台能力，而是每个组件的自律行为；宿主没有统一契约。
- **在进入第三方平台前，必须先建立统一的 `WidgetInstance` 生命周期：mount → ready → update → error → unmount → dispose，并让 Context 具备按实例取消/释放能力。**
- 当前不应把“组件能显示”当成“生命周期闭环完成”。

**P0-C 状态：COMPLETE（审计交付，等待人工验收）。**
