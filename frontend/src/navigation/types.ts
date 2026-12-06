/**
 * 自定义卡片导航首页的数据模型。
 *
 * 设计约束：
 *  - 纯 Web：不依赖任何浏览器扩展 API，所有数据落在 localStorage，登录用户走云端占位接口。
 *  - 一套状态同时描述「多画布（面板）」「卡片」「个性化设置」；版本字段用于后续导入兼容。
 *  - 卡片位置用网格坐标 {x,y,w,h} 表达，与具体像素解耦，窗口变化时按列数重排。
 */

/** 卡片视觉尺寸档位（布局层会映射到具体的 w/h 网格数）。 */
export type CardSize = 'small' | 'medium' | 'large'

/** 功能小组件类型。 */
import type { WidgetVersionRef } from '../widgets/widget-contract.ts'

export type WidgetKind =
  | 'clock'          // 时钟 + 日历（含农历）
  | 'weather'        // 天气 + 预报 + AQI
  | 'hotsearch'      // 多平台热搜榜
  | 'note'           // 多条备忘录
  | 'anniversary'    // 纪念日倒计时
  | 'folder'         // 分组/文件夹（内含多个网址）
  | 'todo'           // 待办清单
  | 'ai'             // AI 工具快捷入口
  | 'quote'          // 每日一言
  | 'offwork'        // 下班倒计时
  | 'bigclock'       // 全屏时钟（点击进入整个浏览器全屏，退出按钮/Esc 恢复）
  | 'numcn'          // 数字大写转换（金额 → 人民币中文大写，一键复制）

/** 全部官方组件（包含不在「添加小组件」市场展示、但存量卡片仍可渲染的组件）。 */
export const ALL_WIDGET_KINDS: WidgetKind[] = [
  'clock', 'weather', 'hotsearch', 'note', 'anniversary', 'folder',
  'todo', 'ai', 'quote', 'offwork', 'bigclock', 'numcn',
]

/** 仅这三个组件由前端 Registry 内置加载；其余组件源码存放在后端数据库，运行时动态加载。 */
export const BUILTIN_WIDGET_KINDS: WidgetKind[] = ['clock', 'offwork', 'weather']

export function isBuiltinWidgetKind(kind: WidgetKind): boolean {
  return BUILTIN_WIDGET_KINDS.includes(kind)
}

/** 热搜平台。 */
export type HotPlatform = 'weibo' | 'zhihu' | 'bilibili' | 'baidu'

/** 卡片大类：网址链接 / 功能组件。 */
export type CardKind = 'link' | 'widget'

/** 网格占位（span 档位，单位：格子数，不是像素）。 */
export interface GridRect {
  w: number
  h: number
}

/** 链接卡片数据。 */
export interface LinkCardData {
  url: string
  /** 自动抓取或用户手填的站点标题 */
  siteTitle?: string
  /** 自动抓取或用户手填的 favicon URL */
  favicon?: string
  /** 归属分组名（用于筛选/语义标注，文件夹卡片是另一形态） */
  group?: string
  /** 站点简介（手动添加表单的「网址简介」） */
  desc?: string
  /** 文字图标：1~5 个字符，favicon 取不到时替代显示 */
  textIcon?: string
  /** 图标/卡片背景色（手动添加表单的「背景颜色」色板） */
  iconBg?: string
}

/** 文件夹卡片数据：一组网址。 */
export interface FolderCardData {
  links: Array<{ title: string; url: string; favicon?: string }>
}

/** 备忘录单条记录。 */
export interface NoteItem {
  id: string
  text: string
  createdAt: number
}

/** 备忘录数据：notes 为多条记录；text 仅用于旧备份兼容。 */
export interface NoteCardData {
  notes?: NoteItem[]
  /** @deprecated 旧版本单条便签，normalizeState 会迁移为 notes */
  text?: string
  updatedAt?: number
}

/** 待办清单数据。 */
export interface TodoItem {
  id: string
  text: string
  done: boolean
}
export interface TodoCardData {
  items: TodoItem[]
}

/** 每日一言缓存。 */
export interface QuoteCardData {
  cached?: {
    text: string
    author: string
    fetchedAt: number
  }
}

/** 纪念日数据。 */
export interface AnniversaryCardData {
  title: string
  /** YYYY-MM-DD */
  date: string
  /** 是否每年重复 */
  repeatYearly?: boolean
}

