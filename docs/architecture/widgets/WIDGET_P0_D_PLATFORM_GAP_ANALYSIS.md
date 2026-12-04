# WIDGET P0-D：未来开放式 Widget Platform 能力差距分析

- 审计日期：2026-12-03
- 基线：`main@8206db0` + 当前未提交工作树
- 目标：以“官方组件 + 第三方开发者组件 + 用户自制组件”的开放平台为目标，评估现有架构差距
- 本轮性质：只分析，不设计实现细节，不进入 P1

## 0. 总评

当前已经具备：

- 官方组件的 **发布后台**（包/版本/脚本/公开目录）
- 官方组件的 **本地运行时**（Registry + LitWidgetCell + Context）
- 单组件预览的 **iframe 沙箱**（仅 Studio）

当前完全不具备：

- 第三方组件的 **运行时安装**
- 第三方组件的 **JS 安全隔离**
- **Capability Broker**（能力代理与授权）
- **Manifest / 审核 / 签名 / 回滚**完整契约
- **安装记录 / 授权记录 / 实例配置**数据模型
- 浏览器扩展 / 移动 App / 桌面端的真实壳与验收

**判断：当前是“官方组件平台”的雏形，不是“开放 Widget Platform”。**

## 1. 目标架构与现状对照

目标架构（来自任务要求）：

```text
                    Widget Platform
                          |
           +--------------+--------------+
           |                             |
     Host Application             Developer Center
           |                             |
     Widget Runtime                 Widget Studio
           |                             |
       Widget SDK                 Manifest / Package
           |                             |
   Capability Broker             Review / Publish
           |                             |
    +------+-------+                     |
    |      |       |                     |
 Storage  HTTP  Device              Widget Market
    |      |       |                     |
              Host Services          Widget Registry
```

现状映射：

| 目标层 | 当前实现 | 状态 | 差距 |
| --- | --- | --- | --- |
| Host Application | Vue 导航页 | COMPLETE（官方） | 只服务本站 |
| Widget Runtime | `LitWidgetCell` + `registry` | PARTIAL | 无 mount/unmount、无错误边界、无动态注册 |
| Widget SDK | `sdk.ts` | PARTIAL | 与 Context 耦合、Manifest 不足、无权限/协议版本 |
| Capability Broker | `widget-context.ts` 直接实现 | NOT_IMPLEMENTED | 无代理、无授权、无审计 |
| Developer Center | Widget Studio 页面 | PARTIAL | 有编辑/预览/发布，无开发者账号/包管理/调试沙箱 |
| Manifest / Package | 后端 `manifest + script + sha256` | PARTIAL | 字段少、无签名、无 SDK 兼容、无 configSchema |
| Review / Publish | 作者自行 publish | NOT_IMPLEMENTED | 无审核队列、扫描、人工审核、下架流程 |
| Widget Market | `MarketPanel` 已发布目录 | PARTIAL | 只展示，不安装、不评分、不更新 |
| Widget Registry | `registry.ts` 静态 12 项 | NOT_IMPLEMENTED（市场） | 无动态安装包注册 |

## 2. SDK 与 Runtime 是否分离

### 2.1 现状

`frontend/src/widgets/sdk.ts` 只有 96 行，看似很薄，但：

```ts
export { createContext } from './widget-context.ts'
```

证据：`sdk.ts:13-14`。

`widget-context.ts` 有 568 行，包含：

- 平台检测（`detectPlatform`，`widget-context.ts:214-221`）
- Web storage/fetch/geolocation/clipboard/fullscreen 实现
- Native JSBridge、pending Map、超时
- `createContext` 工厂

这意味着 **SDK 文件与 Runtime 实现耦合**：第三方如果依赖 SDK，就会把宿主运行时一起打包/感知。

### 2.2 SDK 是否只包含开发者需要的接口

不是完全。

开发者需要：

- `WidgetCardConfig`
- `WidgetUpdateDetail`
- `emitWidgetUpdate`
- `WidgetManifest`
- 可选的 `WidgetContext` 类型

开发者不需要：

- `createContext`
- `detectPlatform`
- `localStorage` / `fetch` / `navigator` 具体实现
- Native bridge 的全局 `pending`

**建议方向（仅规划，不实施）：** SDK 只保留类型与事件辅助；`createContext`/Adapter 移到 Runtime 包。

### 2.3 Runtime 是否负责加载、卸载、错误隔离、权限管理

当前 `LitWidgetCell` 负责加载/简单错误兜底，但不负责：

