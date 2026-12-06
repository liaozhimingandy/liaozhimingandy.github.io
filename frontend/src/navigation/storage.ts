/**
 * 导航首页持久化：localStorage + JSON 导入导出。
 *
 * 设计要点：
 *  - 纯函数 normalizeState 负责把任意外部数据（本地旧版本 / 用户导入文件）收敛成合法状态，
 *    任何脏字段都降级到安全值，绝不因为一条坏卡片让整页白屏。
 *  - storage 适配器可注入，便于 node:test 用内存对象测试，不依赖浏览器。
 *  - localStorage 有容量上限；保存失败（QuotaExceeded）向上抛可读错误，UI 层提示压缩壁纸。
 */
import { createDefaultState, DEFAULT_DOCK_LINKS, DEFAULT_SETTINGS, STATE_VERSION, uid } from './defaults.ts'
import { clampSpan, normalizeColumns, normalizeGap, DESK_GAP_LEGACY_DEFAULTS } from './layout.ts'

/** 历史默认图标尺寸链（48→56）：存量存储中「跟随旧默认」的值一次性迁移到当前默认。 */
const APP_ICON_SIZE_LEGACY_DEFAULTS = [48, 56, 80]

/**
 * 默认链接清理（2026-12 实测审查）：
 *  - 失效/国内不可达/使用人数极少：ChatGPT、Claude（明确地区不可用）、Gemini、
 *    Poe、HuggingFace（本机全部连接超时）；幕布（日活约 1.6 万、CN 排名 1078，
 *    默认库里最低且功能与腾讯文档/石墨重叠）。
 *  - 旧链改版：通义千问 tongyi.aliyun.com 已跳阿里云活动页 → qianwen.com；
 *    Kimi moonshot.cn → kimi.com；文心一言 yiyan.baidu.com → wenxin.baidu.com；
 *    Notion notion.so → notion.com；携程商旅误挂 ctrip.com 首页 → ct.ctrip.com。
 * 一律按「标题 + 旧 URL」精确匹配，用户自定义的同域链接不受影响。
 */
const DEAD_DEFAULT_LINKS: ReadonlyArray<readonly [title: string, url: string]> = [
  ['ChatGPT', 'https://chatgpt.com/'],
  ['Claude', 'https://claude.ai/'],
  ['Gemini', 'https://gemini.google.com/'],
  ['Poe', 'https://poe.com/'],
  ['HuggingFace', 'https://huggingface.co/'],
  ['幕布', 'https://mubu.com/'],
]
const RENAMED_DEFAULT_LINKS: ReadonlyArray<readonly [title: string, oldUrl: string, newUrl: string, oldFavicon: string, newFavicon: string]> = [
  ['Kimi', 'https://kimi.moonshot.cn/', 'https://www.kimi.com/', 'kimi.moonshot.cn', 'kimi.com'],
  ['通义千问', 'https://tongyi.aliyun.com/', 'https://www.qianwen.com/', 'tongyi.aliyun.com', 'qianwen.com'],
  ['文心一言', 'https://yiyan.baidu.com/', 'https://wenxin.baidu.com/', 'yiyan.baidu.com', 'wenxin.baidu.com'],
  ['Notion', 'https://www.notion.so/', 'https://www.notion.com/', 'notion.so', 'notion.com'],
  ['携程商旅', 'https://www.ctrip.com/', 'https://ct.ctrip.com/', 'ctrip.com', 'ctrip.com'],
]

/** 存量状态清理：剔除已移除的默认链接、把改版旧链更新到规范域名（一次性、幂等）。 */
function migrateDefaultLinks(boards: NavBoard[]): void {
  type LinkData = { url?: string; favicon?: string }
  for (const board of boards) {
    board.cards = board.cards.filter((card) => {
      const data = card.kind === 'link' ? (card.data as LinkData | undefined) : undefined
      if (!data || typeof data.url !== 'string') return true
      return !DEAD_DEFAULT_LINKS.some(([title, dead]) => card.title === title && data.url === dead)
    })
    for (const card of board.cards) {
      const data = card.kind === 'link' ? (card.data as LinkData | undefined) : undefined
      if (!data || typeof data.url !== 'string') continue
      for (const [title, oldUrl, newUrl, oldFavicon, newFavicon] of RENAMED_DEFAULT_LINKS) {
        if (card.title !== title || data.url !== oldUrl) continue
        data.url = newUrl
        if (data.favicon === oldFavicon || !data.favicon) data.favicon = newFavicon
        break
      }
    }
  }
}
import { SEARCH_ENGINES } from './search.ts'
import type { CommunityWidgetRef, DockLink, HotPlatform, NavBoard, NavCard, NavSettings, NavState, NoteItem, WidgetKind } from './types.ts'
import { ALL_WIDGET_KINDS, SIZE_TO_GRID, inferSize } from './types.ts'
import { normalizeWidgetVersionRef, type WidgetVersionRef } from '../widgets/widget-contract.ts'
import { officialWidgetByKey } from '../widgets/official-widgets.ts'

