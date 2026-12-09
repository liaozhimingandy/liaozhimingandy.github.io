import type { NavBoard, NavCard, NavSettings, NavState, WidgetKind } from './types'
import { SIZE_TO_GRID } from './types'

export const STATE_VERSION = 3
export const STORAGE_KEY = 'ap-nav-home:v1'
export const DESK_GAP = 10

export const BUILTIN_WALLPAPERS = [
  { id: 'mist', name: '雾粉', css: 'linear-gradient(135deg,#7e8d9e,#a89a9e 48%,#dfbfc2)' },
  { id: 'lake', name: '湖光', css: 'linear-gradient(150deg,#0f3443,#34e89e)' },
  { id: 'aurora', name: '极光', css: 'linear-gradient(135deg,#0f2027,#203a43 45%,#2c5364)' },
  { id: 'sunset', name: '晚霞', css: 'linear-gradient(135deg,#ff9a9e,#fecfef 45%,#f6d365)' },
  { id: 'mint', name: '薄荷', css: 'linear-gradient(135deg,#a8edea,#fed6e3)' },
  { id: 'dusk', name: '暮色', css: 'linear-gradient(135deg,#2b2d42,#4a4e69 50%,#9a8c98)' },
  { id: 'paper', name: '素纸', css: 'linear-gradient(135deg,#fdfbfb,#ebedee)' },
  { id: 'ocean', name: '深海', css: 'linear-gradient(160deg,#1a2980,#26d0ce)' },
]

export const DEFAULT_SETTINGS: NavSettings = {
  layout: 'full',
  mode: 'system',
  wallpaperId: 'lake',
  wallpaperAutoDaily: false,
  overlay: 0.18,
  wallpaperBlur: 0,
  cardOpacity: 0.9,
  cardRadius: 20,
  deskColumns: 0,
  deskGap: DESK_GAP,
  deskMargin: 72,
  iconSize: 56,
  clockOffset: 18,
  clockShow: true,
  clockBold: false,
  clockDateColor: '',
  clockShowDate: true,
  clockShowSeconds: true,
  clockUse24h: true,
  clockShowWeek: true,
  clockShowLunar: false,
  clockShowGanzhi: false,
  openLinkNewTab: true,
  autoFocusSearch: false,
  rememberBoard: true,
  loopScroll: true,
  iconFontColor: '',
  iconBgColor: '',
  iconRadius: 14,
  showTooltip: true,
  searchEngine: 'baidu',
  leftDockEnabled: true,
  sidebarExpanded: true,
  bottomDockEnabled: true,
  dockMode: 'independent',
  dockSideBg: '',
  trashEnabled: true,
  sidebarAutoHide: false,
  sidebarPosition: 'left',
  profilePosition: 'left',
  iconBgEnabled: false,
  dockLinks: [
    { title: 'alsoapp', url: 'https://www.alsoapp.com/' },
    { title: '淘宝', url: 'https://www.taobao.com/' },
  ],
}

export function uid(prefix = 'c'): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return `${prefix}-${c.randomUUID().slice(0, 8)}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function link(title: string, url: string): NavCard {
  return { id: uid('link'), kind: 'link', title, w: 1, h: 1, size: 'small', data: { url, siteTitle: title } }
}

function widget(kind: WidgetKind, title: string, size: 'small' | 'medium' | 'large'): NavCard {
  const grid = SIZE_TO_GRID[size]
  return { id: uid('w'), kind: 'widget', widget: kind, title, w: grid.w, h: grid.h, size, data: kind === 'offwork' ? { workStartTime: '09:00', offworkTime: '18:00', workDays: [1, 2, 3, 4, 5] } : {} }
}

function board(name: string, sites: Array<[string, string]>, icon?: string): NavBoard {
  return { id: uid('board'), name, icon, cards: sites.map(([t, u]) => link(t, u)) }
}

export function createDefaultState(): NavState {
  const home: NavBoard = {
    id: uid('board'),
    name: '首页',
    icon: 'home',
    cards: [
      widget('weather', '天气', 'large'),
      widget('clock', '时钟', 'medium'),
      ...[
        ['抖音', 'https://www.douyin.com/'], ['淘宝', 'https://www.taobao.com/'], ['京东', 'https://www.jd.com/'],
        ['腾讯视频', 'https://v.qq.com/'], ['爱奇艺', 'https://www.iqiyi.com/'], ['12306', 'https://www.12306.cn/'],
        ['GitHub', 'https://github.com/'], ['腾讯文档', 'https://docs.qq.com/'], ['DeepSeek', 'https://chat.deepseek.com/'],
        ['豆包', 'https://www.doubao.com/'],
      ].map(([t, u]) => link(t, u)),
    ],
  }
  const boards = [
    home,
    board('AI', [['DeepSeek', 'https://chat.deepseek.com/'], ['豆包', 'https://www.doubao.com/'], ['Kimi', 'https://www.kimi.com/']], 'auto_awesome'),
    board('娱乐', [['哔哩哔哩', 'https://www.bilibili.com/'], ['抖音', 'https://www.douyin.com/'], ['爱奇艺', 'https://www.iqiyi.com/'], ['网易云音乐', 'https://music.163.com/'], ['优酷', 'https://www.youku.com/']], 'sports_esports'),
    board('办公', [['飞书', 'https://www.feishu.cn/'], ['腾讯会议', 'https://meeting.tencent.com/'], ['钉钉', 'https://www.dingtalk.com/'], ['QQ邮箱', 'https://mail.qq.com/'], ['WPS', 'https://www.wps.cn/']], 'work'),
    board('游戏', [['王者荣耀', 'https://pvp.qq.com/']], 'stadia_controller'),
  ]
  return {
    version: STATE_VERSION,
    syncVersion: 0,
    boards,
    activeBoardId: home.id,
    settings: { ...DEFAULT_SETTINGS, dockLinks: [...DEFAULT_SETTINGS.dockLinks] },
    savedAt: Date.now(),
  }
}

export function createEmptyState(): NavState {
  const board: NavBoard = { id: uid('board'), name: '主页', icon: 'home', cards: [] }
  return {
    version: STATE_VERSION,
    syncVersion: 0,
    boards: [board],
    activeBoardId: board.id,
    settings: { ...DEFAULT_SETTINGS, dockLinks: [] },
    savedAt: Date.now(),
  }
}

export function wallpaperCss(id: string, custom?: string, bing?: string): string {
  if (id === 'custom' && custom) return `url("${custom}") center/cover no-repeat`
  if (id === 'bing' && bing) return `url("${bing}") center/cover no-repeat`
  return BUILTIN_WALLPAPERS.find((w) => w.id === id)?.css ?? BUILTIN_WALLPAPERS[0].css
}