- 卸载清理
- 权限管理
- 资源配额
- 错误隔离（共享 JS 环境）
- 动态注册
- 版本迁移

**结论：Runtime 职责不完整，且与 Vue 组件耦合。**

## 3. 第三方组件安全隔离逐项检查

目标要求的所有能力：

| 能力 | 当前 | 证据/说明 |
| --- | --- | --- |
| 独立 iframe Sandbox | **仅 Studio 预览有** | `WidgetStudioView.vue:498-503`，`sandbox="allow-scripts"` |
| 独立 Origin | **无** | 预览 iframe 为 `srcdoc`，Origin 为 opaque/null；运行时无 iframe |
| postMessage 通信协议 | **仅 Studio 预览日志** | `WidgetStudioView.vue:143-157, 195-201`；无组件能力协议 |
| 消息来源校验 | **Studio 有**（`event.source === frame.contentWindow`） | `WidgetStudioView.vue:199-200` |
| 协议版本校验 | **无** | 无 `protocolVersion` |
| 消息 Schema 校验 | **无** | 只检查 `__alsoStudio/level/message` |
| requestId | **无**（Studio 日志无 requestId） | — |
| 消息大小/频率限制 | **无** | 只截断 message 到 300 字符（`WidgetStudioView.vue:201`） |
| Capability Broker | **无** | Context 直接暴露实现 |
| 组件权限校验 | **无** | Manifest `permissions` 不参与运行时 |
| 用户授权机制 | **无** | 无授权 UI/记录 |
| API 服务端二次权限校验 | **无**（Widget API 只有作者归属） | `router.py:109-117` |

### 3.1 Shadow DOM 不是 JS 安全沙箱

当前官方组件使用 Lit + Shadow DOM。Shadow DOM 只能隔离：

- DOM 树
- CSS 作用域

不能隔离：

- JavaScript 全局对象（`window`、`document`、`localStorage`、`fetch`）
- 同源 Cookie / Token / 主应用内存
- 原型链、事件、定时器、网络

因此第三方组件如果直接通过 Vue 动态 `import()` 进入主应用，就拥有与宿主相同的 JS 权限。**不能把 Shadow DOM 当成安全边界。**

### 3.2 不建议第三方直接 Vue 动态 import 进入可信环境

原因：

1. 第三方脚本可读取主应用内存中的登录态、token、用户配置。
2. 可调用任意 `fetch`，绕过 Context。
3. 可污染全局原型、事件、DOM。
4. 可使主应用崩溃/卡死。
5. 可伪造 `widget-update` 更新其他卡片。

**正确方向：独立 iframe + 独立 Origin + postMessage + Capability Broker；第三方不能直接进入主应用 JS 环境。**

## 4. Manifest 与组件发布差距

### 4.1 当前 Manifest

`sdk.ts:43-58` 与 `backend/router.py:81-102`：

```text
slug, name, description, version, tag, defaultSize, permissions, author
```

### 4.2 目标字段差距

| 字段 | 当前 | 优先级 | 说明 |
| --- | --- | --- | --- |
| publisher / namespace | 无 | P1 | 需要稳定发布者身份，防冒名 |
| widget slug | 有 | — | 作者内唯一 |
| SemVer version | 无（整数递增） | P1 | 兼容范围、预发布、回滚 |
| SDK 兼容版本 | 无 | P1 | 宿主升级后能否运行 |
| entry | 无 | P1 | 脚本入口/资源清单 |
| permissions | 有（字符串） | P1 | 需运行时授权 |
| configSchema | 无 | P1 | 配置表单/数据校验 |
| capabilities | 无 | P1 | 能力版本/范围 |
| integrity / package hash | 版本表有 `sha256`，Manifest 无，客户端不校验 | P0 | 供应链完整性 |
| author / description | 有 | — | 无签名 |
| license | 无 | P2 | 合规 |
| screenshots | 无 | P2 | 市场展示 |
| 发布状态 | 包级 `draft/published/disabled` | P1 | 无审核态 |
| 审核状态 | 无 | P0（开放前） | 无 review 流程 |

### 4.3 发布链路现状

```text
Studio 编辑
  → POST /v1/widgets 创建包
  → POST /v1/widgets/{id}/versions 上传 script + manifest
  → POST /v1/widgets/{id}/versions/{v}/publish 发布
  → GET /v1/widgets/catalog 公开目录
```

证据：`backend/src/app/widgets/router.py:133-166, 241-319`；`frontend/src/services/widgets.ts:55-122`。

