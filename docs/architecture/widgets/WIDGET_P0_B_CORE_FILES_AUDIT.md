# WIDGET P0-B：三个核心文件专项审计

- 审计对象：`frontend/src/widgets/sdk.ts`、`widget-context.ts`、`registry.ts`
- 审计日期：2026-12-03
- 基线：`main@8206db0` + 当前未提交工作树
- 方法：逐行阅读 + 调用关系追踪 + 静态映射核对；不改代码
- 状态定义：COMPLETE / PARTIAL / NOT_IMPLEMENTED / UNKNOWN

## 0. 总评

| 文件 | 行数 | 当前角色 | 评价 |
| --- | ---: | --- | --- |
| `sdk.ts` | 96 | 组件开发者类型 + 事件/注册/数据小工具 | **PARTIAL**：接口小但不安全，Manifest 不足以支撑发布平台 |
| `widget-context.ts` | 568 | 宿主能力契约 + Web/Native 适配 + JSBridge | **PARTIAL**：接口统一，但权限、隔离、HTTP 约束、原生降级均不完整 |
| `registry.ts` | 91 | 12 个内置组件的静态版本表 | **PARTIAL**：版本选择函数可用，但只服务内置组件，不是市场注册表 |

**关键判断：三个文件共同构成“官方组件运行时”的基础，但没有任何一个文件单独具备“可开放第三方平台”的完整职责。`registry.ts` 不能等同于未来组件市场注册表。**

---

## 1. `sdk.ts` 专项审计

文件：`frontend/src/widgets/sdk.ts`

### 1.1 实际导出

```ts
export type { WidgetContext, WidgetGeoPoint, WidgetGeoPoint as GeoPoint } from './widget-context.ts'
export { createContext } from './widget-context.ts'
export interface WidgetCardConfig<TData>
export interface WidgetUpdateDetail<TData>
export interface WidgetManifest
export function emitWidgetUpdate()
export function defineWidget()
export function widgetData()
export function widgetId()
```

证据：`sdk.ts:13-14, 17-58, 60-95`。

重要问题：`sdk.ts:14` **重新导出 `createContext`**。这让 SDK 依赖整份宿主运行时（`widget-context.ts`，568 行，包含平台检测、localStorage、fetch、navigator、JSBridge）。如果未来把 SDK 独立发给第三方，SDK 会把宿主能力实现一起带过去，SDK/Runtime 边界不成立。

### 1.2 `WidgetManifest` 是否足以描述可发布组件

当前字段：`slug/name/description/version/tag/defaultSize/permissions/author`（`sdk.ts:43-58`）。

与 P0-D 目标清单对照：

| 目标字段 | 当前 | 说明 |
| --- | --- | --- |
| publisher / namespace | 无 | 只有 `author` 字符串，无稳定发布者身份 |
| widget slug | 有 | `slug` |
| SemVer version | 无 | 只有整数 `version`，服务端递增 |
| SDK 兼容版本 | 无 | 无法判断组件能否运行在当前宿主 SDK |
| entry | 无 | 服务端只存脚本文本，无入口声明 |
| permissions | 有，但仅类型/字符串 | 无运行时授权执行 |
| configSchema | 无 | 宿主无法生成配置表单或校验数据 |
| capabilities | 无 | 与 permissions 混在一起，无能力版本/范围 |
| integrity / package hash | 无（版本表有 `sha256`，Manifest 无） | 客户端下载不校验 |
| author / description | 有 | 字符串，无签名 |
| license | 无 | 无法合规分发 |
| screenshots | 无 | 市场展示只有文字/首字图标 |
| 发布状态/审核状态 | 无 | Manifest 里没有审核态 |

**结论：不足以描述一个可发布、可审核、可安装、可回滚的组件。** 当前 Manifest 只是“发布表单字段”，不是平台契约。

### 1.3 `WidgetCardConfig` 是否区分组件定义与实例

`WidgetCardConfig` 包含 `cardId/title/w/h/editing/compact/data`（`sdk.ts:17-31`）。