export const STORAGE_KEY = 'ap-nav-home:v1'

/**
 * 千人千面：按登录用户隔离本地存储。
 *  - 未登录（匿名）：回落到全局 STORAGE_KEY，行为与历史版本完全一致；
 *  - 已登录：使用 `ap-nav-home:v1:u:<sub>`，同一浏览器不同账号互不干扰。
 */
export function scopedKey(sub?: string | null): string {
  if (!sub) return STORAGE_KEY
  return `${STORAGE_KEY}:u:${sub}`
}

export interface StorageAdapter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** 浏览器适配器：隐私模式 / 禁用存储时降级为内存，不阻断页面。 */
function memoryFallback(): StorageAdapter {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value) },
  }
}

export function browserStorage(): StorageAdapter {
  try {
    const ls = globalThis.localStorage
    if (ls) {
      // 探测可用性（Safari 隐私模式 setItem 会抛错）
      const probe = '__nav_probe__'
      ls.setItem(probe, '1')
      ls.removeItem(probe)
      return ls
    }
  } catch { /* 降级 */ }
  return memoryFallback()
}

const VALID_WIDGETS = new Set<string>(ALL_WIDGET_KINDS)

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function normalizeCommunity(raw: unknown): CommunityWidgetRef | null {
  if (!isObject(raw)) return null
  const packageId = str(raw.packageId).trim()
  const slug = str(raw.slug).trim()
  const name = str(raw.name).trim()
  const tag = str(raw.tag).trim()
  const version = num(raw.version, 0)
  if (!packageId || !slug || !name || !tag || version <= 0) return null
  const permissions = Array.isArray(raw.permissions)
    ? raw.permissions.filter((value): value is string => typeof value === 'string').slice(0, 8)
    : undefined
  // 只保留组件身份与展示配置。源码由运行时按 packageId + version 从后端拉取；
  // 旧卡片即使带有 source 也在归一化时剥离，避免把源码继续写进 localStorage / 云端。
  return {
    packageId,
    version: Math.floor(version),
    slug,
    name,
    tag,
    ...(str(raw.description) ? { description: str(raw.description) } : {}),
    ...(str(raw.author) ? { author: str(raw.author) } : {}),
    ...(str(raw.sha256) ? { sha256: str(raw.sha256) } : {}),
    ...(permissions?.length ? { permissions } : {}),
  }
}

