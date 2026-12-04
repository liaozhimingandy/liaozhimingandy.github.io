# Widget SFC 跨平台架构差距审计（P2）

> 审计类型：只读代码审计 + 架构分析，不实施跨平台代码。
> 审计基线：`frontend/src/widget-sfc/`、`frontend/src/widgets/`、`frontend/src/navigation/components/LitWidgetCell.vue`。
> 结论日期：2026-12-03。

## 0. 结论摘要

1. **当前 Widget SFC 不是真正的平台无关架构。**
   `.widget` 源文件的语法层可以脱离 Vue/Lit 理解，但当前编译产物、运行时和 Host 都是 Web 实现：`LitElement`、`lit-html`、Shadow DOM、Custom Elements、`CustomEvent`、`ResizeObserver`、Vue Host 以及运行时 `new Function`。把这套产物直接搬到 iOS/Android/Harmony 原生 UI 上不可行。

2. **可以跨平台复用的是“协议、纯数据与部分业务模型”，不是整个运行时。**
   `WidgetManifest`、`WidgetCardConfig`、`WidgetUpdateDetail`、Config 合并、Data Patch、SemVer、生命周期钩子名称，以及 clock/todo 中不依赖 DOM 的计算逻辑可以复用或迁移为平台无关 Core。SFC 的 Lit 渲染器、CSS/Shadow DOM、Host 和 Context 的 Web 实现只能运行在 Web/WebView 类环境。

3. **Electron、Tauri、浏览器扩展可以优先复用 Web Renderer，但不是零成本。**
   它们都有 Chromium/WebView 页面环境，可以运行 Lit；仍需各自解决 Host 进程边界、IPC/命令桥、能力映射、打包和 CSP。浏览器扩展 Manifest V3 的 CSP 会直接阻断当前运行时的 `new Function`，这是扩展接入的硬门槛。

4. **iOS、Android、Harmony 不能直接运行 Lit Custom Element。**
   可选路线只有两种：用 WKWebView / Android WebView / ArkWeb 承载现有 Web Renderer，或开发原生 Renderer（SwiftUI/UIKit、Compose、ArkUI）。原生 Renderer 需要模板 IR 或等价的多后端编译能力。

5. **当前不应引入完整 Widget IR。**
   对 Web、Electron、Tauri、浏览器扩展，现有 SFC Compiler 继续扩展/复用即可；IR 会增加维护成本和抽象风险。只有当“原生 UI Renderer”成为确定目标，并且要在两个以上原生平台落地时，才值得引入 **最小 IR-lite**（只覆盖模板/样式/元数据，不试图把任意 JS 表达式原样搬过去）。

6. **Widget Contract 不需要重写。**
   但有三处需要做最小修正/补充：`WidgetPlatform` 缺浏览器扩展；`WidgetHttpOptions.signal` 是 Web/DOM 泄漏；官方 Manifest 的 `compatibility.platforms` 当前对原生平台“过度声明”。这些是审计建议，不在本轮改代码。

## 1. 审计范围与状态定义

### 1.1 审计范围

- SFC 编译器：`parser.ts`、`template.ts`、`script.ts`、`config.ts`、`manifest.ts`、`compiler.ts`、`vite-plugin.ts`。
- SFC 运行时：`runtime/component.ts`。
- SFC 示例：`clock.widget`、`todo.widget` 及生成产物。
- 平台契约：`widget-contract.ts`、`sdk.ts`、`widget-context.ts`。
- 注册与宿主：`registry.ts`、`official-widgets.ts`、`LitWidgetCell.vue`。
- 构建配置：`frontend/package.json`、`frontend/vite.config.ts`、`tsconfig.app.json`。
- 测试：`frontend/tests/widget-sfc.test.ts`、`widget-sfc-host.integration.test.ts`。

### 1.2 本文使用的三种状态

| 状态 | 含义 |
| --- | --- |
| Contract 已定义 | 类型/字段/语义已经写进契约，不依赖某个 Host 实现 |
| 代码已实现 | 某个平台或某个宿主路径已经真实执行 |
| 测试已验证 | 有自动化测试或真实运行证据覆盖 |

