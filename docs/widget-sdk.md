# Also Widget SDK 与开发规范

> **第一次做组件、不熟悉代码？先看 [`零基础小组件开发指南`](./widget-beginner-guide.md)。**  
> 那篇从“打开 Studio、复制模板、改文字、点发布”开始，不需要本地开发环境。
>
> **想让大模型直接写 `.widget`？用 [`给大模型的小组件生成提示词`](./widget-llm-prompt.md)，Studio 底部也有「复制 AI 提示词」按钮。**

本文面向三类读者：

- **平台开发者**：在 `frontend/src/widgets/` 里维护系统内置组件；
- **第三方开发者**：开发一个可发布、可版本化、可被导航页加载的小组件；
- **维护者**：理解版本降级、权限边界与 Widget Studio 的发布链路。

当前组件分层：

| 层 | 组件 | 源码位置 | 加载方式 |
| --- | --- | --- | --- |
| 系统内置 | 时钟、下班倒计时、天气预报 | 前端 Registry | 随前端构建 |
| 系统动态 | 热搜、备忘录、纪念日、文件夹、待办、AI 工具箱、每日一言、全屏时钟、数字大写 | 后端数据库 `widget_versions.script / compiled` | `/v1/widgets/system/` + `/runtime/` 读取预编译函数体 |
| 社区动态 | 用户通过 Studio 发布并设为 public 的组件 | 后端数据库 `widget_versions.script / compiled` | `/v1/widgets/catalog/` + `/runtime/` 优先读取预编译函数体 |

系统动态与社区动态卡片都只保存 `packageId + version + 配置`，不保存源码。

### 动态组件运行原理

```
卡片(JSON)
  └─ community: { packageId, version, tag, permissions, ... }
       ↓ LitWidgetCell.reload()
  ensureCommunityWidget(ref)
       ├─ 命中已安装缓存 → 直接复用 runtime
       ├─ GET /v1/widgets/{id}/versions/{version}/runtime/（公开版本 immutable 缓存）
       ├─ 有 compiled → 直接执行预编译函数体，不加载编译器
       ├─ 无 compiled → 回退 GET .../script/，首次编译时才 import('./compiler.ts')  ← 独立 chunk，不进入导航首屏
       │     └─ compileWidgetSfc(source, { format: 'function' })
       ├─ new Function('createWidgetComponent', 'tag', code)(createWidgetComponent, tag)
       ├─ customElements.define(安装级唯一 tag, LitElement 子类)
       └─ LitWidgetCell 挂载 <also-community-...>，注入 context/config
```

运行时的职责只做四件事：

1. **注册**：同一个 `packageId@version` 只编译一次，同一 tag 只 define 一次；同包多版本用 tag 后缀共存。
2. **驱动**：`.widget` 的 `state` 被轻量 Proxy 包一层，赋值后调用 `requestUpdate()`；模板渲染函数在组件定义时只 `new Function` 一次，不再每个实例重复编译。
3. **求值**：`computed` 在一次 render 内缓存，模板多次引用同一 computed 不会重复计算；模板通过 `with(__ctx)` 读取 state/props/computed/methods。
4. **回传**：组件调用 `emitUpdate` 发出带 `instanceId/cardId/widgetId/version` 的 `widget-update`；Host 校验来源后按 `merge/replace/remove` 合并，再持久化卡片 `data`。

当前拆包结果：动态运行时公共 chunk 约 25 KB（gzip 约 9.6 KB），Vue SFC 编译器单独成 chunk（约 636 KB，gzip 约 200 KB），只在真正需要编译社区/系统动态组件时下载；不再随导航页首屏加载。入口 `index` chunk 约 601 KB（gzip 约 162 KB），TDesign 从全量插件注册改为 32 个实际使用组件按需注册，JS 入口从约 1,330 KB 降到 601 KB，TDesign CSS 从约 482 KB 降到约 300 KB；各业务页面与 Widget Studio 仍按路由动态加载。

> 安全边界：浏览器内 `new Function` 不是沙箱，动态组件仍拥有当前页面权限。现阶段用「社区组件点击预览后才执行」和发布审核降低风险；若未来要运行不可信第三方代码，应迁移到独立 iframe/Worker + 消息桥，而不是继续扩展字符串过滤。

---

## 1. 设计原则

