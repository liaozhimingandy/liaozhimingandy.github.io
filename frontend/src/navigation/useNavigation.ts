/**
 * 导航首页状态编排：单一 ref 持有全部画布数据，所有变更走这里并自动落盘。
 *
 * 为什么不用 Pinia：工程现有状态管理是 composable + 模块级单例（usePortalStore 等），
 * 这里保持一致；本 composable 在 NavHomeView 内创建，离开页面即释放，不污染全局。
 */
import { computed, ref, type Ref } from 'vue'
import { createDefaultState, createEmptyState, initialWidgetData, uid, wallpaperCss } from './defaults.ts'
import {
  browserStorage, exportJson, importJson, loadState, normalizeState, saveState, scopedKey, STORAGE_KEY,
} from './storage.ts'
import type {
  CardData, CommunityWidgetRef, DockLink, FolderCardData, LinkCardData, NavBoard, NavCard, NavSettings, NavState, WidgetKind,
} from './types.ts'
import { SIZE_TO_GRID, WIDGET_DESCRIPTORS, type CardSize } from './types.ts'
import { migrateSystemWidgetCards } from './system-widgets.ts'
import { resolveFavicon } from './metadata.ts'
import { stateFingerprint } from './syncFingerprint.ts'
import { officialWidgetByKey } from '../widgets/official-widgets.ts'
import type { WidgetPackage } from '../services/widgets.ts'

/** 数据变动记录的一条快照（最多保留 20 个时间节点）。 */
export interface HistoryEntry {
  time: number
  boards: number
  cards: number
  snapshot: string
}