- **实例信息：PARTIAL**。`cardId` 是实例身份，`data` 是实例数据；但没有 `widgetKey`、`version`、`instanceId`、`permissions`、`config` 的明确分层。
- **定义信息：缺失**。组件定义（slug/tag/version/SDK 兼容）不在配置里，组件只能通过自身代码常量知道“我是谁”。
- 因此同一个组件包如果同时存在多个版本或多个实例，配置对象无法自描述。

### 1.4 `WidgetUpdateDetail` 是否有明确实例身份

当前只有：

```ts
interface WidgetUpdateDetail<TData> {
  widget: string
  data: Partial<TData>
}
```

证据：`sdk.ts:34-37`。

没有 `cardId`、`version`、`slug`、`schemaVersion`、`requestId`、`nonce`、`source`。`LitWidgetCell.onWidgetUpdate` 也没有验证 `detail.widget` 与当前 `card.widget` 是否一致（`LitWidgetCell.vue:139-152`）。它依赖“事件只从当前子树冒泡上来”，而不是协议身份。

### 1.5 `widget-update` 是否存在身份伪造/跨实例更新风险

**当前官方组件：低概率但协议无防护。**
**未来第三方：P0 风险。**

原因：

1. 事件 `bubbles: true, composed: true`（`sdk.ts:66-70`），可以穿过 Shadow DOM 冒泡。
2. 宿主监听在 `LitWidgetCell` 根元素（`LitWidgetCell.vue:160-220` 各分支的 `@widget-update`）。
3. 如果组件 A 内部嵌套了组件 B（或恶意组件伪造事件），B 的 `widget-update` 会冒泡到 A 的宿主监听，A 可能把 B 的数据写进 A 的卡片。
4. `detail.widget` 没有与 `card.widget` 比对，`detail` 也没有 `cardId`。宿主无法确认“这是本卡片发出的更新”。

当前 12 个官方组件没有互相嵌套，所以现有页面没有已证实的跨实例污染；但协议本身没有防线。第三方开放前必须增加实例身份校验。

### 1.6 更新数据浅合并还是深合并

宿主侧：

```ts
emit('update-data', { ...data.value, ...detail.data }) // LitWidgetCell.vue:151
```

这是 **顶层浅合并**。weather 例外：保留 `city`，只替换 `cached`（`LitWidgetCell.vue:142-149`）。

后果：

- 组件回传 `{ nested: { a: 1 } }` 会整体替换 `nested`，不会保留原 `b`。
- `Partial<T>` 类型让调用方以为可以只传部分字段，但运行时语义是“顶层字段替换”。
- 没有 `undefined` 删除语义、数组策略、深合并开关或 schema 校验。

### 1.7 `defineWidget()` 是否会造成重复注册/版本更新问题

实现：

```ts
if (customElements.get(tag)) return false
customElements.define(tag, ctor)
return true
```

证据：`sdk.ts:77-81`。

问题：

- 返回 `false` 而不是抛错/警告，调用方通常忽略返回值（12 个组件均直接 `defineWidget(...)`，例如 `also-note.ts:88`）。
- 同一 tag 的第二个版本会被静默丢弃，页面继续使用旧定义。
- 没有版本替换、热更新、旧实例卸载。
- 多版本必须使用不同 tag，这一点只写在 `registry.ts:13-14` 与 `docs/widget-sdk.md`，代码不强制。
- 后端 `_normalize_manifest` 只校验 tag 格式，不校验同一包不同版本 tag 唯一（`backend/src/app/widgets/router.py:81-102`）。

### 1.8 `widgetData()` 默认数据与类型一致性

```ts
return (config?.data ?? {}) as TData
```

证据：`sdk.ts:84-88`。

- 无配置时返回 `{}`，但类型断言为 `TData`；调用方可以写 `widgetData(config).notes ?? []`，表面上安全。
- 如果 `TData` 含必填字段，`{}` 不是合法值；类型系统被绕过。
- 没有默认数据工厂，没有 schema 校验，没有版本迁移。
- 初始化数据在 `defaults.ts` 的 `initialWidgetData()`，但 `widgetData()` 不知道它，二者没有类型绑定。

### 1.9 `widgetId()` 是否适合承担持久化身份

```ts
return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
```

证据：`sdk.ts:90-95`。

