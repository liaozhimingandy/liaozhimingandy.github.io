# WIDGET P1：统一 Widget Contract 架构

- 阶段：P1 统一 Widget Contract
- 日期：2026-12-03
- 代码基线：`D:\Projects\liaozhimingandy.github.io` 当前工作树（P0 审计 `main@8206db0` 之后）
- 状态：**P1 = COMPLETE（代码、测试、构建通过，等待人工验收）**
- 边界：本阶段只统一契约并接入现有 12 个官方 Lit 组件；**P2 Runtime、P3 Capability Broker、P4 Sandbox、P5 Studio、P6 审核发布、P7 多端均未实施**。

## 0. 结论

P1 把原来偏“约定”的组件接口收敛成一套可编译、可校验、可测试的契约：

- 身份：`widgetId / version / instanceId / cardId / publisherId` 分离，Host 每次挂载生成独立 `instanceId`。
- Manifest：12 个官方组件使用同一份 `WidgetManifest` 元数据源，SemVer 与 SDK 契约版本分离。
- 数据：`WidgetUpdateDetail` 带完整实例身份，Host 拒绝来源不匹配事件；统一 `merge / replace / remove` patch 语义。
- 生命周期：定义 7 个 `onWidget*` 钩子，由 Host 按当前适配顺序调用；完整状态机留给 P2。
- SDK / Runtime：`sdk.ts` 不再导出 `createContext`，SDK 只保留公开类型和轻量 helper；Context 实现留在内部模块。
- 测试：新增真实 Vue `createApp` + 真实 Lit Custom Element 的集成测试，并覆盖 12 个官方组件加载。

## 1. 分层与职责

```text
┌──────────────────────────────────────────────────────────┐
│ Widget Contract（widget-contract.ts）                    │
│ 身份 / Manifest / SemVer / Config / Data / Events /      │
│ Lifecycle / Context 类型 / Size / Patch helper           │
└───────────────┬──────────────────┬───────────────────────┘
                │                  │
      ┌─────────▼────────┐  ┌──────▼──────────────────────┐
      │ Widget SDK       │  │ Widget Registry             │
      │ 公开类型/helper   │  │ 官方 Manifest/版本/tag/加载  │
      │ 不导出 Runtime   │  │ 不做实例/持久化/权限执行     │
      └─────────┬────────┘  └──────┬──────────────────────┘
                │                  │
      ┌─────────▼──────────────────▼───────────────────────┐
      │ Widget Host（Vue）                                  │
      │ LitWidgetCell：实例身份、Context、Config/Data 注入、 │
      │ 来源校验、生命周期调用、尺寸观察                    │
      └─────────┬───────────────────────────────────────────┘
                │
      ┌─────────▼───────────────────────────────────────────┐
      │ Widget Runtime（P2，本阶段只留接口边界）             │
      └─────────────────────────────────────────────────────┘
```

职责边界：

| 层 | 负责 | 不负责 |
| --- | --- | --- |
| Contract | 类型、Manifest 校验、SemVer、Config/Data/Patch/Event/Lifecycle 定义 | 组件加载、实例调度、权限执行 |
| SDK | 公开稳定类型、`defineWidget`、`emitWidgetUpdate`、`widgetData`、内部条目 ID | `createContext`、Vue/Lit 内部对象、Runtime 实现 |
| Registry | 官方组件 Manifest、版本解析、tag、动态加载、加载缓存 | 实例生命周期、布局、持久化、市场审核、权限 |
| Host | 创建实例、注入 Context/Config/Data、保存/云同步、事件来源校验、生命周期调用 | 第三方沙箱、权限 Broker、远程组件执行 |
| Runtime（P2） | 统一 mount/update/unmount/错误/资源清理/版本切换 | 本阶段未实现 |

## 2. 身份体系

| 身份 | 含义 | 谁生成 | 生命周期 | 约束 |
| --- | --- | --- | --- | --- |
| `widgetId` | 组件定义稳定身份，如 `also.note` | Manifest / Registry | 跨版本不变 | 不得使用 tag、cardId、instanceId 代替 |
| `version` | 组件发布版本，SemVer | Manifest | 版本升级时变化 | 不得把旧数字版本直接当 SemVer |
| `publisherId` | 发布者命名空间，官方为 `also` | Manifest | 跨版本不变 | 未来第三方按发布者隔离 widgetId |
| `cardId` | 持久化导航卡片身份，即 `NavCard.id` | Host / 用户数据 | 跨挂载、跨设备持久化 | 一张卡片一个 cardId |
| `instanceId` | 一次运行中的 Widget 实例身份，`wi-*` | Host `createWidgetInstanceId()` | 每次 `reload()` 重新生成，卸载失效 | 组件不得自行生成或持久化 |

