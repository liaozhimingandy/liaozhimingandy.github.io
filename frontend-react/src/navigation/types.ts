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