- 这是 **业务条目 id 生成器**（note id、todo id），不是卡片身份。
- 8 位截断 UUID 有碰撞可能，虽然低；更适合会话内条目。
- 持久化卡片身份由 `card.id` 承担（`types.ts:203-216`），Context 隔离键由 `kind:card.id` 承担（`LitWidgetCell.vue:93`）。
- `widgetId()` 与 `context.widgetId` 同名不同义，容易让第三方开发者误用为持久化身份。

### 1.10 `widgetId` / `cardId` / `slug` / `tag` 职责矩阵

| 名称 | 当前职责 | 是否持久化 | 是否唯一 | 问题 |
| --- | --- | --- | --- | --- |
| `widgetId()` | 生成 note/todo 条目 id | 随 `data` 持久化 | 概率唯一 | 名字像组件/卡片 id，易混淆 |
| `context.widgetId` | Storage 命名空间，`kind:card.id` | 间接（由 card 推出） | 页面内唯一 | 不是持久化身份，重建会变 |
| `card.id` | 卡片实例持久化身份 | 是 | 页面内唯一 | 没有版本/包信息 |
| `slug` | 发布包 URL 标识 | 是（后端） | 作者内唯一 | 不进 `NavCard` |
| `tag` | Custom Element 名 | 否（静态注册表） | 全局唯一 | 多版本需人工保证不同 tag |

**结论：四者没有统一的 `WidgetInstance` 模型，职责靠约定维持。**

---

## 2. `widget-context.ts` 专项审计

文件：`frontend/src/widgets/widget-context.ts`

### 2.1 Context 是否是组件与宿主之间唯一能力接口

**接口层：是。**
**执行层：不是。**

`WidgetContext` 定义 `widgetId/platform/storage/http/device/router`（`widget-context.ts:76-83`），组件类型上只能通过这些能力。但：

- 官方组件 `also-folder.ts:6`、`also-offwork.ts:6-7`、`also-numcn.ts:6` 直接 import 宿主业务模块。
- `also-bigclock.ts` 直接使用 `document.fullscreenElement` / `requestFullscreen`（90、100、185-187、214）。
- Context 不是 JS 沙箱；组件仍可直接访问 `window`、`document`、`localStorage`、`fetch`。类型约束不是运行时约束。

**结论：Context 是“官方组件的推荐接口”，不是“第三方组件的强制边界”。**

### 2.2 Storage 是否实现实例隔离

Web：

```ts
`also.widget.${encodeURIComponent(widgetId)}.${key}`
```

证据：`widget-context.ts:230-233`。

- 按 `widgetId` 前缀隔离；当前 `widgetId = kind:cardId`，所以两个同类卡片不共享 key。
- 但 `widgetId` 由 `LitWidgetCell` 生成，不是持久化身份；如果卡片重建或 id 变更，旧 storage 残留。
- 没有版本维度：同一卡片升级版本后仍读同一 Storage key，旧 schema 数据可能被新版本误读。
- 没有配额、清理、TTL、命名空间迁移。
- 原生 Storage `set` 失败时回退内存并正常 `resolve`（`widget-context.ts:420-426`），组件会误以为持久化成功。

### 2.3 HTTP 是否存在任意 URL 请求风险

是。

- 接口只接受任意 `url`（`widget-context.ts:47-49`）。
- Web 实现直接 `fetch(url)`（`widget-context.ts:274-283`）。
- 只有 `AbortController` 超时（默认 6000ms），没有域名白名单、协议限制、响应大小、Content-Type、重定向策略、请求频率、凭据策略。
- `options.headers` 由组件任意传入（`widget-context.ts:40, 278`）。
- Native 通过 `callNative('http.get', { url, ... })`（`widget-context.ts:440-453`），是否限制完全取决于原生壳；仓库内没有原生实现证据。

**当前官方组件使用固定可信 URL；但一旦第三方组件进入同一 Context，这就是任意出站请求与数据外传通道。**

### 2.4 HTTP 是否具备白名单、超时、响应大小、频率限制

| 约束 | 状态 | 证据 |
| --- | --- | --- |
| 超时 | **有**（Web 默认 6s，Native 传 timeout） | `widget-context.ts:274-283, 442-447` |
| 域名白名单 | **无** | 无 URL 校验 |
| 协议限制 | **无** | 任意字符串传给 fetch |
| 响应大小限制 | **无** | `response.json()` 无上限 |
| Content-Type 校验 | **无** | 直接 json |
| 频率限制 | **无** | 无计数/节流 |
| 凭据策略 | **无** | 未显式 `credentials` |
| 重定向限制 | **无** | fetch 默认跟随 |