function normalizeCard(raw: unknown, usedIds: Set<string>, version: number): NavCard | null {
  if (!isObject(raw)) return null
  const kind = raw.kind === 'widget' ? 'widget' : raw.kind === 'link' ? 'link' : null
  if (!kind) return null

  let id = str(raw.id)
  if (!id || usedIds.has(id)) id = uid('c')
  usedIds.add(id)

  let widget: WidgetKind | undefined
  let widgetId: string | undefined
  let widgetVersion: WidgetVersionRef | undefined
  let community: CommunityWidgetRef | undefined
  if (kind === 'widget') {
    community = normalizeCommunity(raw.community) ?? undefined
    if (!community) {
      const candidate = str(raw.widget) as WidgetKind
      if (!VALID_WIDGETS.has(candidate)) return null // 未知组件类型直接丢弃，避免渲染崩溃
      widget = candidate
      const definition = officialWidgetByKey(candidate)
      // 官方组件的定义身份由 kind 决定；不接受旧数据里与 kind 不一致的 widgetId。
      widgetId = definition?.id
      widgetVersion = normalizeWidgetVersionRef(raw.widgetVersion) ?? definition?.version
    }
  }

  // v1 是 12 列大坐标（small=2x2、large=4x4）：按档位映射 + 坐标减半收敛到 span 单位；
  // v2 是网格坐标 {x,y,w,h}：丢弃 x/y，只保留 w/h span；
  // v3 起卡片顺序即展示顺序，无坐标概念。
  let span: { w: number; h: number }
  if (version < 2) {
    const size = raw.size === 'small' || raw.size === 'medium' || raw.size === 'large'
      ? raw.size
      : inferSize(num(raw.w, 2), num(raw.h, 2))
    const grid = SIZE_TO_GRID[size]
    span = clampSpan(grid.w, grid.h)
  } else {
    span = clampSpan(num(raw.w, 1), num(raw.h, 1))
  }

  // 数据归一化：旧版单条便签 text 迁移为 notes；热搜平台限制在白名单内
  let data = isObject(raw.data) ? ({ ...raw.data } as Record<string, unknown>) : undefined
  if (widget === 'note' && data) {
    const notes: NoteItem[] = Array.isArray(data.notes)
      ? data.notes
          .filter(isObject)
          .map((n) => ({
            id: str(n.id) || uid('note'),
            text: str(n.text),
            createdAt: num(n.createdAt, Date.now()),
          }))
          .filter((n) => !!n.text)
      : []
    const legacy = typeof data.text === 'string' ? data.text.trim() : ''
    if (!notes.length && legacy) notes.push({ id: uid('note'), text: legacy, createdAt: Date.now() })
    data.notes = notes
    delete data.text
  }
  if (widget === 'hotsearch' && data) {
    const valid: HotPlatform[] = ['weibo', 'zhihu', 'bilibili', 'baidu']
    const platform = str(data.platform, 'weibo') as HotPlatform
    data.platform = valid.includes(platform) ? platform : 'weibo'
  }

  const card: NavCard = {
    id,
    kind,
    title: str(raw.title, widget ?? community?.name ?? '未命名'),
    w: span.w,
    h: span.h,
    data: data as NavCard['data'],
  }
  if (community) card.community = community
  if (widget) card.widget = widget
  if (widgetId) card.widgetId = widgetId
  if (widgetVersion !== undefined) card.widgetVersion = widgetVersion
  if ((widget || community) && isObject(raw.config)) card.config = { ...raw.config }
  if (raw.size === 'small' || raw.size === 'medium' || raw.size === 'large') card.size = raw.size
  // 兼容上一版错误迁移：天气/下班卡片曾被缩成 2×1，这里一次性恢复 2×2。
  // 高度交给网格行列决定，卡片不再额外外扩；多少行就与多少行图标+文字对齐。
  if (widget === 'weather' && data?.weatherHeightMigrated) {
    card.h = 2
    card.size = 'large'
    const next = { ...(data ?? {}) }
    delete next.weatherHeightMigrated
    card.data = next as NavCard['data']
  }
  if (widget === 'offwork' && data?.offworkHeightMigrated) {
    card.h = 2
    card.size = 'large'
    const next = { ...(data ?? {}) }
    delete next.offworkHeightMigrated
    card.data = next as NavCard['data']
  }
  return card
}

/** v1/v2 带坐标的旧卡片：按原 y、x 升序还原展示顺序（WeTab 密集流的数组语义）。 */
function legacyOrder(a: unknown, b: unknown): number {
  const ya = isObject(a) ? num(a.y, 0) : 0
  const yb = isObject(b) ? num(b.y, 0) : 0
  if (ya !== yb) return ya - yb
  const xa = isObject(a) ? num(a.x, 0) : 0
  const xb = isObject(b) ? num(b.x, 0) : 0
  return xa - xb
}

function normalizeBoard(raw: unknown, usedIds: Set<string>, usedCardIds: Set<string>, version: number): NavBoard | null {
  if (!isObject(raw)) return null
  let id = str(raw.id)
  if (!id || usedIds.has(id)) id = uid('board')
  usedIds.add(id)
  // v3 之前坐标携带顺序信息：先按 y,x 排序再归一化，数组顺序即新展示顺序
  const rawCards = Array.isArray(raw.cards)
    ? (version < 3 ? [...raw.cards].sort(legacyOrder) : raw.cards)
    : []
  const cards = rawCards
    .map((c) => normalizeCard(c, usedCardIds, version))
    .filter((c): c is NavCard => !!c)
  const board: NavBoard = { id, name: str(raw.name, '新画布'), cards }
  if (typeof raw.icon === 'string' && raw.icon) board.icon = raw.icon
  if (typeof raw.wallpaperId === 'string') board.wallpaperId = raw.wallpaperId
  if (typeof raw.customWallpaper === 'string') board.customWallpaper = raw.customWallpaper
  return board
}

function safeHttpUrl(value: unknown): string {
  const url = str(value)
  return /^https?:\/\//i.test(url) ? url : ''
}