/** 下班倒计时卡片数据。 */
export interface OffworkCardData {
  /** 下班时间 HH:MM（24 小时制），默认 18:00 */
  offworkTime?: string
  /** 上班时间 HH:MM（24 小时制），默认 09:00 */
  workStartTime?: string
  /** 工作日（0=周日 … 6=周六），默认周一至周五 */
  workDays?: number[]
  /** 发薪日（每月几号，1~31）；不配置则不显示「发薪」倒计时块 */
  payday?: number
  /** 月薪（元/月）；不配置则不显示「今天赚了」块 */
  monthlySalary?: number
  /** 每天收入（元/天），配置后显示「今天收入」块 */
  dailyIncome?: number
  /** 自定义背景色（留空用默认奶黄渐变） */
  bgColor?: string
  /** 自定义背景图片 URL（留空用背景色） */
  bgImage?: string
  /** 字体颜色（留空用默认深色） */
  textColor?: string
  /** 字体族（留空用系统默认） */
  fontFamily?: string
  /** 显示更多：发薪日倒计时 */
  showPayday?: boolean
  /** 显示更多：距离周五 */
  showFriday?: boolean
  /** 显示更多：下一个节日 */
  showFestival?: boolean
  /** 显示更多：今天收入 */
  showTodayIncome?: boolean
  /** 显示更多：今年已过百分比 */
  showYearProgress?: boolean
}

/** 全屏时钟卡片数据（样式固定黑底大数字，暂无可配置项）。 */
export interface BigClockCardData {
  /** 预留：12 小时制开关 */
  use12h?: boolean
}

/** 数字大写转换卡片数据：回显上次输入的金额。 */
export interface NumCnCardData {
  input?: string
}

/** 天气单日预报。 */
export interface WeatherForecast {
  date: string
  code: number
  max: number
  min: number
}

/** 天气数据（缓存抓取结果，离线时展示上次数据）。 */
export interface WeatherCardData {
  /** 城市名；为空时用 IP 定位 */
  city?: string
  /** 抓取到的温度等，仅作缓存；抓取逻辑在 widgets/also-weather.ts（通过 WidgetContext） */
  cached?: {
    temperature: number
    code: number
    city: string
    fetchedAt: number
    /** 未来 3~5 日预报 */
    forecast?: WeatherForecast[]
    /** 空气质量指数，取不到时为 undefined */
    aqi?: number
  }
}

/** 热搜数据（缓存，按平台分别缓存）。 */
export interface HotSearchCardData {
  platform?: HotPlatform
  cached?: {
    items: Array<{ title: string; url?: string; hot?: string }>
    fetchedAt: number
  }
}

/** 所有卡片数据的联合类型。 */
export type CardData =
  | LinkCardData
  | FolderCardData
  | NoteCardData
  | AnniversaryCardData
  | OffworkCardData
  | BigClockCardData
  | NumCnCardData
  | WeatherCardData
  | HotSearchCardData
  | TodoCardData
  | QuoteCardData
  | Record<string, never>

/**
 * 社区已发布小组件引用。
 * 卡片只保存组件包身份、版本与展示配置，`.widget` 源码由导航页运行时
 * 按 packageId + version 从后端加载，不再随卡片写入 localStorage / 云端 JSON。
 */
export interface CommunityWidgetRef {
  /** 后端组件包 id（UUID） */
  packageId: string
  /** 已发布版本号 */
  version: number
  slug: string
  name: string
  /** 原始 Manifest tag（展示/诊断用；运行时注册 tag 会加安装后缀防冲突） */
  tag: string
  description?: string
  author?: string
  sha256?: string
  permissions?: string[]
}

/**
 * 单张卡片。**没有 x/y 坐标** —— 画布是 WeTab 同款 CSS Grid 密集自动流
 * （grid-auto-flow: row dense），cards 数组的顺序即展示顺序，w/h 是 span 档位。
 */
export interface NavCard {
  id: string
  kind: CardKind
  /** 卡片标题（组件卡片可作为小标题） */
  title: string
  /** kind === 'widget' 且为官方组件时必填 */
  widget?: WidgetKind
  /** 社区组件：与 widget 互斥；源码随卡片持久化并动态编译 */
  community?: CommunityWidgetRef
  /** 组件定义稳定身份（官方为 also.<kind>）；旧数据缺省时由 normalizeCard 补齐。 */
  widgetId?: string
  /** 指定视觉尺寸档位；缺省时按 w/h 推断 */
  size?: CardSize
  /**
   * 云端期望的小组件版本。新数据写 SemVer（如 1.0.0）；
   * 旧数据可能是数字（1），Registry 会做兼容映射。
   */
  widgetVersion?: WidgetVersionRef
  /** 卡片实例配置（与业务 data 分离；当前编辑器尚未写入，P2 再开放）。 */
  config?: Record<string, unknown>
  /** 横向跨列数：小图标=1，横条组件=2，大卡=2 */
  w: number
  /** 纵向跨行数：小图标=1，竖条组件=2，大卡=2 */
  h: number
  data?: CardData
}

