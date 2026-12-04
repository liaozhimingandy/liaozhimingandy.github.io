# WIDGET P1：API Reference

- 阶段：P1 统一 Widget Contract
- 日期：2026-12-03
- 代码入口：`frontend/src/widgets/widget-contract.ts`、`sdk.ts`、`official-widgets.ts`、`registry.ts`
- 说明：本文件只列 P1 已存在且被代码/测试使用的 API；未实现的 P2/P3 API 不在此列。

## 1. 公开稳定 API（`widgets/sdk.ts`）

### 1.1 `defineWidget(tag, ctor, manifest?)`

注册 Custom Element，并在传入 Manifest 时登记组件版本。

```ts
import { defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'

export class AlsoNote extends LitElement {}

defineWidget('also-note', AlsoNote, officialWidgetManifest('note'))
```

规则：

- `tag` 必须匹配 `^[a-z][a-z0-9]*-[a-z0-9-]+$`。
- `manifest.tag` 必须等于 `tag`。
- Manifest 会做 `validateWidgetManifest()` 基础校验。
- 同一 tag 重复登记不同 `id` 或 `version` 会抛错。
- 同一 tag 已注册不同构造器时返回 `false`，不会抛 `NotSupportedError`。
- `getRegisteredWidgetManifest(tag)` 可读取已登记 Manifest。

### 1.2 `emitWidgetUpdate(host, config, data?, options?)`

Widget 向 Host 提交数据更新。

```ts
import { emitWidgetUpdate } from './sdk.ts'

emitWidgetUpdate(this, this.config, {
  notes: this.notes.map((note) => ({ ...note })),
})
```

带删除字段：

```ts
emitWidgetUpdate(this, this.config, { title: '新标题' }, {
  operation: 'merge',
  remove: ['oldField'],
})
```

规则：

- 必须使用 Host 注入的 `config`（包含 `widgetId/instanceId/cardId/version`）。
- 缺少身份时不发事件，返回 `false`，避免旧代码污染其他卡片。
- 事件名固定 `widget-update`，`protocolVersion = 1`。
- 旧字符串第二参数入口保留兼容，但没有身份时同样拒绝。

### 1.3 `widgetData(config, defaults?)`

读取卡片数据，返回 `Readonly<Partial<TData>>`。

```ts
const data = widgetData(this.config, { notes: [] })
const notes = data.notes ?? []
```

- 不把 `{}` 断言成完整 `TData`。
- `defaults` 做浅合并；`data` 非普通对象时回退默认值。
- 缺失字段由组件自行兜底。

### 1.4 `createWidgetItemId(prefix?)`

生成组件内部业务条目 ID（note/todo 的条目），不是 `widgetId`、`cardId` 或 `instanceId`。

```ts
const id = createWidgetItemId('note')
```

`widgetId()` 仍作为 deprecated 别名存在；新代码不要使用。

### 1.5 `resolveWidgetConfig(defaults, installation?, instance?)`

返回 `WidgetConfigSnapshot`：

```ts
const snapshot = resolveWidgetConfig(
  { city: '北京', unit: 'c' },
  {},
  { unit: 'f' },
)
snapshot.value // { city: '北京', unit: 'f' }
```

- 优先级：默认 → 安装级 → 实例级。
- 返回 `defaults/installation/instance/value` 只读快照。
- P1 安装级暂无真实数据，Host 传空对象。

## 2. Contract 类型

### 2.1 `WidgetManifest`

```ts
const manifest: WidgetManifest = {
  id: 'also.note',
  name: '备忘录',
  version: '1.0.0',
  sdkVersion: '1.0.0',
  publisherId: 'also',
  entry: './also-note.ts',
  tag: 'also-note',
  defaultSize: 'medium',
  permissions: [],
  compatibility: {
    minHostVersion: '1.0.0',
    platforms: ['web', 'electron', 'tauri', 'harmony', 'ios', 'android'],
  },
}
```

### 2.2 `WidgetCardConfig<TData, TConfig>`

Host 注入的只读配置：

```ts
interface WidgetCardConfig<TData extends object, TConfig extends object> {
  cardId: string
  widgetId: string
  instanceId: string
  version: string
  title: string
  w: number
  h: number
  size: 'small' | 'medium' | 'large'
  layout: WidgetLayoutContext
  editing: boolean
  compact: boolean
  config: WidgetConfigSnapshot<TConfig>
  data: Readonly<Partial<TData>>
}
```

### 2.3 `WidgetUpdateDetail`

```ts
const detail: WidgetUpdateDetail<{ notes: Note[] }> = {
  protocolVersion: 1,
  widgetId: 'also.note',
  instanceId: 'wi-...',
  cardId: 'card-1',
  version: '1.0.0',
  operation: 'merge',
  data: { notes: [] },
  remove: ['oldField'],
}
```

### 2.4 `WidgetLayoutContext`

```ts
interface WidgetLayoutContext {
  tier: 'small' | 'medium' | 'large'
  columns: number
  rows: number
  dimensions: { width: number; height: number }
  editing: boolean
  compact: boolean
}
```

### 2.5 `WidgetLifecycle`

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

## 3. Events

```ts
const WIDGET_EVENTS = {
  update: 'widget-update',
  ready: 'widget-ready',
  error: 'widget-error',
  stateChange: 'widget-state-change',
  configChange: 'widget-config-change',
  resize: 'widget-resize',
} as const
```