function normalizeDockLink(raw: unknown): DockLink | null {
  if (!isObject(raw)) return null
  const url = safeHttpUrl(raw.url)
  if (!url) return null
  const title = str(raw.title, '未命名').trim().slice(0, 24) || '未命名'
  const link: DockLink = { title, url }
  const favicon = safeHttpUrl(raw.favicon)
  if (favicon) link.favicon = favicon
  return link
}

function normalizeSettings(raw: unknown): NavSettings {
  if (!isObject(raw)) return { ...DEFAULT_SETTINGS, dockLinks: DEFAULT_DOCK_LINKS.map((l) => ({ ...l })) }
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
  const validEngines = new Set(SEARCH_ENGINES.map((e) => e.id))
  const engine = str(raw.searchEngine, DEFAULT_SETTINGS.searchEngine)
  const settings: NavSettings = {
    layout: raw.layout === 'simple' ? 'simple' : 'full',
    mode: raw.mode === 'dark' || raw.mode === 'system' ? raw.mode : 'light',
    wallpaperId: str(raw.wallpaperId, DEFAULT_SETTINGS.wallpaperId),
    // 旧存储无该字段：当前是 Bing 的视为自动每日；选了内置/自定义的保持固定
    wallpaperAutoDaily: typeof raw.wallpaperAutoDaily === 'boolean'
      ? raw.wallpaperAutoDaily
      : str(raw.wallpaperId, DEFAULT_SETTINGS.wallpaperId) === 'bing',
    overlay: clamp(num(raw.overlay, DEFAULT_SETTINGS.overlay), 0, 1),
    wallpaperBlur: Math.round(clamp(num(raw.wallpaperBlur, DEFAULT_SETTINGS.wallpaperBlur), 0, 16)),
    cardOpacity: clamp(num(raw.cardOpacity, DEFAULT_SETTINGS.cardOpacity), 0.35, 1),
    cardRadius: Math.round(clamp(num(raw.cardRadius, DEFAULT_SETTINGS.cardRadius), 8, 32)),
    deskColumns: normalizeColumns(num(raw.deskColumns, DEFAULT_SETTINGS.deskColumns)),
    // 旧版默认间距 16px 偏松（图标格已改透明），存量存储里「跟随旧默认」的 16 一次性迁到新默认 8
    // 旧默认间距链（16→8）里的值视为「跟随旧默认」，一次性迁移到当前默认（对齐 itab 30px）
    deskGap: normalizeGap(
      DESK_GAP_LEGACY_DEFAULTS.includes(raw.deskGap as number)
        ? DEFAULT_SETTINGS.deskGap
        : num(raw.deskGap, DEFAULT_SETTINGS.deskGap),
    ),
    // 画布内容区两侧留白（0~160px）；旧存储无此字段自动补默认 72
    deskMargin: Math.round(clamp(num(raw.deskMargin, DEFAULT_SETTINGS.deskMargin), 0, 160)),
    clockOffset: clamp(num(raw.clockOffset, DEFAULT_SETTINGS.clockOffset), 0, 200),
    // 旧默认图标尺寸链（48→56）里的值视为「跟随旧默认」，一次性迁移到当前默认 80（图标填满格子，对齐 itab）
    iconSize: Math.round(
      clamp(
        APP_ICON_SIZE_LEGACY_DEFAULTS.includes(raw.iconSize as number)
          ? DEFAULT_SETTINGS.iconSize
          : num(raw.iconSize, DEFAULT_SETTINGS.iconSize),
        32,
        80,
      ),
    ),
    clockShow: typeof raw.clockShow === 'boolean' ? raw.clockShow : DEFAULT_SETTINGS.clockShow,
    clockBold: typeof raw.clockBold === 'boolean' ? raw.clockBold : DEFAULT_SETTINGS.clockBold,
    clockDateColor: typeof raw.clockDateColor === 'string' ? raw.clockDateColor : '',
    clockShowDate: typeof raw.clockShowDate === 'boolean' ? raw.clockShowDate : DEFAULT_SETTINGS.clockShowDate,
    clockShowSeconds: typeof raw.clockShowSeconds === 'boolean' ? raw.clockShowSeconds : DEFAULT_SETTINGS.clockShowSeconds,
    clockUse24h: typeof raw.clockUse24h === 'boolean' ? raw.clockUse24h : DEFAULT_SETTINGS.clockUse24h,
    clockShowWeek: typeof raw.clockShowWeek === 'boolean' ? raw.clockShowWeek : DEFAULT_SETTINGS.clockShowWeek,
    clockShowLunar: typeof raw.clockShowLunar === 'boolean' ? raw.clockShowLunar : DEFAULT_SETTINGS.clockShowLunar,
    clockShowGanzhi: typeof raw.clockShowGanzhi === 'boolean' ? raw.clockShowGanzhi : DEFAULT_SETTINGS.clockShowGanzhi,
    openLinkNewTab: typeof raw.openLinkNewTab === 'boolean' ? raw.openLinkNewTab : DEFAULT_SETTINGS.openLinkNewTab,
    autoFocusSearch: typeof raw.autoFocusSearch === 'boolean' ? raw.autoFocusSearch : DEFAULT_SETTINGS.autoFocusSearch,
    rememberBoard: typeof raw.rememberBoard === 'boolean' ? raw.rememberBoard : DEFAULT_SETTINGS.rememberBoard,
    loopScroll: typeof raw.loopScroll === 'boolean' ? raw.loopScroll : DEFAULT_SETTINGS.loopScroll,
    iconFontColor: typeof raw.iconFontColor === 'string' ? raw.iconFontColor : '',
    iconBgColor: typeof raw.iconBgColor === 'string' ? raw.iconBgColor : '',
    iconRadius: Math.round(clamp(num(raw.iconRadius, DEFAULT_SETTINGS.iconRadius), 4, 24)),
    showTooltip: typeof raw.showTooltip === 'boolean' ? raw.showTooltip : DEFAULT_SETTINGS.showTooltip,
    searchEngine: validEngines.has(engine as NavSettings['searchEngine'])
      ? (engine as NavSettings['searchEngine'])
      : DEFAULT_SETTINGS.searchEngine,
    leftDockEnabled: typeof raw.leftDockEnabled === 'boolean' ? raw.leftDockEnabled : DEFAULT_SETTINGS.leftDockEnabled,
    sidebarExpanded: typeof raw.sidebarExpanded === 'boolean' ? raw.sidebarExpanded : DEFAULT_SETTINGS.sidebarExpanded,
    bottomDockEnabled: typeof raw.bottomDockEnabled === 'boolean' ? raw.bottomDockEnabled : DEFAULT_SETTINGS.bottomDockEnabled,
    dockMode: raw.dockMode === 'off' || raw.dockMode === 'linked' || raw.dockMode === 'independent'
      ? raw.dockMode
      : (typeof raw.bottomDockEnabled === 'boolean' && !raw.bottomDockEnabled ? 'off' : DEFAULT_SETTINGS.dockMode),
    dockSideBg: typeof raw.dockSideBg === 'string' ? raw.dockSideBg : '',
    trashEnabled: typeof raw.trashEnabled === 'boolean' ? raw.trashEnabled : DEFAULT_SETTINGS.trashEnabled,
    sidebarAutoHide: typeof raw.sidebarAutoHide === 'boolean' ? raw.sidebarAutoHide : DEFAULT_SETTINGS.sidebarAutoHide,
    sidebarPosition: raw.sidebarPosition === 'right' ? 'right' : 'left',
    profilePosition: raw.profilePosition === 'right' ? 'right' : 'left',
    iconBgEnabled: typeof raw.iconBgEnabled === 'boolean' ? raw.iconBgEnabled : DEFAULT_SETTINGS.iconBgEnabled,
    dockLinks: Array.isArray(raw.dockLinks)
      ? raw.dockLinks.map(normalizeDockLink).filter((l): l is DockLink => !!l).slice(0, 12)
      : DEFAULT_DOCK_LINKS.map((l) => ({ ...l })),
  }
  if (typeof raw.customWallpaper === 'string') settings.customWallpaper = raw.customWallpaper
  const bingUrl = safeHttpUrl(raw.bingWallpaper)
  if (bingUrl) settings.bingWallpaper = bingUrl
  if (typeof raw.bingWallpaperDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.bingWallpaperDate)) {
    settings.bingWallpaperDate = raw.bingWallpaperDate
  }
  return settings
}

