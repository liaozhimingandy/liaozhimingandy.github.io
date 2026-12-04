# Widget 平台依赖矩阵

> 本文是 `WIDGET_CROSS_PLATFORM_AUDIT.md` 的证据表：逐模块、逐契约、逐能力列出依赖、复用级别与平台差异。
> 结论仍然适用于当前代码，不代表已经实现多平台。

## 1. 模块依赖矩阵

图例：

- **Core**：可脱离具体 UI 框架复用；
- **Build**：只在构建/发布阶段使用；
- **Web-only**：需要 DOM/Custom Elements/Shadow DOM 或 Web API；
- **Adapter**：接口可复用，但需要平台实现。

| 模块/文件 | 关键依赖 | 阶段 | 复用级别 | 说明 |
| --- | --- | --- | --- | --- |
| `widget-contract.ts` | TypeScript 类型、`structuredClone` | 全阶段 | Core（少量 Web 泄漏） | 纯协议；`signal` 与 `tag` 需特别处理 |
| `sdk.ts` | `CustomEvent`、`HTMLElement`、`customElements`、`crypto` | 运行时 | Adapter | 类型/Manifest 校验可复用；注册和事件派发是 Web |
| `widget-context.ts` | `window`、`document`、`localStorage`、`fetch`、`navigator` | 运行时 | Web-only + Adapter | 接口是 Adapter；默认实现是 Web；原生桥分支未验证 |
| `official-widgets.ts` | Manifest 数据 | 全阶段 | Core | `tag`/`entry` 是 Web 打包字段；`compatibility.platforms` 需修正 |
| `registry.ts` | `customElements`、动态 import | 运行时 | Web-only（数据可复用） | Manifest/SemVer 可复用；`loadWidget()` 依赖 Custom Element |
| `LitWidgetCell.vue` | Vue、`ResizeObserver`、DOM 事件 | 运行时 | Web-only | Vue Host 只适用于 Web/WebView |
| `widget-sfc/types.ts` | 纯类型 | Build | Core | 编译期数据形状 |
| `widget-sfc/parser.ts` | `@vue/compiler-sfc` | Build | Build | Node 构建管线；不能进原生运行时 |
| `widget-sfc/script.ts` | `new Function` 预检 | Build | Build | 只为语法校验，不执行；仍只接受 JS |
| `widget-sfc/template.ts` | `@vue/compiler-core`、lit-html 字符串 | Build | Build + Web-only 输出 | AST 解析可复用，输出格式不是 IR |
| `widget-sfc/config.ts` | JSON | Build | Core | 数据可复用 |
| `widget-sfc/manifest.ts` | `node:path` | Build | Build | Node 构建依赖；Manifest 数据可复用 |
| `widget-sfc/compiler.ts` | `node:path`、Lit 代码生成 | Build | Build | 编排可复用；当前只有一个 Web 后端 |
| `widget-sfc/vite-plugin.ts` | Vite、`node:fs`、`node:path` | Build/Dev | Build | 其他平台的构建脚本需要独立实现 |
| `widget-sfc/runtime/component.ts` | `lit`、`LitElement`、`unsafeCSS`、`new Function` | 运行时 | Web-only | 核心差距所在 |
| `widget-sfc/sfc-widgets.ts` | 静态 Manifest、动态 import | 运行时 | Adapter | Manifest 可复用，加载入口是 Web |
| `examples/clock.widget` | DOM 模板、`setInterval`、`Intl` | 运行时 | 部分 Core + Web UI | 业务计算可抽；UI/计时器需适配 |
| `examples/todo.widget` | DOM 模板、输入事件、Data | 运行时 | 部分 Core + Web UI | CRUD/计算可抽；UI/transport 需适配 |

## 2. Web/浏览器 API 依赖明细