export function useNavigation() {
  // 存储作用域（千人千面）：默认匿名全局 key，登录后 setUserScope 切到用户专属 key
  let scopeKey = STORAGE_KEY
  const loaded = loadState(browserStorage(), scopeKey)
  // 「保留上次查看的分类」关闭时：每次进入都回到第一个分类（对齐 TabPlus 常规设置）
  if (!loaded.settings.rememberBoard && loaded.boards[0]) {
    loaded.activeBoardId = loaded.boards[0].id
  }
  const state: Ref<NavState> = ref(loaded)
  /**
   * 上次落盘的内容指纹（排除 savedAt/syncVersion/activeBoardId）。
   * 只有真实内容变化才递增 syncVersion、刷新 savedAt——普通回写（页面刷新、
   * 切分类、维护任务）不得把「最后修改时间/版本号」虚增。
   */
  let persistedFingerprint = stateFingerprint(state.value)
  const editing = ref(false)
  const selectedCardId = ref<string | null>(null)
  const saveError = ref('')
  const lastSavedAt = ref(state.value.savedAt ?? 0)
  let saveTimer: ReturnType<typeof setTimeout> | null = null

  const activeBoard = computed<NavBoard>(() =>
    state.value.boards.find((b) => b.id === state.value.activeBoardId) ?? state.value.boards[0],
  )
  const cards = computed(() => activeBoard.value?.cards ?? [])
  const settings = computed(() => state.value.settings)

  // 跟随系统主题：仅在 mode === 'system' 时生效，切换系统外观即时响应
  const schemeQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null
  const systemDark = ref(schemeQuery?.matches ?? false)
  const onSchemeChange = (e: MediaQueryListEvent): void => { systemDark.value = e.matches }
  schemeQuery?.addEventListener?.('change', onSchemeChange)
  const effectiveMode = computed<'light' | 'dark'>(() =>
    settings.value.mode === 'system' ? (systemDark.value ? 'dark' : 'light') : settings.value.mode,
  )

  const backgroundStyle = computed(() => ({
    background: wallpaperCss(
      settings.value.wallpaperId,
      settings.value.customWallpaper,
      settings.value.bingWallpaper,
    ),
    filter: `blur(${settings.value.wallpaperBlur}px)`,
    transform: settings.value.wallpaperBlur ? 'scale(1.04)' : 'none',
  }))

  /**
   * 立即保存；失败信息留在 saveError 供 UI 提示。
   * bumpVersion=true（默认）：内容指纹变化时 syncVersion+1、savedAt=当前时间，
   * 作为跨设备冲突比较的权威依据。bumpVersion=false：应用云端/历史恢复结果，
   * 原样保留远端版本与修改时间，不把自己伪装成「更新的一次修改」。
   */
  function persist(bumpVersion = true): boolean {
    try {
      const nextFingerprint = stateFingerprint(state.value)
      const changed = nextFingerprint !== persistedFingerprint
      let next = state.value
      let savedAt = state.value.savedAt
      if (bumpVersion && changed) {
        next = {
          ...next,
          syncVersion: (next.syncVersion ?? 0) + 1,
          savedAt: Date.now(),
        }
        savedAt = next.savedAt
      } else if (!bumpVersion) {
        savedAt = next.savedAt
      }
      state.value = saveState(next, browserStorage(), scopeKey, savedAt)
      persistedFingerprint = stateFingerprint(state.value)
      lastSavedAt.value = state.value.savedAt ?? Date.now()
      saveError.value = ''
      pushHistory()
      return true
    } catch (e) {
      saveError.value = e instanceof Error ? e.message : '保存失败'
      return false
    }
  }

  // ---- 数据变动记录（对齐 TabPlus：恢复到历史变更时间节点）----
  const HISTORY_KEY = 'nav_change_history'
  const HISTORY_LIMIT = 20
  const changeHistory = ref<HistoryEntry[]>(loadHistory())

  function loadHistory(): HistoryEntry[] {
    try {
      const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as HistoryEntry[]
      return Array.isArray(raw) ? raw.slice(0, HISTORY_LIMIT) : []
    } catch {
      return []
    }
  }

  /** 每次落盘前快照一份（内容无变化则跳去重），最多保留 20 个时间节点。 */
  function pushHistory(): void {
    try {
      const snapshot = JSON.stringify(state.value)
      if (changeHistory.value[0]?.snapshot === snapshot) return
      const cards = state.value.boards.reduce((sum, b) => sum + b.cards.length, 0)
      changeHistory.value = [
        { time: Date.now(), boards: state.value.boards.length, cards, snapshot },
        ...changeHistory.value,
      ].slice(0, HISTORY_LIMIT)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(changeHistory.value))
    } catch { /* 历史记录失败不影响主流程 */ }
  }

  /** 恢复到某个历史时间节点（恢复动作本身也会生成一条新记录，可撤销）。 */
  function restoreHistory(time: number): boolean {
    const hit = changeHistory.value.find((h) => h.time === time)
    if (!hit) return false
    try {
      const parsed = JSON.parse(hit.snapshot) as unknown
      const next = normalizeState(parsed)
      if (!next.settings.rememberBoard && next.boards[0]) next.activeBoardId = next.boards[0].id
      state.value = next
      persist()
      return true
    } catch {
      return false
    }
  }

  /** 设置类高频变更用防抖，避免拖动滑块时反复写 localStorage。 */
  function persistSoon(delay = 250): void {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => { saveTimer = null; persist() }, delay)
  }

  function mutateBoard(boardId: string, fn: (board: NavBoard) => void): void {
    const board = state.value.boards.find((b) => b.id === boardId)
    if (!board) return
    fn(board)
    persist()
  }

  // ---- 模式 ----
  function enterEdit(): void {
    editing.value = true
    selectedCardId.value = null
  }
  function exitEdit(): void {
    editing.value = false
    selectedCardId.value = null
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
    persist() // 退出编辑强制落盘（需求：退出编辑自动保存布局）
  }
  function toggleEdit(): void {
    if (editing.value) exitEdit()
    else enterEdit()
  }

  // ---- 画布（多面板）----
  function setActiveBoard(id: string): void {
    if (!state.value.boards.some((b) => b.id === id)) return
    state.value.activeBoardId = id
    selectedCardId.value = null
    persist()
  }
  function addBoard(name: string, icon?: string): string {
    const id = uid('board')
    const board: NavBoard = { id, name: name.trim() || `画布 ${state.value.boards.length + 1}`, cards: [] }
    if (icon) board.icon = icon
    state.value.boards.push(board)
    state.value.activeBoardId = id
    persist()
    return id
  }
  function renameBoard(id: string, name: string, icon?: string): void {
    mutateBoard(id, (b) => {
      if (name.trim()) b.name = name.trim()
      if (icon !== undefined) {
        if (icon) b.icon = icon
        else delete b.icon
      }
    })
  }
  function removeBoard(id: string): void {
    if (state.value.boards.length <= 1) return // 至少保留一个画布
    const idx = state.value.boards.findIndex((b) => b.id === id)
    if (idx < 0) return
    state.value.boards.splice(idx, 1)
    if (state.value.activeBoardId === id) {
      state.value.activeBoardId = state.value.boards[Math.max(0, idx - 1)].id
    }
    persist()
  }

  // ---- 卡片 ----
  // 密集流语义：新卡片追加到数组尾部，浏览器 row dense 自动装箱填补空隙。
  function addLinkCard(input: {
    url: string; title?: string; favicon?: string; group?: string
    desc?: string; textIcon?: string; iconBg?: string
  }): string {
    const card: NavCard = {
      id: uid('link'),
      kind: 'link',
      title: input.title || input.url,
      w: 1,
      h: 1,
      size: 'small',
      data: {
        url: input.url,
        siteTitle: input.title,
        favicon: input.favicon,
        group: input.group,
        desc: input.desc,
        textIcon: input.textIcon,
        iconBg: input.iconBg,
      } satisfies LinkCardData,
    }
    mutateBoard(activeBoard.value.id, (b) => { b.cards.push(card) })
    // 维护期自动匹配图标：添加时未带 favicon 就后台探测候选链，成功后持久化进卡片数据
    if (!input.favicon && input.url) void repairLinkFavicon(activeBoard.value.id, card.id, input.url)
    return card.id
  }

  function addWidgetCard(kind: WidgetKind): string {
    const descriptor = WIDGET_DESCRIPTORS.find((w) => w.kind === kind)
    const definition = officialWidgetByKey(kind)
    const size: CardSize = descriptor?.defaultSize ?? (definition?.defaultSize as CardSize | undefined) ?? 'medium'
    const grid = SIZE_TO_GRID[size]
    const card: NavCard = {
      id: uid('w'),
      kind: 'widget',
      widget: kind,
      ...(definition ? { widgetId: definition.id, widgetVersion: definition.version } : {}),
      title: descriptor?.label ?? definition?.name ?? kind,
      w: grid.w,
      h: grid.h,
      size,
      data: initialWidgetData(kind),
    }
    mutateBoard(activeBoard.value.id, (b) => { b.cards.push(card) })
    return card.id
  }

  /**
   * 添加社区已发布组件：卡片只保存组件包 id、版本和 Manifest 配置；
   * `.widget` 源码由 LitWidgetCell 在渲染时从后端脚本接口加载。
   */
  function addCommunityWidget(widget: CommunityWidgetRef, size: CardSize = 'medium'): string {
    const grid = SIZE_TO_GRID[size]
    const card: NavCard = {
      id: uid('w'),
      kind: 'widget',
      title: widget.name,
      community: { ...widget },
      w: grid.w,
      h: grid.h,
      size,
      data: {},
    }
    mutateBoard(activeBoard.value.id, (b) => { b.cards.push(card) })
    return card.id
  }

  /**
   * 启动迁移：除时钟 / 下班倒计时 / 天气预报外，历史 `widget` 卡片改为
   * 后台系统组件引用。源码不写入卡片，运行时按 packageId + version 拉取。
   */
  function migrateSystemWidgets(packages: WidgetPackage[]): number {
    const changed = migrateSystemWidgetCards(state.value.boards, packages)
    if (changed) persist()
    return changed
  }

  function updateCard(id: string, patch: Partial<NavCard>): void {    mutateBoard(activeBoard.value.id, (b) => {
      const idx = b.cards.findIndex((c) => c.id === id)
      if (idx >= 0) b.cards[idx] = { ...b.cards[idx], ...patch, id }
    })
  }

  /** 更新卡片内的业务数据（便签、纪念日、文件夹链接等）。 */
  function updateCardData(id: string, data: CardData): void {
    mutateBoard(activeBoard.value.id, (b) => {
      const idx = b.cards.findIndex((c) => c.id === id)
      if (idx >= 0) b.cards[idx] = { ...b.cards[idx], data }
    })
  }

  function removeCard(id: string): void {
    mutateBoard(activeBoard.value.id, (b) => {
      b.cards = b.cards.filter((c) => c.id !== id)
    })
    if (selectedCardId.value === id) selectedCardId.value = null
  }

  /** 右键「复制卡片」：深拷贝业务数据，追加到数组尾部由密集流自动装箱。 */
  function duplicateCard(id: string): string | null {
    const source = cards.value.find((c) => c.id === id)
    if (!source) return null
    const clone: NavCard = {
      ...source,
      id: uid(source.kind === 'link' ? 'link' : 'w'),
      title: `${source.title} 副本`,
      data: source.data ? JSON.parse(JSON.stringify(source.data)) as CardData : undefined,
    }
    mutateBoard(activeBoard.value.id, (b) => { b.cards.push(clone) })
    return clone.id
  }

  /**
   * 拖拽重排回写（HTML5 drag 过程中实时调用）：
   * WeTab 密集流语义 —— 数组顺序即展示顺序，只重排、不做任何坐标换算。
   * 高频调用走防抖落盘，拖拽结束/退出编辑时强制 persist。
   */
  function reorderCards(list: NavCard[]): void {
    const board = state.value.boards.find((b) => b.id === activeBoard.value.id)
    if (!board || list.length !== board.cards.length) return
    board.cards = list
    persistSoon()
  }

  /** 拖拽右下手柄按格子步进调整 span（w/h 档位），防抖落盘。 */
  function resizeCardSpan(id: string, w: number, h: number): void {
    mutateBoard(activeBoard.value.id, (b) => {
      const card = b.cards.find((c) => c.id === id)
      if (!card) return
      card.w = Math.max(1, Math.round(w))
      card.h = Math.max(1, Math.round(h))
      if (card.w > 1 || card.h > 1) card.size = card.w >= 2 && card.h >= 2 ? 'large' : 'medium'
      else card.size = 'small'
    })
  }

  /**
   * 拖拽图标卡片到文件夹卡片上 = 收纳进文件夹（用户要求的归纳整理）：
   * 把链接卡片的标题/URL/favicon 追加进文件夹 links，并从画布移除原卡片。
   * 只允许链接卡片入文件夹（小组件不收）；同卡片忽略。
   */
  function moveCardIntoFolder(sourceId: string, folderId: string): boolean {
    const board = state.value.boards.find((b) => b.id === activeBoard.value.id)
    if (!board) return false
    const src = board.cards.find((c) => c.id === sourceId)
    const folder = board.cards.find((c) => c.id === folderId)
    if (!src || !folder) return false
    if (folder.widget !== 'folder' || src.kind !== 'link' || src.id === folderId) return false
    const link = (src.data ?? {}) as LinkCardData
    if (!link.url) return false
    const fd = (folder.data ?? {}) as FolderCardData
    folder.data = {
      ...fd,
      links: [...(fd.links ?? []), { title: src.title, url: link.url, favicon: link.favicon }],
    } satisfies FolderCardData
    board.cards = board.cards.filter((c) => c.id !== sourceId)
    if (selectedCardId.value === sourceId) selectedCardId.value = null
    persist()
    return true
  }

  /**
   * 文件夹里的图标拖回画布（用户要求支持拖出）：
   * 从文件夹 links 中按 URL 移除，并在画布新建对应链接卡片（密集流自动装箱）。
   */
  function moveLinkOutOfFolder(
    folderId: string,
    link: { url: string; title?: string; favicon?: string },
  ): boolean {
    const board = state.value.boards.find((b) => b.id === activeBoard.value.id)
    if (!board) return false
    const folder = board.cards.find((c) => c.id === folderId && c.widget === 'folder')
    if (!folder) return false
    const fd = (folder.data ?? {}) as FolderCardData
    const list = fd.links ?? []
    if (!list.some((l) => l.url === link.url)) return false
    folder.data = { ...fd, links: list.filter((l) => l.url !== link.url) } satisfies FolderCardData
    addLinkCard({ url: link.url, title: link.title, favicon: link.favicon })
    return true
  }

  /**
   * 一键整理（苹果风格）：稳定分区 —— 大件组件排前面，1x1 图标跟在后面，
   * 浏览器 row dense 自动装箱即得到 mac 桌面式紧密布局（无需坐标计算）。
   */
  function arrangeAppleStyle(): void {
    mutateBoard(activeBoard.value.id, (b) => {
      const isIcon = (c: NavCard): boolean => c.w <= 1 && c.h <= 1
      b.cards = [...b.cards.filter((c) => !isIcon(c)), ...b.cards.filter(isIcon)]
    })
  }

  // ---- 个性化 ----
  function updateSettings(patch: Partial<NavSettings>): void {
    state.value.settings = { ...state.value.settings, ...patch }
    persistSoon()
  }

  /** 拖入底部 Dock：按 URL 去重，最多 12 个。 */
  function addDockLink(link: DockLink): void {
    const links = state.value.settings.dockLinks.filter((l) => l.url !== link.url)
    updateSettings({ dockLinks: [...links, link].slice(0, 12) })
    // 维护期自动匹配图标：Dock 入口同样落定图标地址
    if (!link.favicon && link.url) void repairDockFavicon(link.url)
  }

  // ---- favicon 维护期自动匹配（渲染层候选链保留为兜底）----
  /** 批量探测并发上限：探测已是「全候选并行竞速」（单卡 3s 封顶），8 路卡片级并发 100 条约 40s 落定。 */
  const FAVICON_PROBE_CONCURRENCY = 8

  /** 探测单个链接卡片可用图标并持久化（卡片已被删/换 URL 时不写回）。 */
  async function repairLinkFavicon(boardId: string, cardId: string, url: string): Promise<void> {
    const found = await resolveFavicon(url)
    if (!found) return
    mutateBoard(boardId, (b) => {
      const target = b.cards.find((c) => c.id === cardId)
      if (target?.kind !== 'link') return
      const data = (target.data ?? {}) as LinkCardData
      if (data.url !== url || data.favicon) return // 已换址/已带图标则不覆盖
      target.data = { ...data, favicon: found }
    })
  }

  /** 探测单个 Dock 入口图标并持久化（仍缺图标时才写回）。 */
  async function repairDockFavicon(url: string): Promise<void> {
    const found = await resolveFavicon(url)
    if (!found) return
    const links = state.value.settings.dockLinks
    if (!links.some((l) => l.url === url && !l.favicon)) return
    updateSettings({ dockLinks: links.map((l) => (l.url === url ? { ...l, favicon: found } : l)) })
  }

  /**
   * 启动修复：扫描全部画布的链接卡片与 Dock 入口，缺图标的后台探测并持久化。
   * 每个图标一旦落定就不再重复计算，渲染层只在数据缺失时才走实时候选链。
   */
  async function repairMissingFavicons(): Promise<void> {
    const tasks: Array<() => Promise<void>> = []
    for (const b of state.value.boards) {
      for (const c of b.cards) {
        if (c.kind !== 'link') continue
        const data = (c.data ?? {}) as LinkCardData
        if (!data.url || data.favicon) continue
        tasks.push(() => repairLinkFavicon(b.id, c.id, data.url))
      }
    }
    for (const l of state.value.settings.dockLinks) {
      if (!l.url || l.favicon) continue
      tasks.push(() => repairDockFavicon(l.url))
    }
    let cursor = 0
    const worker = async (): Promise<void> => {
      while (cursor < tasks.length) {
        const task = tasks[cursor++]
        try { await task() } catch { /* 单个失败不阻断整体 */ }
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(FAVICON_PROBE_CONCURRENCY, tasks.length) }, () => worker()),
    )
  }

  function removeDockLink(url: string): void {
    updateSettings({ dockLinks: state.value.settings.dockLinks.filter((l) => l.url !== url) })
  }

  /** Dock 图标拖拽排序：按索引移动并持久化，URL 唯一，不影响图标修复逻辑。 */
  function reorderDockLinks(from: number, to: number): void {
    const links = [...state.value.settings.dockLinks]
    if (from === to || from < 0 || to < 0 || from >= links.length || to >= links.length) return
    const [moved] = links.splice(from, 1)
    if (!moved) return
    links.splice(to, 0, moved)
    updateSettings({ dockLinks: links })
  }

  /** 离开导航页时解绑系统主题监听。 */
  function dispose(): void {
    schemeQuery?.removeEventListener?.('change', onSchemeChange)
  }

  // ---- 备份 / 恢复 ----
  function downloadBackup(): string {
    const text = exportJson(state.value)
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `also-nav-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    return text
  }

  /**
   * 应用远端配置（云端拉取 / 合并结果）：保留远端 syncVersion 与 savedAt，
   * 不触发本地版本自增，否则设备会立刻把自己当成「比云端更新」。
   * 仅写入当前账号作用域，不改动登录态。
   */
  function applyRemoteState(remote: NavState): void {
    state.value = normalizeState(remote)
    selectedCardId.value = null
    persist(false)
  }

  function restoreBackup(text: string): boolean {
    try {
      const next = importJson(text)
      state.value = next
      selectedCardId.value = null
      persist()
      return true
    } catch (e) {
      saveError.value = e instanceof Error ? e.message : '导入失败'
      return false
    }
  }

  function resetAll(): void {
    state.value = createDefaultState()
    selectedCardId.value = null
    persist()
  }

  /**
   * 应用初始模式（首次使用引导 / 设置里切换）：
   *  - 'empty'：极简单模式，只有一块空画布 + 空 Dock，用户自己添加；
   *  - 'default'：默认模式，内置分类与常用网址，后续可自由自定义。
   * 选择结果立即落盘（当前作用域），下次进入不再弹引导。
   */
  function initLayout(mode: 'empty' | 'default'): void {
    state.value = mode === 'empty' ? createEmptyState() : createDefaultState()
    selectedCardId.value = null
    persist()
  }

  /**
   * 千人千面：切换本地存储作用域（登录用户专属 key）。
   *  - 目标作用域已有数据 → 直接加载该用户的布局；
   *  - 登录作用域为空 → 从匿名底稿（STORAGE_KEY）迁移一份作为初始布局，
   *    没有底稿则保持默认数据；云端恢复由 NavHomeView 在切换后按需执行。
   */
  function setUserScope(sub: string | null): void {
    const key = scopedKey(sub)
    if (key === scopeKey) return
    scopeKey = key
    const adapter = browserStorage()
    if (adapter.getItem(key)) {
      const scoped = loadState(adapter, key)
      if (!scoped.settings.rememberBoard && scoped.boards[0]) {
        scoped.activeBoardId = scoped.boards[0].id
      }
      state.value = scoped
    } else if (sub) {
      const base = adapter.getItem(STORAGE_KEY)
      if (base) adapter.setItem(key, base)
      state.value = loadState(adapter, key)
    } else {
      state.value = loadState(adapter, key)
    }
    selectedCardId.value = null
    persistedFingerprint = stateFingerprint(state.value)
    lastSavedAt.value = state.value.savedAt ?? 0
  }

  /** 当前存储作用域 key（云端同步判断本地是否有数据时要用同一个 key）。 */
  function currentScopeKey(): string {
    return scopeKey
  }

  return {
    state, editing, selectedCardId, saveError, lastSavedAt,
    activeBoard, cards, settings, backgroundStyle, effectiveMode,
    enterEdit, exitEdit, toggleEdit,
    setActiveBoard, addBoard, renameBoard, removeBoard,
    addLinkCard, addWidgetCard, addCommunityWidget, migrateSystemWidgets, updateCard, updateCardData, removeCard, duplicateCard,
    repairMissingFavicons,
    reorderCards, resizeCardSpan, arrangeAppleStyle, moveCardIntoFolder, moveLinkOutOfFolder,
    changeHistory, restoreHistory,
    updateSettings, addDockLink, removeDockLink, reorderDockLinks, dispose,
    downloadBackup, restoreBackup, applyRemoteState, resetAll, initLayout, persist,
    setUserScope, currentScopeKey,
  }
}

export type Navigation = ReturnType<typeof useNavigation>