不能因为接口存在就认定跨平台能力已经实现。本文会把“Web 已验证”和“原生可用”分开写。

### 1.3 关键代码锚点

| 结论 | 证据 |
| --- | --- |
| `WidgetPlatform` 缺浏览器扩展 | `widget-contract.ts:24`、`widget-contract.ts:434-437` |
| `WidgetHttpOptions.signal` 是 Web/DOM 类型 | `widget-contract.ts:238-243` |
| `WidgetManifest.tag` 是 Custom Element 标识 | `widget-contract.ts:75`；`sdk.ts:159-169` |
| 官方组件声明全部平台 | `official-widgets.ts:29`、`:45` 等 |
| SFC 示例没有平台限制 | `sfc-widgets.ts:19-57` |
| 平台检测依赖 window bridge | `widget-context.ts:168-175` |
| 原生 Fullscreen `isActive` 固定 false | `widget-context.ts:438-441` |
| SFC 运行时是 LitElement | `runtime/component.ts:10`、`:131`、`:137` |
| 运行时 `new Function` 执行模板 | `runtime/component.ts:152-160` |
| 模板生成 `with (__ctx)` 字符串 | `template.ts:82` |
| SDK 注册/事件是 Custom Elements/CustomEvent | `sdk.ts:130-134`、`:163-169` |
| Registry 加载依赖 Custom Element | `registry.ts:278-281` |
| Host 依赖 Vue、ResizeObserver、DOM 事件 | `LitWidgetCell.vue:142-144`、`:323-330` |
| 示例使用定时器和 Intl | `clock.widget:58`、`:97-105` |

## 2. 当前真实链路

```text
.widget
  → @vue/compiler-sfc.parse()            构建阶段（Node）
  → @vue/compiler-core.baseParse()       构建阶段（Node）
  → 生成 lit-html 字符串模板             构建阶段
  → 生成 JS 模块（import Lit runtime）   构建阶段
  → createWidgetComponent()              浏览器运行时
  → LitElement + Shadow DOM               浏览器运行时
  → defineWidget() / customElements      浏览器运行时
  → Registry                             浏览器运行时
  → LitWidgetCell.vue（Vue Host）         浏览器运行时
  → WidgetContext（Web 适配器）            浏览器运行时
```

这条链路的关键事实：

- `.widget` 不在浏览器运行时被重新解析；但生成代码里的模板仍通过 `new Function` 在浏览器执行。
- `defineWidget()` 依赖 `customElements`；Registry 加载检查也依赖 `customElements.get()`。
- Host 通过 Vue 动态 `<component :is="tag">` 创建自定义元素，并用 `ResizeObserver` 测尺寸。
- `WidgetContext` 的接口看似抽象，但 `widget-context.ts` 的默认实现使用 `window`、`document`、`localStorage`、`fetch`、`navigator`。
- 当前仓库没有 Electron、Tauri、浏览器扩展、iOS、Android、Harmony 的平台壳代码。`WidgetPlatform` 目前更多是声明，而不是已落地能力。

## 3. SFC 平台依赖审计

### 3.1 逐模块结论

| 模块 | 主要依赖 | 运行阶段 | 平台结论 |
| --- | --- | --- | --- |
| `types.ts` | 纯 TypeScript 类型 | 编译期 | 可复用；不进入运行时 |
| `parser.ts` | `@vue/compiler-sfc.parse()` | 构建期 | Node/构建管线依赖；可跨构建平台复用，不能放进原生 App 运行时 |
| `script.ts` | 正则提取 `export default`、`new Function` 语法预检 | 构建期 | 构建期可复用；只接受 JS，不执行用户代码 |
| `template.ts` | `@vue/compiler-core.baseParse()`，输出 lit-html 字符串 | 构建期 | 解析可复用；**输出格式是 Web 专属**，不是平台无关 IR |
| `config.ts` | JSON、默认值提取 | 构建期 | 平台无关数据可复用 |
| `manifest.ts` | `node:path`、Manifest 校验 | 构建期 | 构建期 Node 依赖；Manifest 数据本身大部分平台无关 |
| `compiler.ts` | `node:path`、模板/Lit 代码生成 | 构建期 | 编译器编排可复用；当前唯一后端是 Lit |
| `vite-plugin.ts` | `node:fs`、`node:path`、Vite `load` | 构建/开发期 | Vite/Node 专属；其他平台需要独立构建脚本 |
| `widget.d.ts` | `*.widget` 类型声明 | 构建期 | 可复用 |
| `runtime/component.ts` | `lit`、`LitElement`、`unsafeCSS`、`new Function`、`requestUpdate` | Web 运行时 | **Web 专属**，不能直接运行在原生 UI |
| `sfc-widgets.ts` | 静态 Manifest、动态 import | Web 运行时 | 数据可复用；`load` 加载的是 Web 产物 |
| `clock.widget` | DOM 模板、`setInterval`、`Intl` | Web 运行时 | 业务计算可拆；UI/样式/计时器生命周期需适配 |
| `todo.widget` | DOM 模板、输入事件、`setInterval`（无） | Web 运行时 | CRUD/计算可拆；输入和渲染需适配 |