小组件不是 Vue 组件，而是 **框架无关的 Web Component**（Lit 3 只是推荐实现方式，React/Vue/Svelte 或原生 DOM 都可以产出）。

四条硬约束：

1. **宿主能力全部通过 `WidgetContext` 注入**。组件内部禁止直接访问 `localStorage`、`fetch`、`navigator.geolocation` 等浏览器能力。这样同一份组件可以跑在 Web / Electron / Tauri / 鸿蒙 / iOS / Android。**唯一例外是元素级全屏**：组件可以对自身宿主调用 `requestFullscreen()` 并监听 `fullscreenchange`，但不允许对 `document.documentElement` 调用，否则会把整个网页带进全屏。
2. **组件不负责占格**。根节点只写 `width:100%; height:100%`，不要写 `grid-column: span 2`。占格由宿主的 CSS Grid（`card.w` / `card.h`）决定。
3. **数据修改通过 `widget-update` 回传**。组件不直接改云端，宿主负责合并数据、保存、同步与冲突处理。
4. **云端只存版本号 + 业务数据，不存脚本 URL**。运行时按本地注册表选择精确版本或降级版本，绝不为“云端要求更高版本”去任意远程加载脚本。

---

## 2. 目录与产物

当前 SDK 随主仓库发布，入口是：

```ts
import {
  defineWidget, emitWidgetUpdate, widgetData,
  type WidgetCardConfig, type WidgetContext,
} from '@/widgets/sdk.ts'
```

未来拆成独立 npm 包时（例如 `@alsoapp/widget-sdk`），API 保持不变；本文所有示例可直接迁移。

一个可发布的小组件由三部分组成：

| 部分 | 说明 |
| --- | --- |
| manifest | slug、名称、版本号、自定义元素 tag、默认占格、能力声明 |
| script | **已经构建好的自包含 ESM 或 IIFE/JS**，浏览器直接执行，无裸模块 import |
| data schema | 组件持久化到卡片 `data` 里的业务字段；升级时保持向后兼容 |

> Studio 不做服务端编译。TS/JSX、npm 依赖、CSS 预处理器都必须在本地构建完成后再上传。

---

## 3. 最小实现

### 3.1 manifest

```json
{
  "slug": "my-weather",
  "name": "我的天气",
  "version": 1,
  "tag": "also-my-weather",
  "description": "显示当前天气",
  "defaultSize": "medium",
  "permissions": ["location", "http", "storage"],
  "author": "your-name"
}
```

字段规则：

- `slug`：小写字母/数字/连字符，3~64 位，首尾不能是连字符；同一作者下唯一。
- `tag`：必须是包含连字符的自定义元素名（`^[a-z][a-z0-9]*-[a-z0-9-]+$`）。不同版本如需并存，必须使用不同 tag（如 `also-my-weather-v2`）。
- `version`：**正整数**，与服务端分配一致；前端卡片的 `widgetVersion` 也是整数。
- `defaultSize`：`small`(1×1) / `medium`(2×1) / `large`(2×2)。
- `permissions`：`storage` / `http` / `location` / `router` / `clipboard` / `fullscreen` / `auth`，仅声明实际使用的项；读取登录信息必须声明 `auth`。

### 3.2 组件