| API/能力 | 出现位置 | 是否可跨平台 | 处理建议 |
| --- | --- | --- | --- |
| `LitElement` / `lit-html` | `runtime/component.ts` | 否 | Web Renderer 专用；原生需 Renderer |
| `customElements.define/get` | `sdk.ts`、`registry.ts` | 否 | 仅 Web Host；原生不要依赖 |
| `HTMLElement` / `dispatchEvent` / `CustomEvent` | `sdk.ts`、Host | 否 | 用平台无关 payload + Adapter transport |
| Shadow DOM / `unsafeCSS` / `:host` | `runtime/component.ts`、示例 style | 否 | Web 样式；原生用 design token |
| `ResizeObserver` | `LitWidgetCell.vue` | 否 | Host 测尺寸；原生用布局系统 |
| `localStorage` | `widget-context.ts`（Web storage） | 条件性 | Extension/WebView 有类似能力；必须走 Adapter |
| `fetch` / `AbortController` | `widget-context.ts`（Web HTTP） | 条件性 | 原生用 URLSession/OkHttp/HTTP 插件；`AbortSignal` 不可序列化 |
| `navigator.geolocation` / `navigator.permissions` | `widget-context.ts` | 条件性 | 原生用 CoreLocation/FusedLocation/鸿蒙定位 |
| `navigator.clipboard` / `execCommand` | `widget-context.ts` | 条件性 | 原生用平台剪贴板 API |
| `document.fullscreenElement` / `requestFullscreen` | `widget-context.ts`、`also-bigclock` | 否 | 原生窗口全屏由 Host 提供 |
| `window.open` | `widget-context.ts` | 否 | 原生用 Intent/UIApplication/Want |
| `window.__TAURI__` / `window.alsoHost` | `widget-context.ts` | 否 | 平台桥检测；当前没有 Tauri 壳 |
| `Intl.DateTimeFormat` | `clock.widget` | 条件性 | 平台 ICU 数据不同；农历需 fallback |
| `setInterval` / `setTimeout` | clock、weather 等 | 条件性 | 原生后台会挂起；用生命周期恢复 |
| `structuredClone` | contract/runtime | 条件性 | WebView 支持差异；需 polyfill 或 JSON fallback |
| `new Function` / `with` | `runtime/component.ts`、`script.ts` | 否（扩展 CSP 阻断） | Web Renderer 编译期生成闭包；不要运行时 eval |

## 3. Contract 字段矩阵

| 字段/类型 | 平台无关 | Web 专属/泄漏 | 备注 |
| --- | --- | --- | --- |
| `WidgetPlatform` | 部分 | 缺 `browser-extension` | 平台枚举需产品确认命名 |
| `WidgetPermission` | 是（声明） | 执行是 Host/平台专属 | 六项基础能力；没有原生扩展能力 |
| `WidgetSizeTier` / `WidgetSize` | 是 | 无 | 布局档位/行列，适合共享 |
| `WidgetDimensions` | 数值是 | 单位不明 | px/dp/pt 需 Host 约定 |
| `WidgetLayoutContext` | 大部分是 | `dimensions` 单位 | editing/compact 是 Host 状态 |
| `WidgetManifest.id/name/version/sdkVersion/publisherId` | 是 | 无 | 可共享 |
| `WidgetManifest.tag` | 否 | Custom Element tag | 不能作为统一渲染标识 |
| `WidgetManifest.entry` | 部分 | 构建产物路径 | 原生需要独立产物/入口映射 |
| `WidgetManifest.defaultSize` | 是 | 无 | 可共享 |
| `WidgetManifest.permissions` | 是（声明） | 无执行 | 不能当作安全能力 |
| `WidgetManifest.configSchema/dataSchema` | 是 | 无 | 可共享 |
| `WidgetManifest.compatibility` | 是 | 平台列表语义需明确 | 当前官方声明过度 |
| `WidgetConfigSnapshot` | 是 | 无 | 默认/安装/实例三层 |
| `WidgetCardConfig` | 大部分是 | `layout.dimensions`、w/h 单位 | 数据协议可共享 |
| `WidgetUpdateDetail` | 是 | 传输层是 CustomEvent | payload 适合跨平台 |
| `WidgetReady/Error/StateChange/ResizeDetail` | 是 | 传输层是 DOM 事件 | 原生 Host 需要映射 |
| `WidgetLifecycle` | 是 | 无 | Host 决定调用时机 |
| `WidgetChanges.reason` | 是 | 无 | 当前 Host 用 `layout` 表示编辑变化 |
| `WidgetStorage` / `WidgetHttp` / `WidgetDevice` / `WidgetRouter` | 接口是 | `signal`、`newTab` 语义 | 需要平台 Adapter |
| `WidgetContextError` | 是 | 无 | 错误码可跨平台 |

## 4. Capability 平台矩阵

### 4.1 Storage