### 3.2 依赖分类

**可独立复用的（平台无关或接近平台无关）：**

- `WidgetSfcIssue`、`WidgetSfcDescriptor` 等编译期数据形状。
- `<config>` JSON 与默认值；`<manifest>` JSON 中除 `tag`/`entry` 之外的元数据。
- `state()` 返回的状态形状、`computed` 的纯计算、`methods` 中不碰 DOM 的业务动作。
- `WidgetUpdateDetail` 的数据语义、`applyWidgetDataPatch()`、Config 合并、SemVer 与 Manifest 校验。
- 七个 `onWidget*` 生命周期名称和调用契约。

**只能运行在 Web/Chromium/WebView 的：**

- `template.ts` 生成的 `lit-html` 模板字符串与 `__html` 标签。
- `runtime/component.ts` 的 `LitElement`、`requestUpdate()`、`static styles`、`unsafeCSS`。
- CSS 选择器、`@container`、`:host`、`var(--widget-*)`、Shadow DOM 组合。
- `defineWidget()` / `customElements` / `CustomEvent` / `dispatchEvent`。
- `LitWidgetCell.vue` 的 Vue 动态组件、`ResizeObserver`、DOM 事件。
- `widget-context.ts` 的 Web 兜底实现：`localStorage`、`fetch`、`navigator.geolocation`、`document.fullscreenElement`、`window.open`。

**构建期专用，不能当作运行时能力：**

- `@vue/compiler-sfc` / `@vue/compiler-core` 解析器。
- `node:path`、`node:fs/promises`、Vite `load`。
- `script.ts` 中的 `new Function` 语法预检（这是构建期校验，不是运行时模板执行）。

### 3.3 一个容易忽略的运行时 Web 依赖

`runtime/component.ts` 不是“Lit 外壳 + 平台无关模板”。它做了两件强 Web 绑定的事：

1. 在构造函数里用 `new Function('__ctx', '__html', ...)` 生成模板执行函数；
2. 每个实例的 `render()` 返回 `lit-html` 的 `TemplateResult`，由 `LitElement` 接管 DOM。

这意味着：

- 模板不是编译成标准数据，而是编译成一段依赖 `lit-html` 标签函数的 JS；
- 只要目标平台没有 `lit-html`/DOM/Custom Elements，当前模板产物就不可执行；
- `new Function` 还引入了 CSP 问题，详见第 8 节。

## 4. Widget Contract 跨平台审计

### 4.1 逐项结论

