# Widget 跨平台路线图（P2 建议）

> 本文只给方案，不进入跨平台实现。所有阶段都需要人工验收后再启动下一阶段。

## 1. 总体原则

- **不重写**现有 Contract、Registry、Host、SFC Compiler。
- **先复用 Web Renderer**，再决定是否开发原生 Renderer。
- **能力接口统一，能力实现分散**：组件只认识 `WidgetContext`，平台差异留在 Host Adapter。
- **不把 Manifest 权限声明当成安全能力**；第三方 Sandbox 是独立阶段。
- **IR 由原生需求触发**：Web 家族不需要完整 IR。
- **每个平台单独验收**，不能用“Web 能跑”推断“原生能跑”。

## 2. 目标架构（条件式）

```text
.widget
  ↓
Widget SFC Compiler（构建期）
  ├── Web/WebView Backend → lit-html + Lit 3
  └── Native Backend（仅原生 UI 阶段）→ 平台视图代码
  ↓
Widget Core（平台无关）
  ├── Contract
  ├── Config
  ├── Data
  ├── Events（payload）
  ├── Lifecycle（钩子名称）
  └── Capabilities（接口）
  ↓
Renderer Adapter
  ├── Web Renderer（Lit / Shadow DOM）
  ├── WebView Renderer（复用 Web）
  └── Native Renderer（iOS/Android/Harmony）
  ↓
Platform Host
  ├── Web Host（Vue LitWidgetCell）
  ├── Extension Host
  ├── Desktop Host（Electron/Tauri）
  └── Native Host
```

注意：这张图不是要求现在实现所有分支。P2 只落地“Web Renderer + 多 Host”分支；Native Renderer 是条件分支。

## 3. 阶段划分

| 阶段 | 目标 | 是否改代码 | 进入条件 |
| --- | --- | --- | --- |
| P2-A 契约与平台收敛 | 明确平台语义、修正过度声明、定义 CSP/能力边界 | 少量文档/数据/类型修正 | 本审计验收通过 |
| P2-B 桌面双宿主 | Electron/Tauri 复用 Web Renderer，打通 Context 与生命周期 | 是 | P2-A 完成 |
| P2-C 浏览器扩展 | MV3 扩展 Host；解决 CSP 和扩展能力 | 是 | 模板运行时不依赖 `new Function` |
| P2-D 原生 WebView 验证 | 选一个原生平台用 WebView 承载现有 Renderer | 是（平台壳） | 产品确认至少一个原生平台 |
| P2-E 原生 Renderer / IR 决策 | 判断是否需要原生 UI 与 IR-lite | 先设计，后实现 | 原生 UI 是确定需求，且至少两个平台排期 |
| P2-F Capability Broker / Sandbox | 第三方组件安全执行 | 是 | 组件市场/第三方代码进入排期 |

## 4. P2-A：契约与平台收敛

### 目标

- 统一“平台”与“渲染器”的语义；
- 让 Manifest 的兼容声明说真话；
- 定义 CSP/能力边界，不实现 Broker。

### 最小交付

1. 平台枚举补充 `browser-extension`（名称需产品确认），更新 `isWidgetPlatform()`。
2. 明确官方组件与 SFC 示例的 `compatibility.platforms`：
   - 仅 WebView 可承载的组件不要声明原生 UI 平台；
   - SFC 生成 Manifest 必须显式写平台，而不是依赖“缺省=全部”。
3. 文档标记 `WidgetHttpOptions.signal` 为 Web-only；原生适配器忽略或后续替换为平台无关取消令牌。
4. 明确 `layout.dimensions` 的单位约定（Web px；原生由 Host 声明 unit），不在本轮改已有字段语义。
5. 把 `new Function` 的 CSP 风险列为 P2-C 的硬门槛。

### 验收

- Contract diff 只包含加法/注释/数据修正，没有破坏字段；
- 现有 273 项测试与 typecheck/build 通过；
- 官方 12 个组件仍能加载；
- 架构评审确认 `platforms` 的语义。

## 5. P2-B：Electron / Tauri 双宿主

### 目标

让同一份 SFC 产物在桌面壳中运行，验证“Web Renderer 复用 + Host Adapter”。

### 最小范围

- 选择一个桌面壳先做（建议 Electron 先，因为已有 `alsoHost.invoke` 设计；Tauri 随后）。
- 复用 `LitWidgetCell` 的 Web 渲染核心，不复制一套组件。
- Host 提供：
  - `createContext`：Electron 用 preload/IPC；Tauri 用 command/plugin；
  - Storage/HTTP/Location/Clipboard/Fullscreen/Router 适配；
  - 生命周期映射：窗口隐藏/恢复 → Deactivate/Activate；关闭 → Unmount/Destroy。
- 以 `clock.widget`、`todo.widget` 做冒烟；再用 weather 验证 HTTP/Location/Storage。

### 验收

- 同一 `also.clock-sfc` / `also.todo-sfc` 产物在桌面壳加载；
- Config/Data/Context 注入与 Web 一致；
- `widget-update` 经 IPC/command 回写；
- 关闭窗口后无残留 timer/listener；
- 不启用 `unsafe-eval`；CSP 明确；
- 不引入新的组件实现副本。