规则：

1. 同一组件在同一页面出现两次，必须有两个不同 `instanceId`，但 `widgetId` 相同、`cardId` 不同。
2. 卡片重新挂载后保留 `cardId`，生成新 `instanceId`；旧实例发出的更新事件因 `instanceId` 不匹配被 Host 拒绝。
3. `widgetId` 与 `cardId` 的组合用于 Context Storage 命名空间：`widgetId:cardId`。组件重挂载可读到同一卡片缓存，但实例身份不持久化。
4. `publisherId` 在本阶段只支持 `also`，但 Manifest 已预留，避免未来不同发布者 `widgetId` 冲突。

## 3. Manifest

`WidgetManifest` 以 `widget-contract.ts` 为准：

```ts
interface WidgetManifest {
  id: string                 // also.note
  name: string
  description?: string
  version: string            // 组件 SemVer，如 1.0.0
  sdkVersion: string         // 依赖的 SDK 契约 SemVer，如 1.0.0
  publisherId: string        // 官方固定 also
  entry: string              // 组件入口元数据
  tag: string                // Custom Element tag，如 also-note
  defaultSize?: 'small' | 'medium' | 'large'
  permissions?: WidgetPermission[]
  configSchema?: unknown     // P1 只预留，不做 JSON Schema 引擎
  dataSchema?: unknown       // P1 只预留，不做 JSON Schema 引擎
  compatibility?: {
    minHostVersion?: string
    platforms?: WidgetPlatform[]
  }
}
```

12 个官方组件的唯一元数据源是 `frontend/src/widgets/official-widgets.ts`。Registry、组件注册和测试都读取它，避免三处各写一份版本/tag。

当前 Manifest 的使用边界：

- `entry` 是发布元数据；当前 Registry 仍使用静态 `import()`，不执行远程 entry。
- `configSchema` / `dataSchema` 只保留扩展点，P1 不引入校验引擎。
- `permissions` 只做声明；Context 的实际能力暴露与权限执行仍是 P3 范围。
- `compatibility.platforms` 当前 12 个官方组件均声明 `web/electron/tauri/harmony/ios/android`；Host 解析时可传平台过滤。

## 4. 版本规则

- 组件 `version` 和 SDK `sdkVersion` 是两套版本：前者是组件发布版本，后者是契约依赖版本。
- SemVer 含义：MAJOR 破坏数据/API；MINOR 新增兼容能力；PATCH 修复且不改变数据结构。
- Host 兼容判断：
  1. `manifest.sdkVersion <= WIDGET_SDK_VERSION`（默认 `1.0.0`）；
  2. `compatibility.minHostVersion` 不高于当前 Host SDK；
  3. 指定平台时，`compatibility.platforms` 必须包含该平台。
- 旧数字版本 `NavCard.widgetVersion: 1` 通过 `legacyVersion` 映射到 `1.0.0`，不作为 SemVer major 直接比较。
- 版本选择：精确命中优先；否则在兼容版本中取 `<= 请求版本` 的最高版本并标记 `degraded`；无可用返回 `NO_VERSION`；非法字符串返回 `INVALID_VERSION`。
- 不支持版本不会静默：Host 显示 `组件暂不可用` + 错误原因 + 重试，不白屏。
- 版本降级保护：P1 只保证旧 data 继续可读、`widgetData` 默认值兜底；正式数据迁移钩子留给 P2/P3。

## 5. Config 三层

配置分三层，当前代码用 `WidgetConfigSnapshot` 表达：

| 层级 | 来源 | 当前状态 |
| --- | --- | --- |
| 默认配置 | Manifest / 组件默认值 | `resolveWidgetConfig(defaults, ...)` |
| 用户安装级配置 | 未来安装记录 | P1 预留为空对象，不写数据库 |
| 卡片实例级配置 | `NavCard.config` | 当前 Host 唯一实际来源 |

优先级：默认 → 安装级 → 卡片实例级，实例级最高。`resolveWidgetConfig()` 做浅合并并返回只读快照，组件拿不到 Host 原始对象。

当前 Host 注入的 `WidgetCardConfig` 是只读快照；组件不能直接改 Host 状态，只能通过 `emitWidgetUpdate` 提交数据。配置变化通过 `onWidgetUpdate({ reason: 'config' })` 通知，不销毁重建组件。