| 契约 | 平台无关性 | 审计结论 |
| --- | --- | --- |
| `WidgetPlatform` | 部分 | 已有 `web/electron/tauri/harmony/ios/android`，**缺浏览器扩展**；当前只是字符串联合，不代表平台已落地 |
| `WidgetManifest` | 大部分数据平台无关 | `id/name/version/sdkVersion/publisherId/configSchema/dataSchema/permissions/compatibility` 可共享；`tag` 是 Web Custom Element 名，`entry` 是构建入口，原生端需要自己的产物映射 |
| `WidgetCardConfig` | 数据层平台无关 | `layout.dimensions` 是数值，但**没有单位语义**；Web 是 px，iOS/Android 可能是 pt/dp，需 Host 约定 |
| `WidgetContext` | 接口层基本平台无关 | 接口只暴露 storage/http/device/router 等能力；但 `WidgetHttpOptions.signal` 是 `AbortSignal`，跨 JSBridge 不可序列化，属于 Web/DOM 泄漏 |
| `WidgetLifecycle` | 平台无关 | 七个钩子均是 `void | Promise<void>`，无 DOM/Vue 对象；实际调用顺序由 Host 决定 |
| `WidgetEvents` | 名称与数据平台无关 | 事件名是字符串、detail 是普通数据；但 SDK 用 `CustomEvent`/`dispatchEvent`，原生 Host 需要 transport 适配 |
| `WidgetPermission` | 声明层平台无关 | 当前只有 `storage/http/location/clipboard/fullscreen/router` 六项；不包含通知、后台、文件系统等原生能力，且没有执行机制 |
| `WidgetContextError` | 平台无关 | 错误码和消息结构可用于 Web/原生；实际错误映射由适配器负责 |

### 4.2 Web 专属字段/实现泄漏

需要区分“契约类型本身”和“Host 实现”：

- `WidgetHttpOptions.signal?: AbortSignal` 写在 `widget-contract.ts`，是契约层泄漏。原生桥只能传 JSON，不能传 `AbortSignal`；当前 `nativeHttp()` 也没有转发 `signal`。
- `WidgetManifest.tag` 被 `defineWidget()` 和 Registry 当作 Custom Element tag 使用；原生平台没有 Custom Element，不能把 `tag` 当作跨平台渲染标识。
- `WidgetEvent` 的传输是 `CustomEvent`；但 `WidgetUpdateDetail` 本身是普通对象，适合作为跨平台消息 payload。
- `WidgetContext` 的 `platform` 字段可以表达平台，但 `createContext()` 当前不接收 Host 的显式平台参数，而是通过 `window` 上的 bridge 猜测。
- `WidgetCardConfig.layout.dimensions` 没有单位/密度信息，跨设备布局需要 Host 补齐语义。

### 4.3 两个“声明过度”的问题

这是当前审计中最需要产品/架构确认的地方：

1. **官方 12 个组件的 Manifest 都声明了全部平台。**
   `official-widgets.ts` 的 `ALL_PLATFORMS` 包含 `web/electron/tauri/harmony/ios/android`，但组件实现全部是 Lit Custom Element。除非这些平台都通过 WebView 承载，否则 `ios/android/harmony` 的原生 UI 不能直接加载它们。当前 Registry 的 `isManifestCompatible()` 会按此声明放行。

2. **SFC 示例 Manifest 没有 `compatibility.platforms`。**
   `sfc-widgets.ts` 没有写平台限制；`isManifestCompatible()` 对缺省 `platforms` 视为“全部平台”。因此 `also.clock-sfc` / `also.todo-sfc` 目前也会被错误地判定为原生平台兼容。

这两点不一定要求本轮改数据，但下一阶段必须先统一“`platforms` 表示 Host 平台，还是表示 UI Renderer 类型”。否则跨平台路由会出现“声明兼容、实际跑不起来”。

### 4.4 Contract 最小变更建议

不建议重写 Contract。若进入跨平台实现，建议按以下顺序做**加法/语义修正**：

1. `WidgetPlatform` 增加 `browser-extension`（或产品确认的统一名称），并同步 `isWidgetPlatform()`。
2. 明确 `WidgetHttpOptions.signal` 为 Web 适配器可选能力；原生适配器可以忽略，或后续用平台无关的取消令牌替代。不要在本轮改类型。
3. 要求生成的 Manifest 明确声明 `compatibility.platforms`；先修正官方/SFC 的“全平台”声明，至少把未实现的平台排除。
4. 为 `WidgetLayoutContext.dimensions` 补一个单位约定（如 `unit: 'px' | 'dp' | 'pt'`），或明确它只对 Web 有意义；不要假设像素等于原生逻辑单位。
5. 原生能力（通知、后台、文件系统等）未来另开能力枚举，不把 `WidgetPermission` 直接扩展成“万能权限表”。

## 5. clock / todo 业务复用审计

### 5.1 拆分