### 2.5 定位是否有权限申请、拒绝、降级机制

Web 定位链路（`widget-context.ts:314-391`）：

1. 查 `navigator.permissions`；非 `granted` 直接返回 `null`（`314-324`）。
2. `getCurrentPosition` 5 秒超时（`326-351`）。
3. 失败 → IP 定位（`355-370`）。
4. 再失败 → 北京坐标兜底（`387`）。
5. 缓存 6 小时（`372-390`）。

问题：

- 没有主动 `getCurrentPosition` 触发浏览器权限申请？实际上有，但先被 `permissions.state !== granted` 拦截；首次未决时不会弹窗，而是直接跳过 GPS。
- 没有“用户拒绝”状态返回，组件只拿到一个 GeoPoint（可能是 IP 或北京），无法知道定位精度/来源是否可信。
- `source` 有 `gps/ip/fallback`，但没有 `denied` / `permission-required`。
- 没有用户授权记录，也没有每组件权限声明校验。
- 原生 `getLocation` 直接调用桥（`456-463`），仓库内没有权限流程证据。

### 2.6 Clipboard 是否能正确反馈失败

Web `webWriteClipboard`（`widget-context.ts:484-505`）：

- 优先 `navigator.clipboard.writeText`，失败后降级到 `document.execCommand('copy')`。
- `execCommand` 的布尔返回值被忽略（`500-504`），函数总是正常返回。
- 最终失败也不会 reject，组件无法感知复制失败。
- 组件 `also-numcn.ts:65-74` 还额外 `catch` 后静默，形成双重吞错。

Native clipboard 直接 `await callNative('device.clipboard.writeText')`（`464-467`），失败会 reject；Web 与 Native 行为不一致。

### 2.7 Fullscreen 的 Web 和 Native 实现是否一致

| 平台 | enter | exit | isActive | 语义 |
| --- | --- | --- | --- | --- |
| Web | `document.documentElement.requestFullscreen()` | `document.exitFullscreen()` | `Boolean(document.fullscreenElement)` | **整个页面**全屏 |
| Native | `callNative('device.fullscreen.enter')` | `callNative('device.fullscreen.exit')` | 固定 `false` | 原生窗口全屏，无法回读 |
| bigclock | 组件元素 `this.requestFullscreen()` | 组件元素 `exitFullscreen` | `document.fullscreenElement === this` | **组件元素**全屏 |

证据：`widget-context.ts:511-523, 469-480`；`also-bigclock.ts:90, 100, 185-187, 214`。

结论：存在两条互不一致的全屏路径。Context 的全屏语义是“页面级”，而翻页钟的实际需求是“组件元素级”。`isActive()` 在 Native 永远 false，组件不能依赖它做状态同步。

### 2.8 JSBridge 是否有请求 ID、超时、异常、重复回调、清理

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 请求 ID | **有**（UUID/随机） | `widget-context.ts:147-151` |
| 超时 | **有**，默认 8s；Native HTTP 为 timeout+2s | `153-207, 440-447` |
| 重复回调 | **有**：回调后 `pending.delete(id)`，再次回调找不到任务 | `135-145` |
| 异常 | **有**：post 失败/抛错会删除并 reject | `195-205` |
| 并发上限 | **无** | 任意数量 pending |
| 响应 Schema 校验 | **无** | `data` 直接 resolve |
| 按 Context 取消 | **无** | pending 是模块级全局表 |
| 取消清理 API | **无** | 组件卸载不会取消 pending |
| Electron/Tauri 超时 | **无** | `win.alsoHost.invoke` 直接返回原生 Promise（`163`），绕过 8s 超时 |

**Electron/Tauri 的超时缺失是平台行为不一致的明确证据。**

### 2.9 原生存储失败降级是否可能让用户误以为持久化

是。

`nativeStorage.set` 捕获异常后写 `memoryStore` 并正常返回（`widget-context.ts:420-426`）；`remove` 同样（`428-436`）。只有 `console.warn`。组件看到的是 `await context.storage.set(...)` 成功，可能把“缓存已保存”提示给用户。页面刷新后数据丢失。