## 6. Data 与 Patch

`WidgetCardConfig<TData>` 的 `data` 是 `Readonly<Partial<TData>>`。`widgetData(config, defaults)` 不再把 `{}` 断言成任意 `TData`：

- 有 defaults 时先合并默认值；
- data 不是普通对象时回退默认值；
- 缺字段由组件用 `??` / 默认值处理，不让整页崩溃。

统一更新事件：

```ts
interface WidgetUpdateDetail<TData> {
  protocolVersion: 1
  widgetId: string
  instanceId: string
  cardId: string
  version: string
  operation: 'merge' | 'replace'
  data?: Partial<TData>
  remove?: string[]
}
```

Patch 语义（唯一规则，所有组件一致）：

| 操作 | 行为 |
| --- | --- |
| `merge` | 顶层浅合并；嵌套对象整体替换，不做隐式深合并；数组整体替换 |
| `replace` | 整份 `data` 替换 |
| `remove` | 删除顶层字段，替代 `undefined` / JSON Patch |
| `null` | 作为普通值保留；删除必须显式使用 `remove` |

Host 收到事件后先 `isWidgetUpdateDetail()` 校验协议和字段，再 `isWidgetUpdateForInstance()` 校验 `widgetId / instanceId / cardId / version`；不匹配直接拒绝。合法事件用 `applyWidgetDataPatch()` 生成新对象，再通过 Vue `emit('update-data')` 交给上层保存，避免引用污染 Host 状态。

防止组件 A 修改组件 B：每个 Host 单元只监听自己渲染的 Custom Element，且期望身份来自当前 `context`；伪造 `instanceId`、过期实例、卸载后事件都会被拒绝。快速连续更新按事件顺序逐次合并；嵌套对象更新按“整体替换”处理。

## 7. Events

事件名常量在 `WIDGET_EVENTS`：

| 事件 | 发送方 | 接收方 | Payload | P1 状态 |
| --- | --- | --- | --- | --- |
| `widget-update` | Widget | Host | `WidgetUpdateDetail` | 已接线 |
| `widget-ready` | Widget | Host | `WidgetReadyDetail` | 类型/名称已定义，P2 接线 |
| `widget-error` | Widget | Host | `WidgetErrorDetail` | 类型/名称已定义，P2 接线 |
| `widget-state-change` | Widget | Host | `WidgetStateChangeDetail` | 类型/名称已定义，P2 接线 |
| `widget-config-change` | Host | Widget | `WidgetConfigChangeDetail` | 类型已定义，P2 接线 |
| `widget-resize` | Host | Widget | `WidgetResizeDetail` | 类型已定义；当前通过 `onWidgetUpdate` 提供 layout |

P1 继续使用 `CustomEvent`，不引入全局事件总线。`widget-update` 冒泡且 `composed: true`，事件作用域是该 Custom Element 实例；Host 的来源校验是安全边界。

## 8. Lifecycle

```ts
interface WidgetLifecycle {
  onWidgetCreate?(): void | Promise<void>
  onWidgetMount?(): void | Promise<void>
  onWidgetActivate?(): void | Promise<void>
  onWidgetUpdate?(changes: WidgetChanges): void | Promise<void>
  onWidgetDeactivate?(): void | Promise<void>
  onWidgetUnmount?(): void | Promise<void>
  onWidgetDestroy?(): void | Promise<void>
}
```

阶段语义：

| 阶段 | 语义 | 当前触发 |
| --- | --- | --- |
| CREATE | 准备实例身份和初始化上下文 | `afterReady()` 首次调用 |
| MOUNT | 组件挂载和 UI 初始化 | `afterReady()` 紧接着 CREATE |
| ACTIVATE | 进入活动状态 | `afterReady()` 最后调用 |
| UPDATE | config/data/layout/editing 变化 | Host watch 触发，不重建 |
| DEACTIVATE | 暂停活动但可恢复 | `reload()` / 卸载前 |
| UNMOUNT | 从界面移除 | 同上 |
| DESTROY | 彻底释放 | 同上，最后调用 |

说明：

- P1 只定义接口和 Host 调用契约，不建立完整状态机、资源管理器或错误恢复系统。
- 钩子允许异步；Host 捕获 Promise rejection 并记录错误，不阻塞页面。
- 允许组件只实现需要的钩子；12 个官方组件目前大多未实现钩子，Host 会跳过。
- 组件内部仍可使用 Lit `connectedCallback / disconnectedCallback`；P1 不覆盖 Lit 生命周期，只在其外层提供统一调用点。
- 组件重新挂载会生成新 `instanceId`，Host 通过 `mountedLifecycleInstance` 避免重复 CREATE/MOUNT。
- Vue 生命周期不暴露给 Widget；未来 Vue/React 适配器只需实现同样的 Host 调用契约。