缺失：

- 无审核队列/审核人/审核意见
- 无自动扫描（脚本长度/标签黑名单只做了 `<script` 简单检查，`router.py:255-256`）
- 无签名/证书
- 无版本回滚 UI（可载入历史，但发布新版本才生效）
- 无下架/禁用后的客户端处理（`disabled` 包仍在本地 card 中）
- 无包依赖/资源清单

## 5. 组件数据与权限模型差距

### 5.1 当前数据模型

| 概念 | 当前载体 | 状态 |
| --- | --- | --- |
| Widget 定义 | `widget_packages` + `manifest` | PARTIAL |
| Widget 版本 | `widget_versions` | PARTIAL |
| 用户安装记录 | 无 | NOT_IMPLEMENTED |
| 页面卡片实例 | `NavCard`（在 `nav_home/state` JSON 中） | PARTIAL |
| 实例配置 | `NavCard.data`（与业务数据混在一起） | PARTIAL |
| 用户数据 | `NavCard.data` + `localStorage`（Context storage） | PARTIAL |
| 权限声明 | Manifest `permissions` | PARTIAL（不执行） |
| 用户授权记录 | 无 | NOT_IMPLEMENTED |

### 5.2 关键结构问题

1. **没有“安装”概念。** 卡片只有 `widget: WidgetKind`，没有 `packageId/version/publisher`。第三方无法表达“我安装的是哪个包”。
2. **没有“实例配置”与“实例数据”的分离。** `data` 同时承载用户配置（天气城市）和业务数据（note 列表），没有 schema。
3. **权限声明与执行分离。** `permissions` 只写进 Manifest 和 Studio 表单（`WidgetStudioView.vue:537`），没有运行时校验。
4. **没有授权记录。** 用户无法查看/撤销某组件对定位/剪贴板/网络的授权。
5. **没有服务端二次校验。** Widget API 只校验作者归属，不校验调用者权限（`router.py:109-117`）。

## 6. 多端复用评估

目标平台：Web、Chrome/Edge 扩展、iOS、Android、Harmony、Electron/Tauri。

### 6.1 可直接复用

| 能力 | 复用性 | 说明 |
| --- | --- | --- |
| Lit Web Components | **高** | 纯 Web Component，适合 WebView/浏览器 |
| `WidgetCardConfig` / `WidgetUpdateDetail` 类型 | **高** | 与框架无关 |
| Manifest 数据结构 | **中** | 需扩展字段 |
| `WidgetContext` 接口形状 | **中** | 可序列化，适合桥接 |
| 内置 12 个组件的 UI | **中** | 依赖宿主 CSS 变量与 4 个宿主模块 |

### 6.2 需要 Adapter

| 能力 | Web | 扩展 | iOS/Android/Harmony | Electron/Tauri |
| --- | --- | --- | --- | --- |
| Storage | localStorage | 扩展 storage API 或复用网站 | 原生持久化 | 文件/本地存储 |
| HTTP | fetch | 扩展 background fetch | 原生网络 | 主进程/HTTP 客户端 |
| Location | navigator.geolocation | 扩展权限/网站定位 | 原生定位权限 | OS 定位 |
| Clipboard | navigator.clipboard | 扩展 clipboard API | 原生剪贴板 | OS 剪贴板 |
| Fullscreen | 页面/元素 | 扩展窗口 | 原生窗口 | 窗口全屏 |
| Router | window.open | tabs.create | 原生路由/WebView | 打开窗口/浏览器 |

当前 `widget-context.ts` 已有 Web/Native 分支（`544-567`），但 Native 分支只到 JSBridge 调用，仓库内没有真实端实现。

### 6.3 必须重新实现

| 能力 | 原因 |
| --- | --- |
| 原生壳与桥 | 无 iOS/Android/Harmony/Electron/Tauri 工程 |
| 扩展 background / manifest | 无扩展工程 |
| 移动端 UI 适配 | Lit 组件按桌面卡片尺寸设计，未验证触摸/小屏 |
| 原生权限模型 | 与 Web 权限不同 |
| 离线包管理 | 无本地包缓存/更新机制 |

### 6.4 Lit Web Components 是否适合作为 Web UI 统一技术

**适合作为 Web UI 层。**

优点：

- 框架无关，可在 Vue 宿主中挂载。
- Shadow DOM 隔离 CSS，适合组件化。
- 自定义元素可直接被模板渲染。

限制：