| 层次 | clock.widget | todo.widget | 跨平台判断 |
| --- | --- | --- | --- |
| 业务逻辑 | 时间、日期、星期、月历、农历格式化 | 待办增删改查、剩余数量、完成数量、隐藏完成过滤 | 大部分可抽为纯函数/模型；农历格式化需平台适配 |
| 状态管理 | `now`、`timer` | `items`、`draft`、`nextId` | 状态形状可复用；Proxy 响应式是 Web 运行时实现 |
| 数据读写 | 不读卡片 data | `syncFromData()` + `emitUpdate()` | 数据协议可复用；写入传输层需 Host 适配 |
| UI 模板 | 时间/日期/月历 DOM | 输入框/checkbox/列表 DOM | Web 专属；原生需要模板映射或独立 UI |
| 样式 | CSS、`:host`、`@container`、主题变量 | CSS、输入控件样式 | Web 专属；原生需要 design token/原生样式 |
| 平台能力 | `setInterval`、`Intl` | DOM 事件、`emitUpdate` | 计时器和事件需平台生命周期适配 |
| 生命周期 | Create 启动、Activate 恢复、Deactivate/Unmount/Destroy 清理 | Create 同步 data；Update 重新注入 | 钩子名称可复用；调用来源由 Host 适配 |

### 5.2 具体判断

- `clock.widget` 的 `time/dateText/weekday/monthLabel/calendar` 是纯 JS 计算，适合进入平台无关 Core；`lunar` 依赖 `Intl.DateTimeFormat('zh-CN-u-ca-chinese')`，不同平台 ICU/区域数据可能不一致，必须列为平台能力或提供纯算法 fallback。
- `clock.widget` 的 `setInterval` 在移动端后台会被挂起；原生平台应在 `Activate` 时重新计算当前时间，而不是假设定时器持续运行。
- `todo.widget` 的 `normalizeItems/add/toggle/remove/clearDone` 可以抽成纯模型；`draft` 和输入事件是 UI 层；`emitUpdate` 是 Host transport 层。
- `todo.widget` 的 `computed` 只依赖 state/`props.hideCompleted`，可复用；但 `methods` 目前把“业务动作 + 事件提交”混在一起，原生 Renderer 需要把动作和 transport 分开。
- 两个示例都没有直接使用 Storage/HTTP/Location/Clipboard/Fullscreen/Router；这些能力目前只在天气、数字大写等官方组件中出现。跨平台 Capability 的验证不能只靠 clock/todo。

## 6. Renderer / Host 平台差距

| 平台 | 可复用现有 Web Renderer？ | 需要的 Host/适配 | 结论 |
| --- | --- | --- | --- |
| Web | 是 | 现有 `LitWidgetCell.vue` + Registry + Web Context | 已验证 |
| 浏览器扩展 | 是（扩展页面/侧边栏内） | 扩展页面 Host、`chrome.storage`/`tabs`/`windows` 适配、MV3 CSP、打包 | 可优先做，但必须先解决 `new Function` CSP |
| Electron | 是（Renderer 进程内） | preload 暴露受控 `alsoHost.invoke`、IPC allowlist、窗口 fullscreen、打包 | 可优先做，属于 Web 家族 |
| Tauri | 是（WebView 内） | Tauri command/plugin、能力 allowlist、CSP、打包；当前 `detectPlatform()` 对 Tauri 的识别也不完整 | 可优先做，属于 Web 家族 |
| iOS | 条件性：WKWebView 可承载 Web Renderer；原生 SwiftUI/UIKit 不行 | WKWebView Host + `WKScriptMessageHandler`，或原生 Renderer | 原生 UI 不能直接跑 Lit |
| Android | 条件性：WebView 可承载；Compose 原生不行 | WebView Host + `addJavascriptInterface`/WebMessage，或原生 Renderer | 原生 UI 不能直接跑 Lit |
| Harmony | 条件性：ArkWeb 可承载；ArkUI 原生不行 | ArkWeb Host + 鸿蒙桥，或原生 Renderer | 原生 UI 不能直接跑 Lit |

### 6.1 可复用 Web Renderer 的平台

Electron、Tauri、浏览器扩展都拥有 Chromium/WebView 页面上下文，理论上可以直接加载同一套编译后的 Lit 组件。但要满足：

