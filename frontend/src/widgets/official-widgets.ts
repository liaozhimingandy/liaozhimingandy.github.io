/**
 * 12 个官方 Lit 组件的统一 Manifest。
 *
 * 这里是官方组件的唯一元数据源：Registry、Host 和测试都从该文件读取；
 * 组件实现文件本身不理解发布/版本信息，只消费 Host 注入的 Config。
 */
import type { WidgetManifest } from './widget-contract.ts'

export type OfficialWidgetKey =
  | 'clock'
  | 'weather'
  | 'hotsearch'
  | 'note'
  | 'anniversary'
  | 'folder'
  | 'todo'
  | 'ai'
  | 'quote'
  | 'offwork'
  | 'bigclock'
  | 'numcn'

export interface OfficialWidgetDefinition extends WidgetManifest {
  key: OfficialWidgetKey
  /** 旧 NavCard.widgetVersion 的数字兼容版本；新卡片写 SemVer。 */
  legacyVersion: number
}

const ALL_PLATFORMS = ['web', 'electron', 'tauri', 'harmony', 'ios', 'android'] as const

export const OFFICIAL_WIDGETS: readonly OfficialWidgetDefinition[] = [
  {
    key: 'clock',
    id: 'also.clock',
    name: '时钟日历',
    description: '实时时间、农历与月历',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-clock.ts',
    tag: 'also-clock',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: [],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'weather',
    id: 'also.weather',
    name: '天气预报',
    description: '城市天气、未来预报与 AQI',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-weather.ts',
    tag: 'also-weather',
    legacyVersion: 1,
    defaultSize: 'large',
    permissions: ['http', 'location', 'storage'],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'hotsearch',
    id: 'also.hotsearch',
    name: '热搜榜',
    description: '微博/知乎/B站/百度多平台',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-hotsearch.ts',
    tag: 'also-hotsearch',
    legacyVersion: 1,
    defaultSize: 'large',
    permissions: ['http', 'storage'],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'note',
    id: 'also.note',
    name: '备忘录',
    description: '多条笔记，本地保存',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-note.ts',
    tag: 'also-note',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: [],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'anniversary',
    id: 'also.anniversary',
    name: '纪念日',
    description: '纪念日倒计时',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-anniversary.ts',
    tag: 'also-anniversary',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: [],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'folder',
    id: 'also.folder',
    name: '文件夹',
    description: '收纳多个网址',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-folder.ts',
    tag: 'also-folder',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: ['router'],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'todo',
    id: 'also.todo',
    name: '待办清单',
    description: '新增、勾选、删除任务',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-todo.ts',
    tag: 'also-todo',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: [],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'ai',
    id: 'also.ai',
    name: 'AI 工具箱',
    description: '写作/PPT/思维导图/PDF 快捷入口',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-ai.ts',
    tag: 'also-ai',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: ['router'],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'quote',
    id: 'also.quote',
    name: '每日一言',
    description: '每天一句治愈文案',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-quote.ts',
    tag: 'also-quote',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: ['http'],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'offwork',
    id: 'also.offwork',
    name: '下班倒计时',
    description: '距下班 HH:MM:SS，附周末/节日/年进度',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-offwork.ts',
    tag: 'also-offwork',
    legacyVersion: 1,
    defaultSize: 'large',
    permissions: [],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'bigclock',
    id: 'also.bigclock',
    name: '时钟',
    description: '全屏时钟',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-bigclock.ts',
    tag: 'also-bigclock',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: ['fullscreen'],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
  {
    key: 'numcn',
    id: 'also.numcn',
    name: '数字大写',
    description: '金额数字转人民币中文大写',
    version: '1.0.0',
    sdkVersion: '1.0.0',
    publisherId: 'also',
    entry: './also-numcn.ts',
    tag: 'also-numcn',
    legacyVersion: 1,
    defaultSize: 'medium',
    permissions: ['clipboard'],
    compatibility: { minHostVersion: '1.0.0', platforms: [...ALL_PLATFORMS] },
  },
]

export const OFFICIAL_WIDGET_KEYS: readonly OfficialWidgetKey[] = OFFICIAL_WIDGETS.map((w) => w.key)

const BY_KEY = new Map<string, OfficialWidgetDefinition>(OFFICIAL_WIDGETS.map((w) => [w.key, w]))
const BY_ID = new Map<string, OfficialWidgetDefinition>(OFFICIAL_WIDGETS.map((w) => [w.id, w]))

export function officialWidgetByKey(key: string): OfficialWidgetDefinition | undefined {
  return BY_KEY.get(key)
}

export function officialWidgetById(id: string): OfficialWidgetDefinition | undefined {
  return BY_ID.get(id)
}

export function widgetIdForKind(key: string): string {
  return `also.${key}`
}

export function kindFromWidgetId(id: string): OfficialWidgetKey | undefined {
  return OFFICIAL_WIDGETS.find((w) => w.id === id)?.key
}

export function officialWidgetManifest(key: OfficialWidgetKey): WidgetManifest {
  const definition = BY_KEY.get(key)
  if (!definition) throw new Error(`未知官方组件：${key}`)
  const { key: officialKey, legacyVersion: _legacyVersion, ...manifest } = definition
  void officialKey
  void _legacyVersion
  return manifest
}
