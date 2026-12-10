/** 导航首页数据模型：与 Vue 版 ap-nav-home:v1 兼容，React 端保留同一 localStorage key。 */
export type CardKind = 'link' | 'widget'
export type WidgetKind =
  | 'clock' | 'weather' | 'hotsearch' | 'note' | 'anniversary' | 'folder'
  | 'todo' | 'ai' | 'quote' | 'offwork' | 'bigclock' | 'numcn'

export interface LinkCardData {
  url: string
  siteTitle?: string
  favicon?: string
  group?: string
  desc?: string
  textIcon?: string
  iconBg?: string
}

export interface FolderCardData {
  links: Array<{ title: string; url: string; favicon?: string }>
}

export interface NavCard {
  id: string
  kind: CardKind
  title: string
  widget?: WidgetKind
  w: number
  h: number
  size?: 'small' | 'medium' | 'large'
  community?: boolean
  widgetId?: string
  widgetVersion?: number
  data?: Record<string, unknown>
  config?: Record<string, unknown>
}

export interface NavBoard {
  id: string
  name: string
  icon?: string
  cards: NavCard[]
  wallpaperId?: string
  customWallpaper?: string
}

export interface DockLink {
  title: string
  url: string
  favicon?: string
}

export type MinimizedDialog = 'settings' | 'editor' | 'market'

export type SearchEngineId = 'baidu' | 'google' | 'bing' | 'sogou'

export interface NavSettings {
  layout: 'full' | 'simple'
  mode: 'light' | 'dark' | 'system'
  wallpaperId: string
  customWallpaper?: string
  bingWallpaper?: string
  wallpaperAutoDaily: boolean
  overlay: number
  wallpaperBlur: number
  cardOpacity: number
  cardRadius: number
  deskColumns: number
  deskGap: number
  deskMargin: number
  clockOffset: number
  iconSize: number
  clockShow: boolean
  clockBold: boolean
  clockDateColor: string
  clockShowDate: boolean
  clockShowSeconds: boolean
  clockUse24h: boolean
  clockShowWeek: boolean
  clockShowLunar: boolean
  clockShowGanzhi: boolean
  openLinkNewTab: boolean
  autoFocusSearch: boolean
  rememberBoard: boolean
  loopScroll: boolean
  iconFontColor: string
  iconBgColor: string
  iconRadius: number
  showTooltip: boolean
  searchEngine: SearchEngineId
  leftDockEnabled: boolean
  sidebarExpanded: boolean
  bottomDockEnabled: boolean
  dockMode: 'off' | 'linked' | 'independent'
  dockSideBg: string
  trashEnabled: boolean
  sidebarAutoHide: boolean
  sidebarPosition: 'left' | 'right'
  profilePosition: 'left' | 'right'
  iconBgEnabled: boolean
  dockLinks: DockLink[]
  [key: string]: unknown
}

export interface NavState {
  version: number
  syncVersion?: number
  boards: NavBoard[]
  activeBoardId: string
  settings: NavSettings
  savedAt?: number
}

export const SIZE_TO_GRID: Record<'small' | 'medium' | 'large', { w: number; h: number }> = {
  small: { w: 1, h: 1 },
  medium: { w: 2, h: 1 },
  large: { w: 2, h: 2 },
}

export const WIDGET_LABEL: Record<WidgetKind, string> = {
  clock: '时钟日历',
  weather: '天气预报',
  hotsearch: '热搜榜',
  note: '备忘录',
  anniversary: '纪念日',
  folder: '文件夹',
  todo: '待办清单',
  ai: 'AI 工具箱',
  quote: '每日一言',
  offwork: '下班倒计时',
  bigclock: '全屏时钟',
  numcn: '数字大写',
}

export type WidgetGroup = 'info' | 'productivity' | 'inspiration'

export interface WidgetDescriptor {
  kind: WidgetKind
  label: string
  description: string
  defaultSize: 'small' | 'medium' | 'large'
  group: WidgetGroup
  heat: number
}

export const WIDGET_GROUPS: Array<{ id: WidgetGroup; label: string }> = [
  { id: 'info', label: '信息组件' },
  { id: 'productivity', label: '效率工具' },
  { id: 'inspiration', label: '灵感与生活' },
]

/** 与 Vue 原站「添加小组件」市场完全同一份清单、文案与热度。 */
export const WIDGET_DESCRIPTORS: WidgetDescriptor[] = [
  { kind: 'clock', label: '时钟日历', description: '实时时间、农历与月历', defaultSize: 'medium', group: 'info', heat: 56 },
  { kind: 'bigclock', label: '时钟', description: '点击全屏当屏保，只显示时钟并铺满整个屏幕', defaultSize: 'medium', group: 'info', heat: 168 },
  { kind: 'numcn', label: '数字大写', description: '金额数字转人民币中文大写，一键复制', defaultSize: 'medium', group: 'info', heat: 97 },
  { kind: 'weather', label: '天气预报', description: '城市天气、未来预报与 AQI（定位失败自动用北京）', defaultSize: 'large', group: 'info', heat: 89 },
  { kind: 'hotsearch', label: '热搜榜', description: '微博/知乎/B站/百度多平台', defaultSize: 'large', group: 'info', heat: 121 },
  { kind: 'note', label: '备忘录', description: '多条笔记，本地保存', defaultSize: 'medium', group: 'productivity', heat: 76 },
  { kind: 'todo', label: '待办清单', description: '新增、勾选、删除任务', defaultSize: 'medium', group: 'productivity', heat: 45 },
  { kind: 'ai', label: 'AI 工具箱', description: '写作/PPT/思维导图/PDF 快捷入口', defaultSize: 'medium', group: 'productivity', heat: 67 },
  { kind: 'offwork', label: '下班倒计时', description: '距下班 HH:MM:SS，附周末/冬至/年进度', defaultSize: 'large', group: 'info', heat: 73 },
  { kind: 'quote', label: '每日一言', description: '每天一句治愈文案', defaultSize: 'medium', group: 'inspiration', heat: 41 },
]

export function initialWidgetData(kind: WidgetKind): Record<string, unknown> | undefined {
  switch (kind) {
    case 'note': return { notes: [], updatedAt: Date.now() }
    case 'todo': return { items: [] }
    case 'anniversary': return { title: '重要日子', date: new Date().toISOString().slice(0, 10), repeatYearly: true }
    case 'folder': return { links: [] }
    case 'offwork': return { workStartTime: '09:00', offworkTime: '18:00', workDays: [1, 2, 3, 4, 5] }
    default: return {}
  }
}

export const SEARCH_ENGINES: Array<{ id: SearchEngineId; name: string; url: string }> = [
  { id: 'baidu', name: '百度', url: 'https://www.baidu.com/s?wd=' },
  { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=' },
  { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=' },
  { id: 'sogou', name: '搜狗', url: 'https://www.sogou.com/web?query=' },
]

/** 下班倒计时卡片数据（与 Vue 版契约一致）。 */
export interface OffworkCardData {
  offworkTime?: string
  workStartTime?: string
  workDays?: number[]
  payday?: number
  monthlySalary?: number
  dailyIncome?: number
  bgColor?: string
  bgImage?: string
  textColor?: string
  fontFamily?: string
  showPayday?: boolean
  showFriday?: boolean
  showFestival?: boolean
  showTodayIncome?: boolean
  showYearProgress?: boolean
}