/** 一套画布（面板），如「工作」「生活」。 */
export interface NavBoard {
  id: string
  name: string
  /** 分类图标标识（BOARD_ICONS 目录的 key；为空时按名称规则自动匹配） */
  icon?: string
  cards: NavCard[]
  /** 该画布可单独设置壁纸；为空则沿用全局 */
  wallpaperId?: string
  customWallpaper?: string
}

/** 底部 Dock 的单个入口（与画布卡片相互独立，始终常驻）。 */
export interface DockLink {
  title: string
  url: string
  favicon?: string
}

/** 搜索引擎标识。 */
export type SearchEngineId = 'baidu' | 'google' | 'bing' | 'sogou'

/** 全局个性化设置。 */
export interface NavSettings {
  /**
   * 布局模式：
   *  - full   完整模式：时钟 + 搜索 + 卡片画布 + Dock（参考 TabPlus 完整布局）
   *  - simple 简洁模式：纯壁纸 + 居中时钟 + 搜索框 + 底部一言
   */
  layout: 'full' | 'simple'
  /** light | dark | system（跟随操作系统） */
  mode: 'light' | 'dark' | 'system'
  /** 内置壁纸 id，或 'custom' / 'bing'（Bing 每日） */
  wallpaperId: string
  /** 用户上传壁纸的 dataURL（localStorage 有容量限制，上传时会压缩） */
  customWallpaper?: string
  /** Bing 每日壁纸远程 URL（wallpaperId === 'bing' 时生效，60s.viki.moe 接口获取） */
  bingWallpaper?: string
  /** 最近一次自动检查/应用 Bing 壁纸的本地日期（YYYY-MM-DD），用于避免同一天重复请求 */
  bingWallpaperDate?: string
  /**
   * 每天自动更新 Bing 壁纸（默认 true）。
   * 用户选择任一内置壁纸、指定某天的 Bing 图、或上传自定义壁纸后置为 false，
   * 之后启动/跨天都不会覆盖用户的选择。
   */
  wallpaperAutoDaily: boolean
  /** 壁纸蒙层透明度 0~1（越大越遮罩，保证卡片可读） */
  overlay: number
  /** 壁纸模糊度 0~16 px（TabPlus 风格柔化背景） */
  wallpaperBlur: number
  /** 卡片全局透明度 0.35~1 */
  cardOpacity: number
  /** 卡片圆角 8~32 px */
  cardRadius: number
  /**
   * 桌面列数：0 = 自动（按窗口宽度分档 4~14），
   * 4~14 = 固定列数（如「4 列 / 12 列」，等价于 4*12 网格密度档位）。
   */
  deskColumns: number
  /** 格子间距 6~24 px（grid gap，默认 12） */
  deskGap: number
  /** 画布内容区两侧留白 0~160 px（默认 72，让格子区域离侧栏/屏缘更远、视觉更紧凑） */
  deskMargin: number
  /** 顶部大时钟整体下移量 0~200 px（默认 24，避免时钟贴顶显得头重） */
  clockOffset: number
  /** 1x1 应用图标大小 32~52 px（默认 48） */
  iconSize: number
  /** —— 时间日期设置（设置弹窗「时间日期」页，对齐 TabPlus）—— */
  /** 是否显示顶部大时钟 */
  clockShow: boolean
  /** 时间数字加粗 */
  clockBold: boolean
  /** 日期字体颜色（'' = 默认白） */
  clockDateColor: string
  /** 内容展示：年月日期行 */
  clockShowDate: boolean
  /** 内容展示：秒 */
  clockShowSeconds: boolean
  /** 内容展示：24 小时制（false = 12 小时制 + 上午/下午） */
  clockUse24h: boolean
  /** 内容展示：星期 */
  clockShowWeek: boolean
  /** 内容展示：农历 */
  clockShowLunar: boolean
  /** 内容展示：干支（甲子年·生肖，对齐 TabPlus 时间日期页） */
  clockShowGanzhi: boolean
  /** —— 常规设置（对齐 TabPlus「搜索和标签打开方式」）—— */
  /** 标签（网址卡片）新页面打开；false = 当前页跳转 */
  openLinkNewTab: boolean
  /** 进入程序自动聚焦搜索框 */
  autoFocusSearch: boolean
  /** 保留上次查看的分类（false = 每次进入回到第一个分类） */
  rememberBoard: boolean
  /** 页面首尾循环滚动（滚轮翻到最后一个分类再往下回到第一个） */
  loopScroll: boolean
  /** —— 主题标签（对齐 TabPlus「图标和字体」）—— */
  /** 图标字体颜色（'' = 默认品牌蓝） */
  iconFontColor: string
  /** 图标背景色（'' = 默认主题底色） */
  iconBgColor: string
  /** 图标圆角 4~24 px */
  iconRadius: number
  /** 标签 Tooltip 文字提示（悬停图标显示名称） */
  showTooltip: boolean
  /** 顶部搜索框默认引擎 */
  searchEngine: SearchEngineId
  /** 左侧竖排 Dock 是否显示（旧字段，保留兼容；完整模式改用可收起侧边栏） */
  leftDockEnabled: boolean
  /** 左侧侧边栏当前是否展开（WeTab 骨架：收起后只剩窄图标条） */
  sidebarExpanded: boolean
  /** 底部药丸 Dock 是否显示 */
  bottomDockEnabled: boolean
  /** 底部 Dock 图标列表 */
  dockLinks: DockLink[]
  /** —— Dock栏和侧栏（对齐 TabPlus 主题标签页）—— */
  /** 开启Dock栏：off=关闭 linked=联动 independent=独立 */
  dockMode: 'off' | 'linked' | 'independent'
  /** Dock 和侧边背景色（'' = 默认毛玻璃深色） */
  dockSideBg: string
  /** 垃圾桶（Dock 上的删除区） */
  trashEnabled: boolean
  /** 侧栏自动隐藏（鼠标移开时贴边收起） */
  sidebarAutoHide: boolean
  /** 侧栏位置：left=左侧 right=右侧 */
  sidebarPosition: 'left' | 'right'
  /** 个人中心位置：left=左侧 right=右侧 */
  profilePosition: 'left' | 'right'
  /** 图标背景开关（false = 不使用自定义背景色） */
  iconBgEnabled: boolean
}