- 组件产物必须作为静态资源打包，不依赖 Vite dev server；
- Host 必须提供相同 `WidgetContext` 语义；
- 平台能力通过 preload/extension API 适配，不让组件直接访问 `window.chrome` / `window.__TAURI__`；
- CSP 允许产物执行（扩展的 MV3 默认策略不允许 `eval`/`new Function`）；
- 每个平台都要有独立的安装/更新/生命周期边界。

### 6.2 必须开发原生 Renderer 的平台

iOS、Android、Harmony 如果要求原生 UI（而不是 WebView 嵌页），需要各自的 Renderer：

- 模板节点映射到 SwiftUI/UIKit、Compose、ArkUI；
- CSS 只能取一个受限子集或 design token；
- 模板表达式不能直接执行 JS，需受限表达式求值或 JS 引擎桥；
- 事件、焦点、滚动、输入法、无障碍需要平台实现；
- 生命周期与宿主前后台状态映射。

结论：**原生 Renderer 不是“把 Lit 换成另一个组件库”那么简单，核心难点在模板表达式、样式和事件语义。**

## 7. Capability 审计摘要

当前 `WidgetContext` 的能力接口足够表达六类基础能力，但实现层是 Web 优先；详细平台矩阵见 `WIDGET_PLATFORM_DEPENDENCY_MATRIX.md`。

| 能力 | 当前契约 | 当前实现 | 跨平台风险 |
| --- | --- | --- | --- |
| Storage | `get/set/remove`，泛型 JSON | Web `localStorage`，失败回退内存；原生桥 `storage.*` | 命名空间、配额、加密、后台清理、原生持久化语义 |
| HTTP | `get<T>(url, options)` | Web `fetch`；原生 `http.get` 桥 | CORS、域名 allowlist、`AbortSignal` 不可序列化、超时 |
| Location | `device.getLocation()` | Web GPS/IP/北京兜底；原生 `device.getLocation` | 权限、精度、后台定位、城市反查、无服务时行为 |
| Clipboard | `device.clipboard.writeText` | Web Clipboard API + `execCommand` 兜底；原生桥 | 权限、用户手势、原生剪贴板类型 |
| Fullscreen | `device.fullscreen.enter/exit/isActive` | Web Fullscreen API；原生 `isActive` 固定 `false` | 原生窗口/页面全屏语义不一致；`isActive` 需宿主回读 |
| Router | `router.open(url, {newTab})` | Web `window.open`；原生 `router.open` | `newTab` 是浏览器概念；原生需映射到外部浏览器/应用内路由 |

Manifest 的 `permissions` 当前只是声明，不是执行授权；这一点在跨平台时更危险：不同平台的权限模型差异很大，不能用一个布尔数组代替平台授权。

## 8. 安全与 CSP 边界

- `Shadow DOM` 只是 DOM/CSS 封装，不是 JavaScript 沙箱。
- `runtime/component.ts` 在运行时使用 `new Function` 与 `with` 执行模板；组件 script 也在同一 Realm 运行，能访问宿主全局对象。
- **浏览器扩展 Manifest V3 的默认 CSP 不允许 `eval`/`new Function`**。当前 SFC 运行时如果直接进扩展页面会被 CSP 阻断；不能通过给扩展加 `unsafe-eval` 解决，Chrome Web Store 也不接受这种绕过。
- Electron/Tauri 可以配置宽松 CSP，但不应把 `unsafe-eval` 当作跨平台方案；更合理的是把模板编译成不需要运行时 `new Function` 的生成函数/闭包。
- iOS/Android/Harmony 的 WebView 可能允许 JS eval，但这不等于安全；仍然需要 CSP、权限 allowlist、输入校验和 Host 隔离。
- 第三方组件市场需要独立 Sandbox/Capability Broker；当前不具备安全运行不可信 `.widget` 的能力。

## 9. 必须回答的问题

### 9.1 当前 SFC 是否真正平台无关？

**不是。** 源文件语法层有一定平台中立性，但当前产物是 Lit 3 Web Component；模板、样式、Host、Context 实现都绑定 Web。只有“数据协议 + 纯业务模型 + 生命周期名称”接近平台无关。