### 2.10 能力缺失/权限不足是否有明确反馈

- 没有统一的 `WidgetCapabilityError` / `PermissionDenied` 类型。
- 定位失败降级为北京，不告知组件“未授权”。
- Web 剪贴板失败静默。
- 原生桥缺失时抛出 `未找到可用的原生桥`（`196-200`），但组件通常只 catch 后显示通用错误。
- `fullscreen` 可选（`device.fullscreen?`），组件必须判空；没有“能力可用性查询”接口。

### 2.11 平台行为不一致汇总

| 能力 | Web | Native | 不一致点 |
| --- | --- | --- | --- |
| Storage 失败 | 内存兜底，正常 resolve | 内存兜底，正常 resolve | 都静默，但 Web 是隐私模式；Native 是桥缺失 |
| HTTP | fetch + 6s 超时 | 桥 + timeout+2s | Electron/Tauri 无超时；无统一错误码 |
| 定位 | 权限预检 → GPS → IP → 北京 | 桥，返回非法经纬度则抛错 | Web 有降级，Native 无降级 |
| Clipboard | 失败静默 | 失败 reject | 语义相反 |
| Fullscreen | 页面级 | 原生窗口，`isActive=false` | 语义不同 |

---

## 3. `registry.ts` 专项审计

文件：`frontend/src/widgets/registry.ts`

### 3.1 是否实现精确版本、降级版本、占位组件

`resolveWidget(key, requested)`（`registry.ts:64-85`）：

- `requested` 非法（非有限数/<=0）→ 视为未声明，返回最新。
- 精确版本 → 返回 exact，`degraded=false`。
- 没有精确 → 返回 `<= requested` 的最高版本，`degraded=true`。
- 没有 `<= requested` → 返回 `null`，由 `LitWidgetCell` 渲染占位（`LitWidgetCell.vue:96-103, 222-232`）。

**版本选择函数本身：COMPLETE。**
**端到端版本输入：PARTIAL**，因为 `widgetVersion` 在 `addWidgetCard` 未写入、`normalizeCard` 不保留（见 P0-A §3.1）。

### 3.2 版本选择边界

- 精确比较 `item.version === wanted`；`wanted = Math.floor(requested)`（`registry.ts:68-70`）。
- `requested=1.9` → 1；可接受但语义未文档化。
- `requested=0` / 负数 / NaN → 最新版（`72-75`）。
- 没有 SemVer、预发布、兼容范围、SDK 版本约束。
- 没有“最低可用版本”策略；回滚到低于本地最旧版本 → `null` 占位。

### 3.3 多版本 tag 是否唯一

**没有代码强制。**

- Registry 注释要求“多版本 tag 必须不同”（`registry.ts:13-14`）。
- 类型/函数不校验同一 key 下版本 tag 是否重复。
- 后端 Manifest 校验只要求 tag 格式（`router.py:81-85`），不要求同一包不同版本 tag 唯一。
- `defineWidget` 对重复 tag 静默返回 false（`sdk.ts:77-80`），第二个版本不会生效。

### 3.4 动态加载是否有重复加载保护

- `load` 是静态 `() => import('./also-xxx.ts')`（`registry.ts:45-58`）。
- 没有 registry 级 Promise 缓存/在飞去重；重复调用会再次执行 `load()`，只是浏览器 ES module map 会复用已加载模块。
- 模块顶层 `defineWidget` 已注册时返回 false；没有“已加载”状态标记。
- 没有加载超时、重试策略、错误分类、加载进度。

### 3.5 加载失败如何处理

`LitWidgetCell.reload()`：

```ts
await resolved.load()
if (!customElements.get(tag)) throw new Error(...)
ready.value = true
```

失败时 `errorText` 设置，渲染 fallback + 重试按钮（`LitWidgetCell.vue:116-125, 222-232`）。

问题：

- 只捕获 `load()` 与 `customElements.get`；组件 `connectedCallback` / `render` 抛错不被捕获，可能成为全局错误。
- fallback 只影响单卡片，不会白屏整页；这是优点。
- 没有错误上报/错误码/重试退避。
- `generation` 防止旧异步结果覆盖，但只覆盖 `reload` 自身。