| 平台 | 推荐实现 | 权限/限制 | 不支持时 |
| --- | --- | --- | --- |
| Web | `localStorage` + 内存回退 | 同源、配额、隐私模式 | 当前回退内存，刷新丢失 |
| Browser Extension | `chrome.storage.local` / `browser.storage.local` | `storage` 权限；异步、配额 | 回退扩展内存或报 `UNAVAILABLE` |
| Electron | 主进程文件/`electron-store`，经 preload IPC | IPC allowlist、文件权限 | 回退内存或禁用持久化 |
| Tauri | Tauri store/fs 插件，经 command | capability allowlist、路径 | 回退内存 |
| iOS | `UserDefaults` / 文件 / Keychain（敏感数据） | 沙箱、Keychain 权限 | 禁用或内存 |
| Android | `SharedPreferences` / DataStore / 文件 | 应用沙箱 | 禁用或内存 |
| Harmony | Preferences / 关系型存储 / 文件 | 应用沙箱、权限 | 禁用或内存 |

统一要求：key 必须继续带 `also.widget.<widgetId>.<key>` 命名空间；值必须可 JSON 序列化；`set/remove` 失败要有明确错误。

### 4.2 HTTP

| 平台 | 推荐实现 | 权限/限制 | 不支持时 |
| --- | --- | --- | --- |
| Web | `fetch` | 同源/CORS、HTTPS、超时 | 抛错/组件降级 |
| Browser Extension | `fetch` + `host_permissions` | 目标域名 allowlist；CSP `connect-src` | 抛错 |
| Electron | 主进程 `net`/`fetch`，经 IPC | 目标 allowlist、代理 | 抛错 |
| Tauri | Tauri HTTP 插件/reqwest | capability allowlist | 抛错 |
| iOS | `URLSession` | ATS、网络权限 | 抛错 |
| Android | OkHttp / `HttpURLConnection` | 网络权限、cleartext 策略 | 抛错 |
| Harmony | 系统 HTTP / 网络权限 | 网络权限、域名 | 抛错 |

跨平台注意：`WidgetHttpOptions.signal` 是 `AbortSignal`，原生桥不可序列化；原生适配器应忽略或后续改成平台无关取消令牌。`headers` 必须是字符串字典，响应必须是 JSON 可序列化数据。

### 4.3 Location

| 平台 | 推荐实现 | 权限 | 不支持时 |
| --- | --- | --- | --- |
| Web | `navigator.geolocation` + IP 定位 + 北京兜底 | 浏览器定位权限；HTTPS | 当前返回兜底点 |
| Browser Extension | 扩展页面 geolocation 或后端 IP 定位 | `geolocation` 权限/用户授权 | 返回 IP/兜底或 `UNAVAILABLE` |
| Electron | OS 定位/系统 API，经 IPC | 系统位置权限 | 抛错/回退缓存 |
| Tauri | geolocation 插件 | 系统权限/capability | 抛错 |
| iOS | CoreLocation | `NSLocationWhenInUseUsageDescription` | `PERMISSION_DENIED`/`UNAVAILABLE` |
| Android | FusedLocationProvider / LocationManager | `ACCESS_FINE_LOCATION`/`COARSE` | 同上 |
| Harmony | 系统定位 | 位置权限 | 同上 |

当前 Web 实现会在未授权时跳过 GPS，再走 IP；原生实现必须明确“无权限/无服务/超时”的错误，不要静默返回北京。

### 4.4 Clipboard

| 平台 | 推荐实现 | 权限/限制 | 不支持时 |
| --- | --- | --- | --- |
| Web | Clipboard API + 隐藏 textarea 兜底 | 安全上下文、用户手势 | 抛错 |
| Browser Extension | `navigator.clipboard`/扩展 API | `clipboardWrite` 或用户手势 | 抛错 |
| Electron | `clipboard.writeText` | IPC allowlist | 抛错 |
| Tauri | clipboard 插件 | capability | 抛错 |
| iOS | `UIPasteboard.general.string` | 用户/系统策略 | `NATIVE_ERROR` |
| Android | `ClipboardManager` | 前台/系统限制 | `NATIVE_ERROR` |
| Harmony | 系统 pasteboard | 权限/前台 | `NATIVE_ERROR` |

### 4.5 Fullscreen

