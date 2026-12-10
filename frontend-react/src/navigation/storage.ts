import { createDefaultState, DEFAULT_SETTINGS, STATE_VERSION, STORAGE_KEY, uid } from './defaults'
import type { NavBoard, NavCard, NavSettings, NavState, WidgetKind } from './types'

const VALID_WIDGETS = new Set<WidgetKind>([
  'clock', 'weather', 'hotsearch', 'note', 'anniversary', 'folder',
  'todo', 'ai', 'quote', 'offwork', 'bigclock', 'numcn',
])

export function scopedKey(sub?: string | null): string {
  return sub ? `${STORAGE_KEY}:u:${sub}` : STORAGE_KEY
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}
function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}
function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function normalizeCard(raw: unknown): NavCard | null {
  if (!isObject(raw)) return null
  const kind = raw.kind === 'widget' ? 'widget' : raw.kind === 'link' ? 'link' : null
  if (!kind) return null
  let widget: WidgetKind | undefined
  if (kind === 'widget') {
    const candidate = str(raw.widget) as WidgetKind
    widget = VALID_WIDGETS.has(candidate) ? candidate : 'clock'
  }
  const w = Math.max(1, Math.min(4, Math.round(num(raw.w, 1))))
  const h = Math.max(1, Math.min(4, Math.round(num(raw.h, 1))))
  return {
    id: str(raw.id) || uid('c'),
    kind,
    title: str(raw.title, widget ?? '未命名'),
    ...(widget ? { widget } : {}),
    w,
    h,
    size: raw.size === 'small' || raw.size === 'medium' || raw.size === 'large'
      ? raw.size
      : w <= 1 && h <= 1 ? 'small' : w >= 2 && h >= 2 ? 'large' : 'medium',
    data: isObject(raw.data) ? { ...raw.data } : undefined,
  } as NavCard
}