### 3.6 同一个 tag 是否可能被重复注册

是，且被静默忽略：

- 两个模块都调用 `defineWidget('also-x', ...)`。
- 第二次 `customElements.get('also-x')` 已存在，`defineWidget` 返回 false，第二个类不生效。
- 没有报错、没有替换、没有旧实例迁移。

### 3.7 版本升级后旧实例如何卸载

- `LitWidgetCell` 监听 `card.widgetVersion`（`LitWidgetCell.vue:131-134`）。
- 版本变化会 `reload()`：`ready=false` → 旧元素从模板卸载 → 加载新 tag → `ready=true`。
- 但没有 Context dispose、没有旧组件显式 `destroy()` 协议、没有网络请求取消。
- 若新版本 tag 与旧版本相同，`customElements.define` 不会替换旧定义；实际仍是旧类。
- 旧卡片 `data` 直接传给新版本，没有迁移钩子。

### 3.8 云端不存在的版本如何处理

- `resolveWidget` 返回 `null` → `LitWidgetCell` 显示占位“组件版本 v? 本地未安装”（`LitWidgetCell.vue:96-103`）。
- 不会远程加载脚本（设计明确：`LitWidgetCell.vue:74-77`）。
- 用户只能重试；没有“安装该版本”动作。

### 3.9 旧版本数据是否能被新版本读取 / 是否存在迁移机制

- 通用数据只做 `raw.data` 浅拷贝（`storage.ts:151-152`）。
- 只有 note/hotsearch 有专用迁移（`storage.ts:153-173`）。
- 没有 Manifest 级 `dataSchema` / `migrate(oldData, fromVersion, toVersion)`。
- 没有版本兼容声明，没有回滚数据保护。

### 3.10 Registry 是否是未来第三方市场注册表

**不是。**

- `WidgetKey` 是 12 个字面量联合类型（`registry.ts:16-28`）。
- `REGISTRY` 是编译期静态对象（`registry.ts:45-58`）。
- 没有动态 `register(package)`、没有远程 Manifest、没有按 package 查询、没有安装/卸载。
- 它只是“内置组件版本选择表”，未来可保留为内置组件 registry，但不能直接充当市场 registry。

---

## 4. 三文件协同关系

```text
sdk.ts
  ├─ emitWidgetUpdate ──────────────┐
  ├─ defineWidget ───────┐          │
  └─ WidgetManifest      │          │
                         ▼          ▼
registry.ts ── tag/load ── LitWidgetCell ── widget-update ── NavCard
  │                        │
  └─ version selection     ├─ createContext(widgetId)
                           ▼
                    widget-context.ts
                      ├─ Storage
                      ├─ HTTP
                      ├─ Device
                      └─ Router
```

- `sdk.ts` 负责“组件怎么声明自己、怎么回传数据”。
- `widget-context.ts` 负责“组件能调用什么宿主能力”。
- `registry.ts` 负责“当前设备能加载哪个内置版本”。
- 三者没有共享 `WidgetInstance` 类型，也没有共享错误/权限/生命周期协议。

## 5. P0-B 结论

1. **sdk.ts：PARTIAL。** 作为官方组件薄封装够用；作为第三方 SDK 不够，缺 Manifest、身份、权限、协议版本、schema、完整性、安全边界；且把 `createContext` 重导出，SDK/Runtime 未分离。
2. **widget-context.ts：PARTIAL。** 能力接口齐全，Web/Native 分层有想法；但 HTTP 无约束、权限无模型、剪贴板/定位/全屏行为不一致、原生存储静默降级、JSBridge 无按实例清理，不能作为不可信组件的安全边界。
3. **registry.ts：PARTIAL。** 版本选择函数可用；但只覆盖 12 个内置组件，静态 `import()`，无动态注册、无 tag 唯一强制、无加载缓存/错误分级；不能直接充当第三方市场注册表。
4. **最关键的 3 个缺口：** ① 没有统一 `WidgetInstance` 身份；② 没有运行时权限/能力代理；③ 没有动态组件注册与沙箱执行。

**P0-B 状态：COMPLETE（审计交付，等待人工验收）。**