/** 把任意输入收敛为合法 NavState；结构完全不可用时返回默认状态。 */
export function normalizeState(raw: unknown): NavState {
  if (!isObject(raw)) return createDefaultState()
  // v1（12 列大坐标）/ v2（网格坐标）统一迁移到 v3 顺序数组语义
  const version = typeof raw.version === 'number' ? raw.version : 1
  const usedBoardIds = new Set<string>()
  const usedCardIds = new Set<string>()
  const boards = Array.isArray(raw.boards)
    ? raw.boards
        .map((b) => normalizeBoard(b, usedBoardIds, usedCardIds, version))
        .filter((b): b is NavBoard => !!b)
    : []
  // 默认链接审查清理（失效/冷门移除 + 改版旧链规范域名），只影响精确命中的预置链接
  migrateDefaultLinks(boards)

  // 允许空画布（用户删光卡片），但至少要有一个面板，否则 UI 无处落脚
  if (boards.length === 0) {
    const fallback = createDefaultState()
    // 保留导入的个性化设置，只补默认面板
    return { ...fallback, settings: normalizeSettings(raw.settings) }
  }

  const activeBoardId = boards.some((b) => b.id === raw.activeBoardId)
    ? str(raw.activeBoardId)
    : boards[0].id

  const state: NavState = {
    version: STATE_VERSION, // 迁移/归一化后一律输出当前版本
    syncVersion: typeof raw.syncVersion === 'number' && Number.isFinite(raw.syncVersion) && raw.syncVersion >= 0
      ? Math.floor(raw.syncVersion)
      : 0,
    boards,
    activeBoardId,
    settings: normalizeSettings(raw.settings),
  }
  if (typeof raw.savedAt === 'number') state.savedAt = raw.savedAt
  return state
}