### 9.2 哪些代码可以跨平台复用？

- 契约类型、Manifest/Config/Data 数据形状、SemVer、Config 合并、Data Patch。
- SFC 的 config/manifest JSON 解析和校验。
- clock/todo 的纯业务计算、状态形状、CRUD 动作（需从 DOM 事件和 emit 中拆出）。
- 七个生命周期钩子的名称和调用约定。
- `WidgetUpdateDetail` 作为跨平台消息 payload。

### 9.3 哪些代码只能运行在 Web？

- `template.ts` 生成的 lit-html 模板与 `runtime/component.ts` 的 LitElement 运行时。
- Shadow DOM/CSS/`@container`/`:host` 样式。
- `defineWidget()`、`customElements`、`CustomEvent`、`dispatchEvent`。
- `LitWidgetCell.vue` 的 Vue Host、`ResizeObserver`。
- `widget-context.ts` 的 Web 兜底实现。
- 运行时 `new Function`（尤其在扩展 CSP 下）。

### 9.4 是否应该引入 Widget IR？

**现在不引入完整 IR；先采用“Compiler + Web 家族多 Host”方案。**
如果确定要做 iOS/Android/Harmony 原生 UI，再引入最小 IR-lite，并且必须先解决模板表达式的跨语言求值问题。详见 `WIDGET_IR_FEASIBILITY.md`。

### 9.5 Electron、Tauri、浏览器扩展如何复用？

复用同一套 Web Renderer（Lit 产物），新增各自的 Host/能力适配：

- Extension：扩展页面 Host + `chrome.storage`/`tabs` 等 API；先解决 MV3 CSP。
- Electron：Renderer 进程复用 Web Renderer；preload/IPC 暴露 `alsoHost.invoke`。
- Tauri：WebView 复用 Web Renderer；Tauri command/plugin 提供能力；修正平台检测。

### 9.6 原生平台需要什么 Renderer？

- iOS：WKWebView Host（快速复用 Web）或 SwiftUI/UIKit Renderer（原生 UI）。
- Android：WebView Host 或 Jetpack Compose Renderer。
- Harmony：ArkWeb Host 或 ArkUI Renderer。

原生 Renderer 至少需要：模板节点映射、受限表达式求值、样式/Design Token、事件/输入、生命周期和 Capability 适配。

### 9.7 Widget Contract 是否需要调整？

**不需要重写。** 建议做加法/语义修正：

- 增加浏览器扩展平台标识；
- 标记 `signal` 的 Web-only 语义；
- 让 Manifest 的 `platforms` 表达真实能力，修正“全平台”过度声明；
- 明确布局尺寸单位；
- 未来另立原生能力枚举，不把权限表无限扩张。

### 9.8 下一阶段最小可行实施范围是什么？

见 `WIDGET_CROSS_PLATFORM_ROADMAP.md`。一句话版本：

> 先把 Web 家族（Extension/Electron/Tauri）做成同一 Renderer + 多 Host 适配，修正 Contract 平台声明与 CSP；原生平台只做一个 WebView 承载验证，不启动原生 Renderer 和完整 IR。

## 10. 本轮不做什么

- 不重写 SFC Compiler、Contract、Registry、Host。
- 不新增原生 Renderer。
- 不实现完整 IR。
- 不批量迁移官方组件。
- 不引入 Capacitor/Tauri/Electron 等大型框架依赖。
- 不修改数据库 Schema。
- 不操作生产环境。

## 11. 审计限制

- 没有真实 Electron/Tauri/Extension/iOS/Android/Harmony 工程，平台结论基于代码能力与公开运行时约束，尚未做真机验证。
- 没有在 MV3 扩展中实际运行当前 SFC 产物；“`new Function` 被 CSP 阻断”是代码事实，不是运行实测。
- 没有验证 `Intl.DateTimeFormat('zh-CN-u-ca-chinese')` 在各原生 WebView 的 ICU 数据一致性。
- 没有验证 Harmony ArkWeb 对 `@container`、Shadow DOM、`structuredClone` 的完整支持。
- 没有对原生桥 `storage/http/device/router` 做协议级契约测试；`widget-context.ts` 的原生分支仍是未验证代码。