function normalizeBoard(raw: unknown): NavBoard | null {
  if (!isObject(raw)) return null
  const cards = Array.isArray(raw.cards) ? raw.cards.map(normalizeCard).filter((c): c is NavCard => !!c) : []
  // 同一分类内只保留第一个相同网址，旧数据里的重复链接在加载时自动去重。
  const seen = new Set<string>()
  const uniqueCards = cards.filter((card) => {
    if (card.kind !== 'link') return true
    const key = str(card.data?.url).trim().replace(/\/+$/, '')
    if (!key) return true
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const board: NavBoard = {
    id: str(raw.id) || uid('board'),
    name: str(raw.name, '新画布'),
    cards: uniqueCards,
  }
  if (str(raw.icon)) board.icon = str(raw.icon)
  if (str(raw.wallpaperId)) board.wallpaperId = str(raw.wallpaperId)
  if (str(raw.customWallpaper)) board.customWallpaper = str(raw.customWallpaper)
  return board
}

function normalizeDock(raw: unknown): NavSettings['dockLinks'] {
  if (!Array.isArray(raw)) return DEFAULT_SETTINGS.dockLinks.map((l) => ({ ...l }))
  return raw
    .filter(isObject)
    .map((item) => {
      const url = str(item.url)
      if (!/^https?:\/\//i.test(url)) return null
      return {
        title: str(item.title, '未命名').slice(0, 24),
        url,
        ...(str(item.favicon) ? { favicon: str(item.favicon) } : {}),
      }
    })
    .filter((x): x is { title: string; url: string; favicon?: string } => !!x)
    .slice(0, 12)
}

function normalizeSettings(raw: unknown): NavSettings {
  const source = isObject(raw) ? raw : {}
  const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)
  return {
    ...DEFAULT_SETTINGS,
    ...source,
    layout: source.layout === 'simple' ? 'simple' : 'full',
    mode: source.mode === 'dark' || source.mode === 'light' ? source.mode : 'system',
    wallpaperId: str(source.wallpaperId, DEFAULT_SETTINGS.wallpaperId),
    overlay: clamp(num(source.overlay, DEFAULT_SETTINGS.overlay), 0, 1),
    wallpaperBlur: Math.round(clamp(num(source.wallpaperBlur, DEFAULT_SETTINGS.wallpaperBlur), 0, 16)),
    cardOpacity: clamp(num(source.cardOpacity, DEFAULT_SETTINGS.cardOpacity), 0.35, 1),
    cardRadius: Math.round(clamp(num(source.cardRadius, DEFAULT_SETTINGS.cardRadius), 8, 32)),
    deskColumns: Math.round(clamp(num(source.deskColumns, DEFAULT_SETTINGS.deskColumns), 0, 14)),
    deskGap: Math.round(clamp(num(source.deskGap, DEFAULT_SETTINGS.deskGap), 6, 24)),
    deskMargin: Math.round(clamp(num(source.deskMargin, DEFAULT_SETTINGS.deskMargin), 0, 160)),
    clockOffset: clamp(num(source.clockOffset, DEFAULT_SETTINGS.clockOffset), 0, 200),
    iconSize: Math.round(clamp(num(source.iconSize, DEFAULT_SETTINGS.iconSize), 32, 80)),
    clockShow: bool(source.clockShow, DEFAULT_SETTINGS.clockShow),
    clockBold: bool(source.clockBold, DEFAULT_SETTINGS.clockBold),
    clockShowDate: bool(source.clockShowDate, DEFAULT_SETTINGS.clockShowDate),
    clockShowSeconds: bool(source.clockShowSeconds, DEFAULT_SETTINGS.clockShowSeconds),
    clockUse24h: bool(source.clockUse24h, DEFAULT_SETTINGS.clockUse24h),
    clockShowWeek: bool(source.clockShowWeek, DEFAULT_SETTINGS.clockShowWeek),
    openLinkNewTab: bool(source.openLinkNewTab, DEFAULT_SETTINGS.openLinkNewTab),
    autoFocusSearch: bool(source.autoFocusSearch, DEFAULT_SETTINGS.autoFocusSearch),
    rememberBoard: bool(source.rememberBoard, DEFAULT_SETTINGS.rememberBoard),
    showTooltip: bool(source.showTooltip, DEFAULT_SETTINGS.showTooltip),
    sidebarExpanded: bool(source.sidebarExpanded, DEFAULT_SETTINGS.sidebarExpanded),
    bottomDockEnabled: bool(source.bottomDockEnabled, DEFAULT_SETTINGS.bottomDockEnabled),
    dockMode: source.dockMode === 'off' || source.dockMode === 'linked' ? source.dockMode : 'independent',
    sidebarPosition: source.sidebarPosition === 'right' ? 'right' : 'left',
    profilePosition: source.profilePosition === 'right' ? 'right' : 'left',
    iconBgEnabled: bool(source.iconBgEnabled, DEFAULT_SETTINGS.iconBgEnabled),
    dockLinks: normalizeDock(source.dockLinks ?? DEFAULT_SETTINGS.dockLinks),
  } as NavSettings
}

export function normalizeState(raw: unknown): NavState {
  if (!isObject(raw)) return createDefaultState()
  const boards = Array.isArray(raw.boards)
    ? raw.boards.map(normalizeBoard).filter((b): b is NavBoard => !!b)
    : []
  if (!boards.length) return { ...createDefaultState(), settings: normalizeSettings(raw.settings) }
  const activeBoardId = boards.some((b) => b.id === raw.activeBoardId) ? str(raw.activeBoardId) : boards[0].id
  return {
    version: STATE_VERSION,
    syncVersion: Math.max(0, Math.round(num(raw.syncVersion, 0))),
    boards,
    activeBoardId,
    settings: normalizeSettings(raw.settings),
    ...(typeof raw.savedAt === 'number' ? { savedAt: raw.savedAt } : {}),
  }
}

export function loadState(key = STORAGE_KEY): NavState {
  try {
    const text = localStorage.getItem(key)
    return text ? normalizeState(JSON.parse(text)) : createDefaultState()
  } catch {
    return createDefaultState()
  }
}

export function saveState(state: NavState, key = STORAGE_KEY): NavState {
  const next = { ...state, version: STATE_VERSION, savedAt: Date.now() }
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    throw new Error('本地存储空间不足，请更换更小的壁纸或清理旧数据。')
  }
  return next
}

export function exportJson(state: NavState): string {
  return JSON.stringify({ ...state, version: STATE_VERSION, savedAt: Date.now() }, null, 2)
}

export function importJson(text: string): NavState {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('JSON 解析失败，请确认选择的是本应用导出的备份文件。')
  }
  if (!isObject(parsed) || !Array.isArray(parsed.boards)) throw new Error('文件结构不正确：缺少画布数据。')
  return normalizeState(parsed)
}