P1 实际接线：`widget-update`。其余事件类型/名称已定义，事件发送与 Runtime 状态机在 P2 接入；不要在文档或 UI 中宣称已全部生效。

## 4. Context API（类型公开，实现内部）

`WidgetContext` 由 Host 注入，组件只依赖接口：

```ts
interface WidgetContext {
  readonly widgetId: string
  readonly instanceId: string
  readonly cardId: string
  readonly platform: WidgetPlatform
  readonly permissions: readonly WidgetPermission[]
  readonly storage: WidgetStorage
  readonly http: WidgetHttp
  readonly device: WidgetDevice
  readonly router: WidgetRouter
}
```

示例：

```ts
async load(): Promise<void> {
  const cached = await this.context?.storage.get<WeatherCache>('cache')
  const data = await this.context?.http.get<WeatherResponse>(url, {
    signal: this.abortController.signal,
    timeoutMs: 8000,
  })
  await this.context?.router.open('https://example.com', { newTab: true })
}
```

能力与权限声明对应：

| 权限 | Context 能力 | 典型组件 |
| --- | --- | --- |
| `storage` | `context.storage` | weather、hotsearch |
| `http` | `context.http` | weather、hotsearch、quote |
| `location` | `context.device.getLocation` | weather |
| `clipboard` | `context.device.clipboard` | numcn |
| `fullscreen` | `context.device.fullscreen` | bigclock |
| `router` | `context.router` | folder、ai |

注意：P1 只统一声明与类型，不执行授权；P3 Broker 才做权限拒绝、HTTP 白名单、配额与审计。

## 5. Registry API（Host 内部）

```ts
import {
  loadWidget,
  resolveWidget,
  resolveWidgetResult,
  validateWidgetRegistry,
  listWidgetKeys,
} from './registry.ts'

const result = resolveWidgetResult('also.weather', '1.0.0', { platform: 'web' })
if (!result.ok) {
  console.warn(result.error.code, result.error.message)
} else {
  await loadWidget(result.widget)
}
```

错误码：

| 错误码 | 含义 |
| --- | --- |
| `UNKNOWN_WIDGET` | widgetId/key 不存在 |
| `INVALID_VERSION` | 版本字符串不是 SemVer |
| `NO_VERSION` | 本地没有 <= 请求版本的兼容版本 |
| `INCOMPATIBLE` | SDK / 平台 / minHostVersion 不兼容 |

`resolveWidget()` 是旧入口，失败返回 `null`；新代码优先 `resolveWidgetResult()`。

## 6. 官方组件开发示例

```ts
import { LitElement, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { defineWidget, emitWidgetUpdate, widgetData } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'

interface NoteData { notes?: Array<{ id: string; text: string }> }

export class AlsoNote extends LitElement {
  declare config?: WidgetCardConfig<NoteData>

  protected override render() {
    const data = widgetData(this.config, { notes: [] })
    return html`<div>${(data.notes ?? []).length} 条笔记</div>`
  }

  private save(notes: NoteData['notes']): void {
    emitWidgetUpdate(this, this.config, { notes: notes ?? [] })
  }
}

defineWidget('also-note', AlsoNote, officialWidgetManifest('note'))
```

要求：

- 使用 Host 注入的 `config`，不自己创建身份。
- 数据更新用 `emitWidgetUpdate`，不直接改 `card.data`。
- 根节点 100% 宽高；尺寸从 `config.layout` 读取。
- 不需要的 lifecycle 钩子可以不实现。
- 不在组件里直接访问 Vue / Host 内部对象或 `localStorage/fetch/navigator`（官方组件当前统一走 Context）。

## 7. 官方 Manifest 示例

```ts
import { officialWidgetManifest } from './official-widgets.ts'

const weather = officialWidgetManifest('weather')
// weather.id = 'also.weather'
// weather.version = '1.0.0'
// weather.sdkVersion = '1.0.0'
// weather.publisherId = 'also'
// weather.tag = 'also-weather'
// weather.permissions = ['http', 'location', 'storage']
```

12 个 key：`clock/weather/hotsearch/note/anniversary/folder/todo/ai/quote/offwork/bigclock/numcn`。

## 8. 版本选择示例

| 输入 | 结果 |
| --- | --- |
| `resolveWidget('weather')` | `1.0.0`，`degraded=false` |
| `resolveWidget('weather', '1.0.0')` | `1.0.0`，精确 |
| `resolveWidget('weather', 2)` | `1.0.0`，`degraded=true`（旧数字兼容） |
| `resolveWidget('weather', 0)` | `1.0.0`，按未声明处理 |
| `resolveWidget('weather', 'bad')` | `null`（`INVALID_VERSION`） |
| `resolveWidget('no.such')` | `null`（`UNKNOWN_WIDGET`） |

## 9. Data patch 示例

```ts
const current = { title: '旧', nested: { a: 1, b: 2 }, items: [1, 2], removeMe: true }
const next = applyWidgetDataPatch(current, {
  protocolVersion: 1,
  widgetId: 'also.note',
  instanceId: 'wi-1',
  cardId: 'card-1',
  version: '1.0.0',
  operation: 'merge',
  data: { nested: { a: 3 }, items: [9] },
  remove: ['removeMe'],
})
// next = { title: '旧', nested: { a: 3 }, items: [9] }
// current 不被修改
```

规则：`merge` 顶层浅合并；`replace` 整份替换；`remove` 删除顶层字段；数组/嵌套对象整体替换；没有 JSON Patch。