- **不提供 JS 安全隔离**，不能替代 iframe。
- 需要浏览器支持 Custom Elements（现代浏览器均支持）。
- 在原生 WebView 中可用，但需要桥接 Context。
- 不适合承载不可信第三方代码；第三方应放在 iframe 中，iframe 内可用 Lit。

### 6.5 哪些能力依赖 WebView

- Storage/HTTP/Location/Clipboard/Fullscreen/Router 的 Web 实现依赖浏览器 API。
- 在 iOS/Android/Harmony 中，这些能力需要 WebView + JSBridge。
- Electron/Tauri 可使用 WebView + preload/command。
- 浏览器扩展的页面环境仍是 WebView/浏览器页面，但扩展 API 在 background/content script。

### 6.6 浏览器扩展 Manifest V3 远程代码执行限制

Manifest V3 的关键约束：

- 扩展包内不能执行远程托管代码；`unsafe-eval` / 远程脚本执行被限制。
- 不能把远程 JS 下载后在扩展页面 `eval`/`new Function` 执行。
- 远程资源只能作为数据，不能作为可执行代码（除非在 sandbox iframe 等受限环境，但仍受 CSP 约束）。

当前 Widget 设计是“云端存脚本文本，本地 registry 加载本地构建产物”（`LitWidgetCell.vue:74-77`），这与 MV3 的“包内代码”一致；但**如果未来做“远程安装第三方组件”，不能直接在扩展页面执行远程脚本**。

### 6.7 New Tab 扩展建议

如果浏览器扩展只是接管 New Tab 并打开 `go.openaim.cn`：

- **优先复用现有网站**，不要复制一套 Widget Runtime。
- 扩展只负责 `chrome.tabs.create({ url: 'https://go.openaim.cn' })` 或 `chrome_url_overrides.newtab` 指向一个跳转页。
- 这样 Widget 运行在网站环境中，避免 MV3 远程代码限制、双份 Registry、双份权限模型。
- 若未来要离线/本地组件，再考虑扩展内置包 + 受限 sandbox。

## 7. 平台差距矩阵（P0-D 核心）

| 能力 | 当前成熟度 | 开放第三方前必须补齐 |
| --- | --- | --- |
| 官方组件运行 | 高 | 统一生命周期/版本迁移 |
| 第三方发布 | 中（有 API） | 审核/签名/兼容性 |
| 第三方安装 | 无 | 安装记录、包下载、校验、本地缓存 |
| 第三方运行 | 无 | iframe Origin + postMessage + Broker |
| 权限 | 弱 | Manifest 权限 + 用户授权 + 运行时校验 + 服务端二次校验 |
| 数据隔离 | 弱 | 实例命名空间、schema、配额 |
| 多端 | 设计层 | 真实壳/桥/权限/UI 验收 |
| 扩展 | 无 | 复用网站或独立受限 Runtime |
| 市场 | 目录展示 | 安装、更新、卸载、评分、举报 |

## 8. 是否适合开放第三方组件 / 扩展 / App 复用

### 8.1 是否适合开放第三方组件

**不适合（当前）。**

必须至少完成：

1. 独立 iframe + 独立 Origin + postMessage 协议
2. Capability Broker + 权限模型 + 用户授权
3. 动态安装/注册/卸载 + 包完整性校验
4. 统一实例身份与更新协议
5. 审核/发布/回滚/下架
6. 运行时错误隔离与资源限制

### 8.2 是否适合扩展为浏览器扩展

**适合“New Tab 跳转网站”的轻量扩展；不适合在扩展内重建 Widget Runtime。**

原因：

- 现有网站已经是完整宿主。
- MV3 限制远程代码执行。
- 复制 Runtime 会带来双份版本/权限/同步逻辑。

### 8.3 是否适合未来 App 复用

**有潜力，但当前只是接口雏形。**

可复用：Lit 组件 UI、Context 接口、Manifest 数据。
需补齐：真实原生桥、权限、离线包、生命周期、移动 UI。

## 9. P0-D 结论

- SDK/Runtime 未分离，SDK 仍携带宿主 Context 实现。
- 第三方安全隔离 **只有 Studio 预览 iframe**，运行时完全没有。
- Manifest 只是发布表单，不是平台契约。
- 数据模型缺“安装/授权/实例配置”。
- 多端只有接口，没有壳。
- 浏览器扩展应优先复用网站，不应复制 Runtime。

**P0-D 状态：COMPLETE（审计交付，等待人工验收）。**