/** 顶层持久化状态。 */
export interface NavState {
  /** 结构版本，导入时用于兼容判断 */
  version: number
  /**
   * 配置同步版本（自增数字）：用户每产生一次真实内容变更就 +1。
   * 与结构版本 version 正交，仅用于跨设备判断「谁的配置更新」，不能拿 hash 代替。
   */
  syncVersion?: number
  boards: NavBoard[]
  activeBoardId: string
  settings: NavSettings
  /** 最近一次真实内容修改时间（毫秒）；仅内容变化时刷新，普通落盘不更新 */
  savedAt?: number
}

/** 组件市场分组（参考 iTab 的分类交互）。 */
export type WidgetGroup = 'info' | 'productivity' | 'inspiration'

/** 组件面板里可添加的条目描述。 */
export interface WidgetDescriptor {
  kind: WidgetKind
  label: string
  description: string
  defaultSize: CardSize
  group: WidgetGroup
  /** 市场展示用热度（对齐 TabPlus 添加小组件大卡的 🔥N） */
  heat: number
}

export const WIDGET_GROUPS: Array<{ id: WidgetGroup; label: string }> = [
  { id: 'info', label: '信息组件' },
  { id: 'productivity', label: '效率工具' },
  { id: 'inspiration', label: '灵感与生活' },
]

/**
 * 可添加的小组件清单（「添加小组件」市场展示用）。
 * 只列「添加后即可直接使用」的组件。以下两类已从市场移除：
 *  - anniversary 纪念日：添加后只显示默认今天 0 天，必须进编辑态设日期才有意义；
 *  - folder 文件夹：添加后是空文件夹，须拖图标或进编辑态填网址才有内容
 *    （侧栏「新建文件夹」入口仍可创建，工具本身未被删除）。
 * 类型与组件实现保留，存量已添加的卡片继续正常渲染。
 */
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

/**
 * 尺寸档位 -> Grid span 档位（对标 WeTab：小图标=1x1，横条组件=2x1，竖条=1x2，大卡=2x2）。
 */
export const SIZE_TO_GRID: Record<CardSize, GridRect> = {
  small: { w: 1, h: 1 },
  medium: { w: 2, h: 1 },
  large: { w: 2, h: 2 },
}

/** 根据网格宽高反推尺寸档位。 */
export function inferSize(w: number, h: number): CardSize {
  if (w <= 1 && h <= 1) return 'small'
  if (w >= 2 && h >= 2) return 'large'
  return 'medium'
}