| 平台 | 推荐实现 | 权限/限制 | 不支持时 |
| --- | --- | --- | --- |
| Web | Fullscreen API | 用户手势、iframe allowfullscreen | 抛错 |
| Browser Extension | 扩展页面 Fullscreen API | 扩展窗口/用户手势 | 抛错 |
| Electron | `BrowserWindow.setFullScreen` | 主进程 IPC | 抛错 |
| Tauri | Window API `setFullscreen` | capability | 抛错 |
| iOS | 全屏视图/方向控制 | 视图控制器/系统策略 | `UNAVAILABLE` |
| Android | 全屏 Activity/WindowInsets | 窗口/系统栏 | `UNAVAILABLE` |
| Harmony | 窗口全屏 API | 窗口权限 | `UNAVAILABLE` |

当前原生 `isActive()` 固定返回 `false`，只能算“动作接口”，不是完整能力；如果组件依赖 `isActive()` 判断状态，原生行为会错误。

### 4.6 Router

| 平台 | 推荐实现 | 权限/限制 | 不支持时 |
| --- | --- | --- | --- |
| Web | `window.open` / history router | 弹窗拦截、同源 | 抛错/忽略 |
| Browser Extension | `chrome.tabs.create/update` | `tabs` 权限；扩展页面 | 抛错 |
| Electron | `shell.openExternal` 或应用内路由 | IPC allowlist、URL 校验 | 抛错 |
| Tauri | opener 插件/应用内路由 | capability allowlist | 抛错 |
| iOS | `UIApplication.open` / 应用路由 | URL Scheme/Universal Link | `UNAVAILABLE` |
| Android | `Intent` / 应用路由 | exported activity/包可见性 | `UNAVAILABLE` |
| Harmony | `Want` / 应用路由 | 应用路由配置 | `UNAVAILABLE` |

`newTab` 是浏览器语义；原生只能映射成“外部打开/应用内新页面”，不能假设行为一致。

## 5. Renderer / Host 复用矩阵

| 平台 | 页面内核 | 可复用 Lit Renderer | Host 形态 | 额外工作 |
| --- | --- | --- | --- | --- |
| Web | Chromium/Gecko/WebKit | 是 | Vue `LitWidgetCell` | 无 |
| Browser Extension | Chromium/Gecko | 是 | 扩展页面/侧边栏 Host | MV3 CSP、storage/tabs 适配、打包 |
| Electron | Chromium | 是 | Renderer 页面 + preload | IPC、窗口、更新、打包 |
| Tauri | 系统 WebView | 是 | WebView 页面 + command | 能力 allowlist、CSP、打包 |
| iOS | WKWebView 或原生 | 条件性 | WKWebView Host 或原生 Renderer | 桥、权限、键盘/安全区 |
| Android | WebView 或原生 | 条件性 | WebView Host 或 Compose Renderer | 桥、权限、返回键/输入法 |
| Harmony | ArkWeb 或原生 | 条件性 | ArkWeb Host 或 ArkUI Renderer | 桥、权限、窗口/后台 |

## 6. 构建与发布依赖矩阵

| 依赖 | 用途 | 能否跨平台复用 | 备注 |
| --- | --- | --- | --- |
| Node.js + Vite | SFC 编译、打包 | 构建机可复用 | 原生 App 不应在运行时编译 `.widget` |
| `@vue/compiler-sfc` | 顶层区块解析 | 构建机可复用 | 需要 Node 环境 |
| `@vue/compiler-core` | HTML/指令 AST | 构建机可复用 | 可扩展为其他后端 |
| `lit` | Web 运行时 | 仅 Web/WebView | 原生不可用 |
| `vue` | Web Host | 仅 Web/WebView | 非 SFC 运行时依赖，但 Host 依赖 |
| `happy-dom` | 测试 DOM | 测试专用 | 不代表原生 |
| `typescript` | 类型/构建 | 构建机可复用 | 生成产物当前带 `@ts-nocheck` |

## 7. 复用级别汇总

| 级别 | 内容 |
| --- | --- |
| 直接复用 | Contract 数据形状、Manifest/Config/Data 校验、SemVer、Config merge、Data patch、生命周期名称 |
| 需 Adapter | Storage/HTTP/Location/Clipboard/Fullscreen/Router、事件 transport、尺寸/布局单位 |
| Web-only | LitElement、lit-html、Shadow DOM、CSS、Custom Elements、Vue Host、`new Function` |
| Build-only | Vue SFC/Core 编译器、Node/Vite 插件、Manifest 生成 |
| 未验证 | 原生桥、Tauri/Electron/Extension 壳、原生 WebView 能力、Intl 农历一致性 |