```ts
const tag = 'also-my-weather'

class MyWeather extends HTMLElement {
  // 宿主通过 property 注入，不会序列化成 attribute
  context?: import('@/widgets/sdk.ts').WidgetContext
  config?: import('@/widgets/sdk.ts').WidgetCardConfig<{ city?: string }>

  connectedCallback() {
    const root = this.attachShadow({ mode: 'open' })
    root.innerHTML = `
      <style>
        :host { display:block; width:100%; height:100%; }
        .box { box-sizing:border-box; width:100%; height:100%; padding:12px;
          background:var(--widget-bg,transparent); color:var(--widget-fg,#fff);
          border-radius:var(--widget-radius,inherit); }
      </style>
      <div class="box"><span class="city"></span> <strong class="temp">--</strong></div>
    `
  }
}

if (!customElements.get(tag)) customElements.define(tag, MyWeather)
```

**根节点必须铺满**，所有内边距放在 Shadow DOM 内部容器里；否则卡片会出现“卡中卡”式空白圈。

#### 主题变量

宿主会从外层把以下 CSS 变量穿透进 Shadow DOM（有默认值，组件可按需使用）：

```css
--widget-bg
--widget-fg
--widget-muted
--widget-subtle
--widget-accent
--widget-border
--widget-button-bg
--widget-button-hover
--widget-input-bg
--widget-input-border
--widget-radius
--widget-font
```

#### 数据读取

```ts
import { widgetData } from '@/widgets/sdk.ts'

const data = widgetData(this.config)
const city = data.city ?? '深圳'
```

`config` 结构：

```ts
interface WidgetCardConfig<TData> {
  cardId: string      // 卡片实例 id，用于存储/缓存隔离
  title: string
  w: number
  h: number
  editing: boolean
  compact: boolean
  data: TData
}
```

#### 数据回传

```ts
import { emitWidgetUpdate } from '@/widgets/sdk.ts'

emitWidgetUpdate<{ city: string }>(this, 'my-weather', { city: '广州' })
```

宿主收到 `widget-update` 后：

1. 合并到卡片 `data`；
2. 走既有保存 / 本地持久化 / 云同步链路；
3. 再以新的 `config.data` 回传组件；SFC 组件通过 `onWidgetUpdate({ reason: 'data', config })` 接收，`this.data` 也已是新快照，不要假设自己持有唯一数据源。

事件必须是 `bubbles: true` 且 `composed: true`；`emitWidgetUpdate` 已处理。

---

## 4. WidgetContext 能力表

| 能力 | 方法 | 说明 |
| --- | --- | --- |
| 存储 | `context.storage.get/set/remove` | 自动按 `also.widget.<widgetId>.<key>` 命名空间隔离；Web 用 localStorage，原生走桥 |
| HTTP | `context.http.get(url, opts?)` | 统一超时/JSON 解析；原生端由宿主代发，避免混合内容与证书问题 |
| 定位 | `context.device.getLocation()` | Web：GPS → IP 定位 → 北京兜底；原生：系统定位 |
| 打开链接 | `context.router.open(url)` | 宿主决定新标签/应用内路由/系统浏览器 |
| 剪贴板 | `context.device.clipboard?.writeText(text)` | Web Clipboard API + `execCommand` 降级；原生走桥 |
| 全屏 | `context.device.fullscreen?.enter/exit/isActive()` | Web Fullscreen API；原生窗口全屏 |
| 登录信息 | `context.auth.isAuthenticated()` / `context.auth.getUser()` | 只返回展示信息 `{ sub, name, email, picture }` 或 null；manifest 必须声明 `auth`，不暴露 token |

> 如果组件需要「整块屏幕只显示自己」，例如屏保时钟，优先对**组件宿主元素**调用
> `requestFullscreen()`，不要对 `document.documentElement` 调用：前者进入浏览器全屏时
> 只会显示组件本身，后者会把整个网页（导航、侧栏）一起带进全屏。
>
> 全屏期间应在组件宿主上拦截 `wheel`（`passive:false` + `stopPropagation`），避免宿主
> 画布把滚轮当成切换分类的手势。浏览器 Fullscreen API 不可用（沙箱 iframe 等）时，
> 可降级为组件内 `<dialog>.showModal()` 并自行提供退出按钮。
>
> 只有需要原生窗口级全屏（Electron/Tauri/移动端）时，才使用 `context.device.fullscreen`。

平台嗅探由 `createContext()` 完成，组件不需要判断 Web/Electron/Tauri/鸿蒙/iOS/Android。

**权限与能力要匹配**：manifest 声明 `location` 才应调用定位；声明 `clipboard` 才应写剪贴板；声明 `auth` 才应读取登录信息。宿主可据此做权限提示或拒绝注入；未声明 `auth` 时 `getUser()` 恒为 null。

### 4.1 宿主 ↔ 组件的数据与登录态交互

**宿主 → 组件**：

- `context`（只读身份与能力）、`config`（props + 持久化 data + 布局）、`layout` 由 `LitWidgetCell` 通过 property 注入；
- 首次挂载读 `this.data`、`this.props`；模板会直接渲染这些字段；
- 卡片 data/config/layout 变化时，Host 不重建组件，只更新 property，并调用 `onWidgetUpdate({ reason, config })`；
- SFC 中 `reason` 当前为 `data` / `config` / `layout`，新数据在 `changes.config.data`，新 props 在 `changes.config.config.value`。

**组件 → 宿主**：

- `this.emitUpdate(patch)` 发出 `widget-update`；Host 校验 `widgetId/instanceId/cardId/version` 后按 `merge` 合并并持久化；
- 需要整份替换时用 `{ operation: 'replace' }`，删除字段用 `{ remove: ['key'] }`；
- 持久化完成后，Host 会把新 `config.data` 重新注入，组件随后收到 `onWidgetUpdate`，所以不要在本地缓存后拒绝接受宿主更新。

**登录信息**：

```js
async onWidgetMount() {
  const user = await this.context.auth.getUser()
  this.state.userName = user?.name || '游客'
}
```

`getUser()` 只返回 `{ sub, name, email, picture }` 或 `null`，不会返回 access token；未登录时必须提供游客态，且不要把不必要的邮箱/头像写入持久化数据。

### 4.2 原生桥协议

宿主与原生容器之间的信封：

```json
{ "id": "req-1", "method": "device.getLocation", "params": { "widgetId": "weather:card-1" } }
```

原生回调：

```js
window.__alsoBridgeResolve(id, ok, data, error)
```

已定义方法：

```
storage.get / storage.set / storage.remove
http.get
device.getLocation
router.open
device.clipboard.writeText
device.fullscreen.enter / device.fullscreen.exit
```

**不要编造未定义的方法名**。新增能力时同步更新 `widget-context.ts`、原生宿主与本文档。

---

## 5. 构建自包含产物

推荐 Vite library mode：

```ts
// vite.widget.config.ts
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: {
      entry: 'src/my-widget.ts',
      formats: ['es'],
      fileName: () => 'my-widget.js',
    },
    rollupOptions: {
      // 不 external 任何包：把 lit 等依赖一起打进去
      external: [],
    },
    minify: 'esbuild',
    target: 'es2020',
  },
})
```

产物要求：

- 单文件 ESM 或 IIFE，浏览器可直接执行；
- 不出现裸模块 `import x from 'lit'`（必须已打包）；
- 不内嵌 `<script>` 结束标签；
- 建议 < 1.5MB（服务端硬上限 1.5MB）；
- 顶层自行 `customElements.define`，且做重复注册保护。

如果使用 Lit，建议直接用 `defineWidget(tag, Ctor)`，它已经带 `customElements.get` 防重复：

```ts
import { LitElement, html } from 'lit'
import { defineWidget } from '@alsoapp/widget-sdk'

class MyWidget extends LitElement {
  static properties = { context: { attribute: false }, config: { attribute: false } }
  render() { return html`<div>hello</div>` }
}

defineWidget('also-my-widget', MyWidget)
```

---

## 6. 版本与兼容

### 6.1 版本规则

- 服务端为每次内容变化分配 `latest_version + 1`，客户端不能自选版本号；
- 同一份源码 + 同一份 manifest 不会重复生成版本：保存草稿直接复用最新草稿，点发布则把该草稿转为 `published`，接口返回 `reused: true`；
- 版本一旦发布不可修改，只能发新版本；
- 前端卡片的 `widgetVersion` 是整数；云同步只同步这个整数与 `data`，不同步脚本。

### 6.2 本地注册表与降级

`frontend/src/widgets/registry.ts` 维护 `WidgetKey -> [{version, tag, load}]`。

解析顺序：

1. 精确匹配 `requested`；
2. 没有精确版本时，降级到 `<= requested` 的最高本地版本；
3. 比本地最旧版本还低（例如回滚到已删除版本）→ 返回 `null`，宿主显示占位卡片，不白屏。

因此新增版本时：

- 保留旧版本至少一个发布周期；
- 新版本 tag 与旧版本不同（否则无法共存）；
- `data` 只增字段、不改旧字段语义；旧版本读不到新字段时必须能安全默认。

### 6.3 破坏性变更

必须同时做到：

1. 新 major 版本使用新 tag；
2. 新组件对缺失/旧结构 `data` 做默认值兜底；
3. 至少保留一个旧版本用于降级；
4. 文档写明迁移方式。

---

## 7. Widget Studio 使用流程

入口：`/widget-studio/`（导航页右上角也提供入口）。

当前主路径是 `.widget` 单文件组件：

1. 填 slug、名称、tag、默认占格、可见性、能力声明；
2. 左侧选择已有组件包，或直接编辑新草稿；
3. 在 `.widget` 源码区写 `template / script / config / manifest / style`；
4. 停止输入约 350ms 后自动编译预览（也可以点「刷新预览」强制重跑）；
5. 底部「校验」按钮可单独执行本地校验，不创建包也不上传；通过/失败会显示在按钮右侧的内联状态条（含源码/产物体积与耗时），同时写入预览日志；
6. 「保存为草稿版本」→ 本地校验并预编译通过后生成 vN，仅自己可见；内容与最新草稿完全一致时直接复用，不生成新版本；
7. 「保存并发布」→ 本地校验并预编译通过后生成 vN 并标记 published；源码和 manifest 都没变时不会重复生成版本；
8. 左侧版本列表可「载入」历史源码、「发布」草稿版本；
9. 可见性改为 `public` 后，组件包进入公开目录（`GET /v1/widgets/catalog/`）；
10. 右上角可切换亮色/暗色主题，首次进入默认亮色；预览区与新插入的脚手架会跟随主题；
11. 不会写 `.widget` 时，点底部「复制 AI 提示词」，把完整规范、当前 slug/tag 和源码复制给大模型，让模型只返回一个 `.widget` 代码块，再粘回 Studio 校验。提示词文档见 [widget-llm-prompt.md](./widget-llm-prompt.md)。

发布给别人用：

- Studio 在「保存为草稿 / 保存并发布」时先在本地完成校验：slug/name/tag、源码 1.5MB 与编译产物 2MB 上限、全部编译器 issue、产物 `new Function` 语法解析；全部通过后才生成 `format: 'function'` 的函数体，源码与编译产物一起上传。后端只校验大小与归属，不执行代码。
- 已有版本点「发布」时也会重新下载该版本源码并在本地编译校验；没有 `compiled` 的旧草稿通过后补交产物，非 `.widget` 的历史 ESM/JS 会被阻止，避免把无法预编译的版本发布出去。
- `public + published` 后会出现在「组件中心 → 添加小组件 → 社区已发布」。
- 社区卡片和内置组件一样使用「添加」按钮；添加时只把组件包 `packageId`、`version`、名称/尺寸等配置写入画布卡片，**不把源码或编译产物写入 localStorage 或云端 JSON**。
- 画布渲染该卡片时，`community-runtime.ts` 按 `packageId + version` 调用 `GET /v1/widgets/{id}/versions/{version}/runtime/`；有预编译产物就直接 `new Function` 执行，不再下载或运行 Vue 编译器。
- 旧版本或历史草稿没有 `compiled` 时，`/runtime/` 自动回退返回 `.widget` 源码，前端才按需动态引入编译器现场编译；「发布」旧草稿时 Studio 也会先补编译并回填后端。
- 预编译与源码现场编译共用 `X-Widget-Source-SHA256` 生成安装级 tag，同一版本在两种加载路径下不会注册成两个 Web Component。
- 内置组件不受影响，仍直接走 Registry。历史卡片如果曾内嵌 `community.source`，加载时会被自动剥离并回写无源码版本。

仓库内置示例：`frontend/src/widget-studio/examples/clock.widget`、`todo.widget`，可直接点 Studio 顶部「示例 · 时钟 / 示例 · 待办」载入。

历史自包含 ESM/JS 组件包仍保留 iframe 沙箱预览；`.widget` 预览在 Studio 宿主编译运行，带 `import` 的源文件会提示改走真实 Host 页面。

公开目录会出现在导航页「添加小组件」中：支持按名称、简介、作者、slug、tag 搜索。
目录只返回组件元数据，不返回脚本。

历史 raw 脚本预览安全边界：

```html
<iframe sandbox="allow-scripts" referrerpolicy="no-referrer">
```

- 没有 `allow-same-origin`：用户脚本拿到的是不透明源，读不到本站 Cookie/localStorage/父页面 DOM；
- 没有 `allow-top-navigation`：不能导航主页面；
- 父页面只接受来自预览窗口的 `postMessage`，且限制消息形状与长度。

发布安全边界：

- 服务端只校验形状、大小、归属，**不执行、不编译、不渲染**用户脚本；编译由发布端浏览器完成，后端只存档函数体；
- 草稿脚本只有作者可读；匿名只能读 `published + public` 的已发布版本；
- 源码与编译产物分别按 sha256 记录，下载响应带 `X-Widget-SHA256` / `X-Widget-Source-SHA256`；
- 公开脚本使用 `Cache-Control: immutable`，版本内容不可变；编译产物上限 2 MB。

---

## 8. 后端 API

统一前缀 `/v1`，身份来自 `Authorization: Bearer <token>` 与 `X-User-Sub`（与门户一致）。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/v1/widgets/` | 我的组件包列表 |
| POST | `/v1/widgets/` | 新建草稿包 |
| GET | `/v1/widgets/catalog/` | 公开目录（不含脚本、不含系统包） |
| GET | `/v1/widgets/system/` | 系统动态组件清单（不含脚本） |
| GET | `/v1/widgets/{id}/` | 我的包详情 + 版本列表 |
| PATCH | `/v1/widgets/{id}/` | 改名/简介/可见性/状态 |
| DELETE | `/v1/widgets/{id}/` | 删除包与全部版本 |
| POST | `/v1/widgets/{id}/versions/` | 上传版本（`manifest` + `script` + 可选 `compiled` + `publish`）；内容未变返回 `reused: true` 不建新版本 |
| POST | `/v1/widgets/{id}/versions/{version}/publish/` | 发布指定版本（可补交 `compiled`；已有不同产物返回 `409 COMPILED_CONFLICT`） |
| GET | `/v1/widgets/{id}/versions/{version}/script/` | 读取源码（作者或公开已发布） |
| GET | `/v1/widgets/{id}/versions/{version}/runtime/` | 读取运行时产物：有 `compiled` 返回函数体，否则回退源码 |

所有接口采用 Django 风格，路径以 `/` 结尾；不要省略末尾斜杠。

数据模型：

- `widget_packages`：`slug`、`name`、`author_sub`、`visibility`、`status`、`latest_version`、`manifest`；
- `widget_versions`：`widget_id`、`version`、`manifest`、`script`、`sha256`、`size`、`status`、`published_at`；
- 唯一约束：`(author_sub, slug)`、`(widget_id, version)`。

系统动态组件由 `backend/src/app/widgets/seed.py` 在启动时幂等写入数据库：

```bash
# 官方 .widget 源码有改动时，先重新生成系统种子
python backend/scripts/build_system_widgets.py
```

种子源码或预编译产物变化会自动发布新版本。生成脚本会调用 Node 预编译 9 个系统组件，把 `compiled` 一并写入 `system_widgets.json`；启动时 `seed_system_widgets()` 会幂等补齐 `compiled` 相关列。`system-*` 包使用内部作者 `also-system`，不会出现在「我的组件」或社区公开目录。

---

## 9. 开发检查清单

发布前逐项确认：

- [ ] 根节点 `width/height:100%`，没有写 `grid-column/grid-row`；
- [ ] 没有直接访问 `localStorage/fetch/navigator.geolocation/document`；
- [ ] manifest 的 `tag` 与代码里的 `customElements.define` 完全一致；
- [ ] 脚本自包含，无裸模块 import；
- [ ] 数据变更通过 `widget-update`，并处理 `config.data` 被宿主更新的情况；
- [ ] 1×1 / 2×1 / 2×2 三种占格都不溢出、不裁切关键内容；
- [ ] 旧数据缺失字段时有默认值；
- [ ] 新版本使用新 tag，旧版本仍保留；
- [ ] 已检查 Studio 预览日志无错误。

---

## 10. 常见问题

**Q：组件白屏，但 Studio 预览正常？**
检查 manifest `tag` 与代码注册 tag 是否一致；检查发布脚本是否真的包含 `customElements.define`；检查版本号是否高于本地注册表导致降级。

**Q：能直接 import npm 包吗？**
Studio 与运行时都不做依赖解析。先在本地打包成自包含产物再上传。

**Q：能不能让组件直接请求自己的后端？**
必须走 `context.http.get`。直接 `fetch` 会在原生容器里失败，也会破坏统一超时与安全策略。

**Q：云端能不能存脚本 URL？**
不能。云端只存版本号与数据；脚本必须进入本地产物或受控发布包，避免远程任意代码加载。

**Q：为什么组件不能自己写 `localStorage`？**
原生容器、隐私模式、多账号、多实例都会让直写行为不一致。`context.storage` 会自动加 widget/card 命名空间并映射到各端实现。