/** 本地是否已有保存过的布局数据（首次使用引导判断用；key 可传 scopedKey(sub)）。 */
export function hasStoredState(adapter: StorageAdapter = browserStorage(), key = STORAGE_KEY): boolean {
  try {
    return !!adapter.getItem(key)
  } catch {
    return false
  }
}

/** 检测旧数据里是否仍内嵌社区组件源码（旧版卡片把整个 `.widget` 存在 source 字段）。 */
function hasLegacyCommunitySource(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasLegacyCommunitySource)
  if (!isObject(value)) return false
  if (isObject(value.community) && typeof value.community.source === 'string') return true
  return Object.values(value).some(hasLegacyCommunitySource)
}

/** 读取本地状态；没有记录或解析失败时返回默认状态。key 可传 scopedKey(sub) 实现按用户隔离。 */
export function loadState(adapter: StorageAdapter = browserStorage(), key = STORAGE_KEY): NavState {
  try {
    const text = adapter.getItem(key)
    if (!text) return createDefaultState()
    const parsed = JSON.parse(text) as unknown
    const state = normalizeState(parsed)
    // 旧版社区卡片曾把源码写进 localStorage；归一化已剥离，这里顺手把清理结果落盘。
    if (hasLegacyCommunitySource(parsed)) {
      try {
        adapter.setItem(key, JSON.stringify({
          ...state,
          version: STATE_VERSION,
          savedAt: state.savedAt ?? Date.now(),
        }))
      } catch { /* 清理失败不阻断页面；下次真实保存仍会写回无源码版本 */ }
    }
    return state
  } catch {
    return createDefaultState()
  }
}

/**
 * 保存状态，返回保存后的状态。
 * savedAt 由调用方决定：只有真实内容变更才传新时间戳；普通回写传旧值，避免
 * 「最后修改时间」被无意义的落盘刷新。不传时兼容旧行为，使用当前时间。
 */
export function saveState(
  state: NavState,
  adapter: StorageAdapter = browserStorage(),
  key = STORAGE_KEY,
  savedAt?: number,
): NavState {
  const next: NavState = {
    ...state,
    savedAt: savedAt ?? Date.now(),
    version: STATE_VERSION,
  }
  try {
    adapter.setItem(key, JSON.stringify(next))
  } catch (e) {
    const msg = e instanceof Error ? e.message : ''
    throw new Error(/quota|exceed|storage/i.test(msg)
      ? '本地存储空间不足：请换用更小的自定义壁纸，或导出备份后清理旧数据。'
      : '本地保存失败，请检查浏览器存储权限。')
  }
  return next
}

/** 导出为可读 JSON 备份文件文本。 */
export function exportJson(state: NavState): string {
  return JSON.stringify({ ...state, version: STATE_VERSION, savedAt: Date.now() }, null, 2)
}

/** 从备份文本恢复；格式错误时抛出可直接展示的错误。 */
export function importJson(text: string): NavState {
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch {
    throw new Error('JSON 解析失败，请确认选择的是本应用导出的备份文件。')
  }
  if (!isObject(raw) || !Array.isArray(raw.boards)) {
    throw new Error('文件结构不正确：缺少 boards 画布数据。')
  }
  return normalizeState(raw)
}