## 6. P2-C：浏览器扩展

### 目标

在 MV3 扩展页面/侧边栏中运行同一套 SFC 产物。

### 硬门槛：先解决运行时 eval

当前 `runtime/component.ts` 在运行时用 `new Function` 执行模板；MV3 默认 CSP 不允许。扩展接入前必须完成以下之一：

- 编译期生成模板渲染函数（推荐）：`.widget` 编译产物直接导出不依赖 `new Function` 的 render 函数；
- 或改用受支持的沙箱页面方案（仍受扩展 CSP 与商店政策限制）。

不建议给扩展加 `unsafe-eval`。

### 最小范围

- 扩展页面 Host：`chrome.storage.local`、`chrome.tabs.create`、`chrome.windows`；
- `platform: 'browser-extension'`；
- 权限映射：`storage`、`tabs`、`clipboardWrite`、`geolocation`（按实际 API）；
- CSP：`script-src 'self'`，无远程代码；
- 打包产物与 Web 构建分离。

### 验收

- 扩展内加载 clock/todo；
- 无 `eval`/`new Function` 运行时调用；
- storage 命名空间隔离；
- router 打开新标签；
- 扩展权限最小化；
- 通过扩展示例的 CSP 与商店静态检查（至少本地检查）。

## 7. P2-D：原生 WebView 验证

### 目标

验证“原生平台用 WebView 承载现有 Web Renderer”的可行性，不开发原生 UI Renderer。

### 建议先选一个平台

优先选团队已有工程能力/发布链路的平台；不要同时开三个。建议候选：

- Harmony：ArkWeb + 鸿蒙桥；
- iOS：WKWebView + `WKScriptMessageHandler`；
- Android：WebView + `addJavascriptInterface`/WebMessage。

### 最小范围

- 一个平台壳 + 一个 WebView Host；
- 注入同一份 `clock-sfc` / `todo-sfc` 构建产物；
- 桥接 Storage/HTTP/Location/Clipboard/Fullscreen/Router 中最少 3 项；
- 前后台切换映射 Activate/Deactivate；
- 测量启动时间、内存、输入法、滚动、字体和安全区。

### 验收

- 页面可加载、可交互、可回写 data；
- 前后台切换不重复创建定时器；
- 无 JS 注入越权（桥只暴露 allowlist）；
- 与 Web 版本视觉对比有记录；
- 给出“WebView 方案是否够用”的结论，不直接开原生 Renderer。

## 8. P2-E：原生 Renderer / IR 决策门

只有以下条件全部满足才进入：

- 产品明确要求原生 UI，而不是 WebView；
- 至少两个原生平台进入排期；
- 接受模板表达式子集或确定内嵌 JS 引擎；
- 接受样式 token/子集，不要求完整 CSS；
- 有原生 UI 测试与视觉回归预算。

进入后先做 **IR-lite 设计评审**，不直接写三个 backend：

1. 定义 IR schema（模板节点、表达式 AST、style token、source map）；
2. 只做一个 backend（例如 iOS 或 Harmony）验证；
3. 再决定是否扩展到第二个/第三个平台；
4. IR 不承载任意 JS 函数；script 仍由 JS 引擎或纯模型层执行。

## 9. 下一阶段最小可行实施范围

建议把“下一阶段”限定为：

1. **P2-A 契约收敛**（文档 + 最小类型/Manifest 修正）；
2. **一个桌面宿主**（Electron 或 Tauri 二选一），复用 Web Renderer，跑通 clock/todo；
3. **CSP-safe 模板运行时**（为扩展做前置），把运行时 `new Function` 改为编译期生成；
4. **一个能力 Adapter**（至少 Storage + Router），验证 Context 跨进程；
5. **测试**：桌面 Host 集成、生命周期、资源清理、回写；
6. **不启动**浏览器扩展正式开发、原生 Renderer、IR、Capability Broker。

这个范围能验证“跨平台是否只是 Host 适配问题”，成本可控；若桌面复用顺利，再进入扩展与 WebView。

## 10. 风险与回退

| 风险 | 影响 | 回退/缓解 |
| --- | --- | --- |
| 扩展 CSP 阻断 `new Function` | 扩展无法加载 SFC | 先做编译期生成；不要用 unsafe-eval |
| 原生 WebView 性能/输入法问题 | 体验不达标 | 先做单平台 spike；必要时转原生 Renderer |
| Manifest 平台声明过度 | Host 错误路由 | P2-A 先修正声明 |
| 原生桥权限过大 | 安全风险 | allowlist、输入校验、独立 Broker |
| `signal` 跨桥失败 | HTTP 取消失效 | 原生先忽略 signal；后续设计取消令牌 |
| IR 过度设计 | 维护成本/延期 | 只在原生 UI 决策门后做 IR-lite |
| 多 Host 代码分叉 | 行为不一致 | 共享 Web Renderer 与 Core；Host 只做适配 |

## 11. 明确不做

- 不重写 SFC Compiler / Contract / Registry / Host。
- 不批量迁移 12 个官方组件。
- 不实现完整 IR。
- 不实现原生 Renderer。
- 不实现 Capability Broker/Sandbox。
- 不修改数据库 Schema。
- 不操作生产环境。
