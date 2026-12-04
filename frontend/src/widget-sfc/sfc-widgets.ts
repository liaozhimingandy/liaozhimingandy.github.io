/**
 * SFC 示例组件的静态 Manifest 与惰性加载入口。
 *
 * 这里只登记示例，不改变 12 个官方 WidgetKind；示例通过显式 widgetId
 * （如 also.clock-sfc）接入现有 Registry 与 Host，不占用用户可见的组件中心分类。
 * 组件模块本身由 clock.widget / todo.widget 编译生成。
 */
import type { WidgetManifest } from '../widgets/widget-contract.ts'

export type SfcWidgetKey = 'clock-sfc' | 'todo-sfc'

export interface SfcWidgetDefinition extends WidgetManifest {
  key: SfcWidgetKey
  /** 旧 NavCard 数字版本兼容入口。 */
  legacyVersion: number
  load: () => Promise<unknown>
}

export const SFC_WIDGETS: readonly SfcWidgetDefinition[] = [
  {
    key: 'clock-sfc',
    id: 'also.clock-sfc',
    name: 'SFC 时钟',
    description: '由 clock.widget 编译的示例时钟组件',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: 'clock.widget',
    tag: 'also-clock-sfc',
    defaultSize: 'medium',
    permissions: [],
    configSchema: {
      compact: { type: 'boolean', label: '紧凑模式', default: false },
      showSeconds: { type: 'boolean', label: '显示秒', default: true },
      showCalendar: { type: 'boolean', label: '显示日历', default: true },
    },
    legacyVersion: 1,
    load: () => import('./examples/clock-sfc.ts'),
  },
  {
    key: 'todo-sfc',
    id: 'also.todo-sfc',
    name: 'SFC 待办',
    description: '由 todo.widget 编译的交互式待办示例组件',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: 'todo.widget',
    tag: 'also-todo-sfc',
    defaultSize: 'medium',
    permissions: [],
    configSchema: {
      hideCompleted: { type: 'boolean', label: '隐藏已完成', default: false },
    },
    legacyVersion: 1,
    load: () => import('./examples/todo-sfc.ts'),
  },
]

export const SFC_WIDGET_KEYS: readonly SfcWidgetKey[] = SFC_WIDGETS.map((widget) => widget.key)

const BY_KEY = new Map<string, SfcWidgetDefinition>(SFC_WIDGETS.map((widget) => [widget.key, widget]))
const BY_ID = new Map<string, SfcWidgetDefinition>(SFC_WIDGETS.map((widget) => [widget.id, widget]))

export function sfcWidgetByKey(key: string): SfcWidgetDefinition | undefined {
  return BY_KEY.get(key)
}

export function sfcWidgetById(id: string): SfcWidgetDefinition | undefined {
  return BY_ID.get(id)
}