## 9. Context

`WidgetContext` 与实例关联，不暴露 Vue / Host 内部对象，当前包含：

- `widgetId / instanceId / cardId / platform / permissions`
- `storage`：按 `widgetId:cardId` 命名空间隔离；重挂载可读同卡片缓存
- `http`：`get()`，支持 `AbortSignal` 和超时组合
- `device`：定位、剪贴板、全屏
- `router`：打开链接

错误统一为 `WidgetContextError`，错误码 `UNAVAILABLE / PERMISSION_DENIED / ABORTED / INVALID_ARGUMENT / NATIVE_ERROR`。

P1 边界：

- 已统一能力声明类型 `WidgetPermission`，并与 Context 实际能力一一对应：`storage/http/location/clipboard/fullscreen/router`。
- **未实现 P3 Capability Broker、权限授权执行、HTTP 域名白名单、配额、网络代理。**
- 当前 Context 仍直接暴露能力，不能宣称具备安全隔离；第三方组件不得直接使用未经授权的内部 Context。

## 10. Size 与布局

- `WidgetSize`：`tier + columns + rows`，由 Host 根据 `card.size/w/h` 计算。
- `WidgetDimensions`：Host 通过 `ResizeObserver` 测量实际像素，写入 `layout.dimensions`；无 `ResizeObserver` 时降级为 0。
- `WidgetLayoutContext`：`tier/columns/rows/dimensions/editing/compact`，只读。
- 组件根节点使用 `width:100%; height:100%` 适应 Host；组件不能自行决定 Grid 占格。
- `editing` 表示卡片处于编辑态；`compact` 表示小尺寸/单格紧凑展示。
- 尺寸变化通过 `onWidgetUpdate({ reason: 'layout' })` 通知；P1 不单独强制 `widget-resize` 事件。

## 11. Registry

- 只覆盖 12 个官方组件，不做第三方动态注册/市场。
- `WIDGET_REGISTRY` 以 `widgetId` 为 key，每个版本包含 `manifest/legacyVersion/tag/load`。
- `loadWidget()` 按 `widgetId@version` Promise 缓存；失败清缓存，允许重试。
- `validateWidgetRegistry()` 在测试/启动检查 id、SemVer、tag 一致、tag 冲突、Host 兼容性。
- Custom Elements 限制：同一 tag 不能重复 define、已注册元素不能注销；P1 只发布 v1，多版本并存必须使用不同 tag，规则由校验函数约束。
- 不支持版本返回 `UNKNOWN_WIDGET / INVALID_VERSION / NO_VERSION / INCOMPATIBLE`，Host 显示错误占位。

## 12. 兼容性

- **数据库 Schema 未改**，`NavCard` 仍在 `nav_home/state` JSON 内。
- 旧卡片：`normalizeState()` 按 `kind` 补 `widgetId`；缺失 `widgetVersion` 补官方 `1.0.0`；旧数字版本保留并由 Registry 映射。
- 云同步：数据结构未改；首次归一化可能使缺失版本的旧卡片内容指纹变化，需要按正常同步冲突流程处理。
- 旧组件数据：`data` 仍是对象；`widgetData()` 只做浅合并和默认值兜底，不删除字段。
- 旧 API：`emitWidgetUpdate(host, 'old-widget', data)` 仍保留兼容入口，但没有身份时返回 false 不发事件；官方组件已全部迁移到新签名。
- 旧 `widgetId()` 条目 ID helper 保留 deprecated 别名，官方 note/todo 已改用 `createWidgetItemId()`。

## 13. P1 未完成 / 留给后续阶段

| 项目 | 状态 |
| --- | --- |
| 完整 Widget Runtime 状态机、实例管理器、资源管理器 | P2 |
| 权限授权执行、HTTP allowlist、配额、Capability Broker | P3 |
| iframe 第三方沙箱、动态安装/远程加载、市场 | P4 |
| 独立开发者 SDK 包、Studio mock/调试/打包 | P5 |
| 审核、签名、发布、回滚、下架 | P6 |
| 原生/扩展多端适配 | P7 |

P1 交付的是“统一接口 + 官方组件接入 + 真实集成测试基线”，不是完整 Widget Platform。
