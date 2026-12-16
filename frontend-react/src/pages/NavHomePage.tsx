import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AddRounded, CloseRounded, DashboardRounded, ExpandMoreRounded, FolderRounded, SettingsRounded } from '@mui/icons-material'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor,
  closestCenter, pointerWithin, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { DESK_DOCK_RESERVE, clampSpan, packGridPages } from '@/navigation/layout'
import { Favicon } from '@/navigation/NavTile'
import { useNavigation } from '@/navigation/useNavigation'
import { displayUser, initAuth, isConfigured, signIn, signOut } from '@/core/services/auth/logto'
import { scopedKey } from '@/navigation/storage'
import { withSourceTag } from '@/core/services/portal/sourceTag'
import { navCloud } from '@/navigation/cloudSync'
import { mergeNavStates } from '@/navigation/syncMerge'
import { fetchBingWallpaper } from '@/navigation/bing'
import { NavRail } from '@/navigation/NavRail'
import { NavTopTools } from '@/navigation/NavTopTools'
import { NavClock } from '@/navigation/NavClock'
import { NavSearch } from '@/navigation/NavSearch'
import { NavTile } from '@/navigation/NavTile'
import { NavDock } from '@/navigation/NavDock'
import type { MinimizedDialog, NavCard } from '@/navigation/types'
import { NavMarket } from '@/navigation/NavMarket'
import { CardEditorDialog } from '@/navigation/CardEditorDialog'
import { NavSettings } from '@/navigation/NavSettings'
import '@/styles/navigation.css'

const MOBILE = 768
const MINIMIZED_LABELS: Record<MinimizedDialog, string> = { settings: '设置', editor: '编辑卡片', market: '组件市场' }

/** 指针优先保证 Dock 和垃圾桶的精确命中，空位再回退到最近中心。 */
const navCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args)
  if (pointerHits.length) {
    const trash = pointerHits.find((hit) => hit.id === 'nav-dock-trash')
    return trash ? [trash] : pointerHits
  }
  return closestCenter(args)
}

function SortableCardItem({ card, editing, style, children }: {
  card: NavCard
  editing: boolean
  style: React.CSSProperties
  children: React.ReactNode
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver, active } = useSortable({
    id: card.id,
    data: { card },
  })
  const activeCard = active?.data.current?.card as NavCard | undefined
  const folderTarget = isOver && card.widget === 'folder' && activeCard?.kind === 'link'
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`desk-item${editing ? ' desk-item--editing' : ''}${isDragging ? ' desk-item--dragging' : ''}${isOver && !folderTarget && !isDragging ? ' desk-item--drop-target' : ''}${folderTarget ? ' desk-item--folder-target' : ''}`}
      data-card-id={card.id}
      style={{ ...style, transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 2 : undefined }}
    >
      {children}
    </div>
  )
}

function CardDragPreview({ card, iconSize }: { card: NavCard; iconSize: number }) {
  const link = card.kind === 'link' ? card.data as { url?: string; textIcon?: string; iconBg?: string } : null
  return (
    <div className="card-drag-ghost">
      {link ? (
        <>
          <span className="card-drag-ghost__icon" style={{ width: iconSize, height: iconSize, ...(link.iconBg ? { background: link.iconBg } : {}) }}>
            {link.url ? <Favicon url={link.url} title={card.title} textIcon={link.textIcon} size={iconSize * 0.6} /> : <span>{link.textIcon || card.title.slice(0, 1)}</span>}
          </span>
          <span className="card-drag-ghost__title">{card.title}</span>
        </>
      ) : (
        <span className="card-drag-ghost__widget">{card.title}</span>
      )}
    </div>
  )
}


export function NavHomePage() {
  const nav = useNavigation()
  const navigate = useNavigate()
  const [account, setAccount] = useState('')
  const [sub, setSub] = useState('')
  const [cloudStatus, setCloudStatus] = useState('游客（未登录，仅本机保存）')
  const [market, setMarket] = useState(false)
  const [editorCardId, setEditorCardId] = useState<string | null>(null)
  const [settings, setSettings] = useState<{ open: boolean; tab?: string }>({ open: false })
  const [minimized, setMinimized] = useState<MinimizedDialog | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [simpleToolsOpen, setSimpleToolsOpen] = useState(false)
  const [vw, setVw] = useState(() => window.innerWidth)
  const [vh, setVh] = useState(() => window.innerHeight)
  const [gridTop, setGridTop] = useState(0)
  const [page, setPage] = useState(0)
  const [menu, setMenu] = useState<{ x: number; y: number; cardId: string | null } | null>(null)
  const [folderId, setFolderId] = useState<string | null>(null)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const suppressClickUntil = useRef(0)
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const autoDate = useRef('')
  const navRef = useRef(nav)
  const subRef = useRef('')
  const syncBusy = useRef(false)

  useEffect(() => { navRef.current = nav }, [nav])
  useEffect(() => { subRef.current = sub }, [sub])

  /**
   * 双向同步：先由 cloud.push 做「拉云端 + 基线比较」闸门。
   * - 云端更新、本机没改 → 拉取覆盖本机；
   * - 双方都改 → 保守并集合并后 CAS 提交；
   * - 只有本机改 → 上传。未登录/失败只更新状态，不阻断页面。
   */
  const runSync = useCallback(async () => {
    if (!subRef.current || syncBusy.current) return
    syncBusy.current = true
    try {
      const local = navRef.current.state
      const result = await navCloud.push(local)
      if (!result.ok && result.conflict) {
        const merged = mergeNavStates(result.conflict.local, result.conflict.remote)
        merged.activeBoardId = local.activeBoardId
        const committed = await navCloud.commit(merged, result.conflict.remoteRevision)
        if (!committed.ok) {
          setCloudStatus(`云端同步冲突：${committed.message}`)
          return
        }
        navRef.current.applyRemoteState(merged)
        await navCloud.markSynced(merged, committed.revision ?? 0)
        setCloudStatus(`已自动合并本机与云端配置（v${committed.revision ?? 0}）`)
        return
      }
      if (!result.ok) {
        setCloudStatus(`云端同步失败：${result.message}`)
        return
      }
      if (result.remoteOnly) {
        const pulled = await navCloud.pull()
        if (!pulled.ok || !pulled.payload) {
          setCloudStatus(`拉取云端失败：${pulled.message}`)
          return
        }
        const applied = { ...pulled.payload, activeBoardId: local.activeBoardId }
        navRef.current.applyRemoteState(applied)
        await navCloud.markSynced(applied, pulled.revision ?? 0)
        setCloudStatus(`已同步云端最新配置（v${pulled.revision ?? 0}）`)
        return
      }
      setCloudStatus(result.skipped ? '云端内容已是最新' : `已同步到云端（v${result.revision ?? 0}）`)
    } catch {
      setCloudStatus('云端同步失败（网络异常），当前仅本地保存')
    } finally {
      syncBusy.current = false
    }
  }, [])

  // 登录后绑定用户作用域；本地数据按账号隔离。
  useEffect(() => {
    let cancelled = false
    void (async () => {
      await initAuth().catch(() => null)
      if (cancelled) return
      const user = await displayUser().catch(() => null)
      if (!user) {
        nav.setUserScope(null)
        setSub('')
        setAccount('')
        setCloudStatus('游客（未登录，仅本机保存）')
        return
      }
      setAccount(user.name || user.email || user.sub.slice(0, 8))
      setSub(user.sub)
      setCloudStatus(`已登录：${user.email || user.name || user.sub.slice(0, 8)} · 云端同步准备中`)
      nav.setUserScope(user.sub)
    })()
    return () => { cancelled = true }
  }, [])

  // 新设备本地无数据时先从云端恢复；已有本地数据则进入正常双向同步。
  useEffect(() => {
    if (!sub) return
    let cancelled = false
    void (async () => {
      const hadLocal = localStorage.getItem(scopedKey(sub)) !== null
      if (!hadLocal) {
        const pulled = await navCloud.pull()
        if (cancelled) return
        if (pulled.ok && pulled.payload) {
          navRef.current.applyRemoteState(pulled.payload)
          await navCloud.markSynced(pulled.payload, pulled.revision ?? 0)
          setCloudStatus(`已从云端恢复配置（v${pulled.revision ?? 0}）`)
        } else if (pulled.ok) {
          setCloudStatus('云端暂无配置，等待首次同步')
        } else {
          setCloudStatus(`云端恢复失败：${pulled.message}`)
        }
        return
      }
      await runSync()
    })()
    return () => { cancelled = true }
  }, [sub, runSync])

  // 本地有未同步改动时，停止操作 5 秒后自动推送。
  useEffect(() => {
    if (!sub) return
    const timer = window.setTimeout(() => { void runSync() }, 5000)
    return () => window.clearTimeout(timer)
  }, [nav.state, sub, runSync])

  // 每 30 秒以及回到前台时拉取一次，保证另一台设备的改动能自动到达本机。
  useEffect(() => {
    if (!sub) return
    const timer = window.setInterval(() => { void runSync() }, 30_000)
    const onFocus = () => { void runSync() }
    const onVisible = () => { if (document.visibilityState === 'visible') void runSync() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [sub, runSync])

  const dark = nav.settings.mode === 'dark' || (nav.settings.mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const mobile = vw <= MOBILE
  const wallpaperAuto = nav.settings.wallpaperId === 'bing' && nav.settings.wallpaperAutoDaily !== false
  const columns = useMemo(() => {
    if (mobile) return Math.min(6, Math.max(3, Math.floor((vw - 24) / 78)))
    const content = vw - 72 - (nav.settings.deskMargin ?? 72) * 2
    return Math.min(14, Math.max(4, nav.settings.deskColumns || Math.floor(content / 100)))
  }, [vw, mobile, nav.settings.deskColumns, nav.settings.deskMargin])
  const rowHeight = mobile ? 64 : 80
  const gap = mobile ? 14 : nav.settings.deskGap ?? 30
  // 移动端行高只有 64px；图标若保持 60px，下方标题会压到下一行图标上。
  // 与 Vue 移动端观感对齐的同时把图标限制在 56px，给标题留出稳定的一条文字带。
  const iconSize = mobile ? Math.min(nav.settings.iconSize ?? 60, 56) : nav.settings.iconSize ?? 60

  useEffect(() => {
    const onResize = () => { setVw(window.innerWidth); setVh(window.innerHeight) }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // 画布可用行数：和 Vue 一样按画布真实顶部到底部 Dock 预留测量，超出自动分页。
  useEffect(() => {
    const measure = () => {
      const el = canvasRef.current
      if (el) setGridTop(el.getBoundingClientRect().top)
    }
    measure()
    const t = window.setTimeout(measure, 120)
    window.addEventListener('resize', measure)
    return () => { window.clearTimeout(t); window.removeEventListener('resize', measure) }
  }, [vw, vh])

  const refreshBing = async () => {
    try {
      const img = await fetchBingWallpaper()
      nav.updateSettings({ wallpaperId: 'bing', wallpaperAutoDaily: true, bingWallpaper: img.url, bingWallpaperDate: img.date ?? new Date().toISOString().slice(0, 10) })
    } catch { /* 保持现有壁纸 */ }
  }

  // 每日自动更新：本地同日只拉一次；30 分钟巡检跨天；窗口重新获得焦点也检查。
  useEffect(() => {
    if (!wallpaperAuto) return
    const today = new Date().toISOString().slice(0, 10)
    const last = String(nav.settings.bingWallpaperDate ?? '')
    if (!nav.settings.bingWallpaper || last !== today) {
      if (autoDate.current !== today) { autoDate.current = today; refreshBing() }
    }
    const timer = window.setInterval(() => {
      const d = new Date().toISOString().slice(0, 10)
      if (d !== autoDate.current) { autoDate.current = d; refreshBing() }
    }, 30 * 60 * 1000)
    const onFocus = () => {
      const d = new Date().toISOString().slice(0, 10)
      if (d !== String(nav.settings.bingWallpaperDate ?? '')) { autoDate.current = d; refreshBing() }
    }
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [wallpaperAuto, nav.settings.bingWallpaper, nav.settings.bingWallpaperDate])

  useEffect(() => {
    const key = 'ap-react-nav-v2'
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, '1')
      if (nav.settings.wallpaperId === 'lake' || nav.settings.wallpaperAutoDaily === false) {
        nav.updateSettings({ wallpaperId: 'bing', wallpaperAutoDaily: true })
      }
    }
  }, [])

  // 侧栏位置变化时，主区留白跟随。
  const areaStyle = {
    '--desk-margin': `${nav.settings.deskMargin ?? 72}px`,
    '--app-icon-size': `${iconSize}px`,
    '--icon-radius': `${nav.settings.iconRadius ?? 12}px`,
    '--desk-gap': `${gap}px`,
    '--card-opacity': `${nav.settings.cardOpacity ?? 0.88}`,
    '--card-radius': `${nav.settings.cardRadius ?? 20}px`,
    '--nav-row-height': `${rowHeight}px`,
    '--widget-label-band': `max(0px, calc(${rowHeight}px - ${iconSize}px))`,
  } as React.CSSProperties

  const openUrl = (url: string) => {
    if (!url) return
    // 所有站内图标跳转统一带来源标记（utm_source=当前域名），对齐旧版导航行为
    const target = withSourceTag(url)
    if (nav.settings.openLinkNewTab === false) window.location.href = target
    else window.open(target, '_blank', 'noopener,noreferrer')
  }
  /** 最小化弹窗：关闭当前浮层，并在 Dock 右侧留下一个可还原的品牌图标。 */
  const minimizeSettings = (tab: string) => {
    setSettings({ open: false, tab })
    setMinimized('settings')
  }
  const minimizeEditor = () => setMinimized('editor')
  const openEditor = (id: string) => {
    setMinimized(null)
    setEditorCardId(id)
  }
  const minimizeMarket = () => {
    setMarket(false)
    setMinimized('market')
  }
  const restoreMinimized = () => {
    if (minimized === 'settings') setSettings((prev) => ({ open: true, tab: prev.tab || 'general' }))
    else if (minimized === 'market') setMarket(true)
    setMinimized(null)
  }
  const onSearch = (q: string) => {
    const engine = { baidu: 'https://www.baidu.com/s?wd=', google: 'https://www.google.com/search?q=', bing: 'https://www.bing.com/search?q=', sogou: 'https://www.sogou.com/web?query=' }[nav.settings.searchEngine || 'baidu']
    const target = withSourceTag(engine + encodeURIComponent(q))
    window.open(target, nav.settings.openLinkNewTab === false ? '_self' : '_blank', 'noopener,noreferrer')
  }
  const onAccount = async () => {
    if (account) { navigate('/apps-home/'); return }
    if (!isConfigured()) { setCloudStatus('未配置账户中心，当前仅本地保存'); return }
    const user = await displayUser().catch(() => null)
    if (user) {
      setAccount(user.name || user.email || user.sub.slice(0, 8))
      setSub(user.sub)
      nav.setUserScope(user.sub)
      setCloudStatus(`已登录：${user.email || user.name || user.sub.slice(0, 8)} · 云端同步已开启`)
      return
    }
    signIn().catch(() => navigate('/login/'))
  }
  const onSignOut = () => {
    setSub('')
    setAccount('')
    setCloudStatus('游客（未登录，仅本机保存）')
    nav.setUserScope(null)
    signOut().catch(() => {})
  }
  const activeBoard = nav.activeBoard
  const activeBoardIndex = nav.state.boards.findIndex((b) => b.id === activeBoard?.id)
  const editorCard = editorCardId ? activeBoard?.cards.find((c) => c.id === editorCardId) ?? null : null

  useEffect(() => { setPage(0) }, [activeBoard?.id])

  // 直接重新打开同一个弹窗时，清掉残留的 Dock 最小化图标。
  useEffect(() => {
    if (settings.open && minimized === 'settings') setMinimized(null)
    if (market && minimized === 'market') setMinimized(null)
  }, [settings.open, market, minimized])

  useEffect(() => {
    if (!menu) return
    const close = (e: PointerEvent) => { if (!(e.target as HTMLElement)?.closest?.('.wt-context')) setMenu(null) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null) }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('keydown', key) }
  }, [menu])

  if (!activeBoard) return null
  const simple = nav.settings.layout === 'simple'
  const showRestorePill = !!minimized && (simple || mobile || nav.settings.dockMode === 'off' || nav.settings.bottomDockEnabled === false)
  const gapRows = Math.max(6, gap - 12)
  const availRows = mobile ? 0 : Math.max(3, Math.floor(((vh || window.innerHeight) - (gridTop || 260) - DESK_DOCK_RESERVE + gapRows) / (rowHeight + gapRows)))
  const packing = mobile ? null : packGridPages(
    activeBoard.cards.map((c) => { const s = clampSpan(c.w ?? 1, c.h ?? 1, columns); return { id: c.id, w: s.w, h: s.h } }),
    columns, availRows,
  )
  const pageCount = packing?.pageCount ?? 1
  const activePage = Math.min(page, pageCount - 1)
  const pageCards = activeBoard.cards.filter((c) => !packing || packing.placements.get(c.id)?.page === activePage)
  const addCell = (() => {
    if (!packing) return { col: activeBoard.cards.length % columns + 1, row: Math.floor(activeBoard.cards.length / columns) + 1 }
    const occ = new Set<number>()
    let last = -1
    packing.placements.forEach((pl) => {
      if (pl.page !== activePage) return
      for (let y = pl.row; y < pl.row + pl.h; y++) for (let x = pl.col; x < pl.col + pl.w; x++) { occ.add(y * columns + x); last = Math.max(last, y * columns + x) }
    })
    let idx = last + 1
    if (idx >= columns * availRows || occ.has(idx)) {
      idx = -1
      for (let i = 0; i < columns * availRows; i++) if (!occ.has(i)) { idx = i; break }
    }
    if (idx < 0) return null
    return { col: idx % columns + 1, row: Math.floor(idx / columns) + 1 }
  })()
  const folderCard = folderId ? activeBoard.cards.find((c) => c.id === folderId) : null
  const folderLinks = folderCard && Array.isArray((folderCard.data as { links?: unknown } | undefined)?.links)
    ? (folderCard.data as { links: Array<{ title: string; url: string; favicon?: string }> }).links
    : []
  const menuCard = menu?.cardId ? activeBoard.cards.find((c) => c.id === menu.cardId) : null
  const showRail = !simple && !mobile && nav.settings.leftDockEnabled !== false

  const startResize = (cardId: string, w0: number, h0: number, e: React.PointerEvent) => {
    const grid = canvasRef.current?.querySelector<HTMLElement>('.desk-grid')
    if (!grid) return
    const cellW = (grid.clientWidth - (columns - 1) * gap) / columns
    const cellH = rowHeight + gap
    const sx = e.clientX; const sy = e.clientY
    let w = w0; let h = h0
    const move = (ev: PointerEvent) => {
      w = Math.max(1, Math.min(columns, w0 + Math.round((ev.clientX - sx) / cellW)))
      h = Math.max(1, Math.min(6, h0 + Math.round((ev.clientY - sy) / cellH)))
      nav.resizeCardSpan(cardId, w, h)
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const addCardToDock = (cardId: string) => {
    const card = activeBoard.cards.find((c) => c.id === cardId)
    if (!card || card.kind !== 'link') return
    const url = String(card.data?.url ?? '')
    if (!url) return
    nav.addDock({ title: card.title, url, favicon: String(card.data?.favicon ?? '') })
  }

  const clearDragState = () => {
    setActiveDragId(null)
    suppressClickUntil.current = performance.now() + 180
  }

  const handleDragStart = ({ active }: DragStartEvent) => {
    setActiveDragId(String(active.id))
  }

  const handleDragCancel = () => {
    clearDragState()
  }

  /** dnd-kit 统一处理排序、文件夹收纳和 Dock 投放，避免手写 Pointer 状态。 */
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const activeId = String(active.id)
    const overId = over ? String(over.id) : ''
    clearDragState()
    const source = activeBoard.cards.find((c) => c.id === activeId)
    if (!source) return

    // dnd-kit 对画布外的 Dock 命中不稳定；用最终拖拽矩形中心做一次 DOM 命中兜底。
    const endRect = active.rect.current.translated
    const hit = endRect ? document.elementFromPoint(endRect.left + endRect.width / 2, endRect.top + endRect.height / 2) : null

    if (hit?.closest('[aria-label="移除 Dock 图标"]')) {
      if (confirm(`删除「${source.title}」？`)) nav.removeCard(activeId)
      return
    }
    if (hit?.closest('.wt-dock')) {
      addCardToDock(activeId)
      return
    }
    if (!overId) return

    if (overId === 'nav-dock') {
      addCardToDock(activeId)
      return
    }
    if (overId === 'nav-dock-trash') {
      if (confirm(`删除「${source.title}」？`)) nav.removeCard(activeId)
      return
    }
    if (overId === activeId) return

    const target = activeBoard.cards.find((c) => c.id === overId)
    if (target?.widget === 'folder' && source.kind === 'link') {
      nav.moveIntoFolder(activeId, target.id)
      return
    }
    const from = activeBoard.cards.findIndex((c) => c.id === activeId)
    const to = activeBoard.cards.findIndex((c) => c.id === overId)
    if (from >= 0 && to >= 0 && from !== to) nav.reorderCards(from, to)
  }

  const activeDragCard = activeDragId ? activeBoard.cards.find((c) => c.id === activeDragId) ?? null : null

  return (
    <DndContext sensors={sensors} collisionDetection={navCollisionDetection}
      onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={handleDragCancel}>
    <div className={`nav-page${dark ? ' nav-page--dark' : ''}${showRail && nav.settings.sidebarPosition === 'right' ? ' nav-page--rail-right' : ''}${showRail && nav.settings.sidebarAutoHide ? ' nav-page--rail-autohide' : ''}`} style={areaStyle}>
      <div className="nav-bg" style={{ background: nav.background, filter: `blur(${nav.settings.wallpaperBlur ?? 0}px)`, transform: 'scale(1.03)' }} />
      <div className="nav-overlay" style={{ background: `rgba(8,12,18,${nav.settings.overlay ?? 0.2})` }} />

      {showRail && (
        <NavRail nav={nav} accountName={account} onAccount={onAccount} onSettings={() => setSettings({ open: true, tab: 'general' })} />
      )}

      {!simple && (
        <NavTopTools editing={nav.editing} layout="full" error={nav.error}
          onToggleEdit={() => nav.setEditing(!nav.editing)}
          onArrange={() => nav.arrangeAppleStyle()}
          onToggleLayout={() => nav.updateSettings({ layout: 'simple' })}
          onOpenSettings={(tab) => setSettings({ open: true, tab })} />
      )}

      {simple && (
        <header className={`simple-tools${simpleToolsOpen ? ' simple-tools--open' : ''}`} role="toolbar" aria-label="简明模式操作"
          onMouseEnter={() => setSimpleToolsOpen(true)} onMouseLeave={() => setSimpleToolsOpen(false)}
          onFocusCapture={() => setSimpleToolsOpen(true)} onBlurCapture={() => setSimpleToolsOpen(false)}>
          <button className="simple-tools__btn" type="button" title="切换到完整模式" aria-label="切换到完整模式" onClick={() => nav.updateSettings({ layout: 'full' })}>
            <DashboardRounded sx={{ fontSize: 18 }} />
          </button>
          <button className="simple-tools__btn" type="button" title="设置" aria-label="打开设置" onClick={() => setSettings({ open: true, tab: 'general' })}>
            <SettingsRounded sx={{ fontSize: 18 }} />
          </button>
        </header>
      )}

      {mobile && !simple && (
        <div className="mobile-boards">
          <div className="mobile-boards__row">
            <button className="mobile-boards__chip mobile-boards__chip--active mobile-boards__toggle" type="button" onClick={() => setMobileOpen(!mobileOpen)}>
              {activeBoard.name} <ExpandMoreRounded className="mobile-boards__chevron" sx={{ fontSize: 14 }} />
            </button>
            {mobileOpen && nav.state.boards.filter((b) => b.id !== activeBoard.id).slice(0, 4).map((b) => (
              <button key={b.id} className="mobile-boards__chip" type="button" onClick={() => { nav.setActiveBoard(b.id); setMobileOpen(false) }}>{b.name}</button>
            ))}
            <button className="mobile-boards__chip mobile-boards__chip--add" type="button" onClick={() => setMarket(true)}><AddRounded sx={{ fontSize: 16 }} /> 添加</button>
          </div>
          {mobileOpen && (
            <div className="mobile-boards__sheet">
              {nav.state.boards.map((b) => <button key={b.id} className={`mobile-boards__chip mobile-boards__sheet-chip${b.id === activeBoard.id ? ' mobile-boards__chip--active' : ''}`} type="button" onClick={() => { nav.setActiveBoard(b.id); setMobileOpen(false) }}>{b.name}</button>)}
            </div>
          )}
        </div>
      )}

      <main className={`nav-canvas-area${!showRail ? ' nav-canvas-area--no-rail' : ''}${simple ? ' nav-canvas-area--simple' : ''}`}>
        {nav.settings.clockShow !== false && (
          <NavClock showSeconds={simple ? false : nav.settings.clockShowSeconds !== false} offsetTop={simple ? 0 : nav.settings.clockOffset ?? 24}
            size={simple ? 72 : Number(nav.settings.clockSize ?? 56)} use24h={nav.settings.clockUse24h !== false} showDate={nav.settings.clockShowDate !== false}
            showWeek={nav.settings.clockShowWeek !== false} showLunar={nav.settings.clockShowLunar !== false}
            bold={!!nav.settings.clockBold} dateColor={nav.settings.clockDateColor as string} simple={simple} />
        )}
        <div className="nav-hero-search"><NavSearch engine={nav.settings.searchEngine || 'baidu'} onEngine={(v) => nav.updateSettings({ searchEngine: v })} onSearch={onSearch} /></div>

        {!simple && (
          <div className="nav-canvas" ref={canvasRef}
            onClickCapture={(e) => {
              if (performance.now() < suppressClickUntil.current) {
                e.preventDefault(); e.stopPropagation(); suppressClickUntil.current = 0
              }
            }}
            onDragStart={(e) => { if ((e.target as Element).closest('.desk-item')) { e.preventDefault(); e.stopPropagation() } }}
            onContextMenu={(e) => { if ((e.target as HTMLElement).closest('.nav-card')) return; e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, cardId: null }) }}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
            e.preventDefault()
            const folderItem = e.dataTransfer.getData('application/x-nav-folder-item')
            if (folderItem) {
              try { const p = JSON.parse(folderItem); if (p?.folderId && p?.url) { nav.moveOutOfFolder(p.folderId, p.url); setFolderId(null) } } catch { /* ignore */ }
              return
            }
            // Dock 图标拖回画布：复制为普通链接卡片，Dock 原图标保留。
            const dockItem = e.dataTransfer.getData('application/x-nav-dock')
            if (dockItem) {
              try {
                const link = JSON.parse(dockItem) as { url?: unknown; title?: unknown; favicon?: unknown }
                if (typeof link.url === 'string' && /^https?:\/\//i.test(link.url)) {
                  nav.addLink(link.url, typeof link.title === 'string' ? link.title : link.url, typeof link.favicon === 'string' ? link.favicon : undefined)
                }
              } catch { /* ignore */ }
            }
          }}>
            <div className="desk-grid" style={{
              display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))`, gridAutoRows: `${rowHeight}px`,
              gap, gridAutoFlow: 'row dense', maxWidth: `min(100%, ${columns * 100 + (columns - 1) * gap}px)`,
              ...(packing ? { gridTemplateRows: `repeat(${availRows}, ${rowHeight}px)`, minHeight: availRows * rowHeight + (availRows - 1) * gap } : {}),
            }}>
              <SortableContext items={pageCards.map((c) => c.id)} strategy={rectSortingStrategy}>
              {pageCards.map((card) => {
                const pl = packing?.placements.get(card.id)
                const style = pl
                  ? { gridColumn: `${pl.col + 1} / span ${pl.w}`, gridRow: `${pl.row + 1} / span ${pl.h}` }
                  : { gridColumn: `span ${Math.min(card.w ?? 1, columns)}`, gridRow: `span ${card.h ?? 1}` }
                return (
                <SortableCardItem key={card.id} card={card} editing={nav.editing} style={style}>
                  <NavTile card={card} editing={nav.editing}
                    onOpen={() => {
                      if (card.kind === 'link') openUrl(String(card.data?.url ?? ''))
                      else if (card.widget === 'folder') setFolderId(card.id)
                      else if (card.community) navigate('/widget-studio/')
                    }}
                    onEdit={() => openEditor(card.id)}
                    onRemove={() => { if (confirm(`删除「${card.title}」？`)) nav.removeCard(card.id) }}
                    onAddDock={() => addCardToDock(card.id)}
                    onMenu={(x, y) => setMenu({ x, y, cardId: card.id })}
                    onUpdateData={(data) => nav.updateCardData(card.id, data)}
                    onResizeStart={(e) => startResize(card.id, card.w ?? 1, card.h ?? 1, e)} />
                </SortableCardItem>
              )})}
              {addCell && (
                <div className="desk-item desk-add" title="打开组件市场，添加网址标签或小组件" onClick={() => setMarket(true)}
                  style={{ gridColumn: `${addCell.col} / span 1`, gridRow: `${addCell.row} / span 1` }}>
                  <div className="desk-add__icon"><AddRounded sx={{ fontSize: iconSize * 0.36 }} /></div>
                  <div className="desk-add__text">添加标签</div>
                </div>
              )}
              </SortableContext>
            </div>
            {!activeBoard.cards.length && (
              <div className="nav-empty" onClick={() => setMarket(true)}>
                <div className="nav-empty__icon">＋</div>
                <div className="nav-empty__title">这块画布还是空的</div>
                <div className="nav-empty__hint">打开组件市场，添加网址卡片或小组件</div>
                <button className="nav-empty__cta" type="button">打开组件市场</button>
              </div>
            )}
            {pageCount > 1 && (
              <div className="desk-pager" role="navigation" aria-label="画布分页">
                <button className="desk-pager__nav" type="button" title="上一页" disabled={activePage === 0} onClick={() => setPage(Math.max(0, activePage - 1))}>‹</button>
                {Array.from({ length: pageCount }, (_, i) => (
                  <button key={i} className={`desk-pager__dot${i === activePage ? ' desk-pager__dot--on' : ''}`} type="button" title={`第 ${i + 1} 页`} aria-label={`第 ${i + 1} 页`} onClick={() => setPage(i)} />
                ))}
                <button className="desk-pager__nav" type="button" title="下一页" disabled={activePage === pageCount - 1} onClick={() => setPage(Math.min(pageCount - 1, activePage + 1))}>›</button>
              </div>
            )}
          </div>
        )}
      </main>

      {!simple && !mobile && nav.settings.bottomDockEnabled !== false && (
        <NavDock settings={nav.settings} editing={nav.editing} minimized={minimized}
          onOpen={openUrl}
          onMarket={() => setMarket(true)}
          onRemoveDock={(url) => nav.removeDock(url)}
          onRemoveCard={(id) => nav.removeCard(id)}
          onReorder={(a, b) => nav.reorderDock(a, b)}
          onRestoreMinimized={restoreMinimized} />
      )}

      {mobile && !simple && (
        <div className="wt-dock-group">
          <nav className="wt-dock"><div className="wt-dock__inner">
            <button className="wt-dock__item" type="button" onClick={() => setMobileOpen(!mobileOpen)}>{activeBoardIndex + 1}</button>
            <button className="wt-dock__item" type="button" onClick={() => setMarket(true)}><AddRounded sx={{ fontSize: 20 }} /></button>
            <button className="wt-dock__item" type="button" onClick={() => setSettings({ open: true, tab: 'general' })}>设</button>
          </div></nav>
        </div>
      )}

      {menu && (
        <div className="wt-context" style={{ left: Math.min(menu.x, vw - 210), top: Math.min(menu.y, vh - 260) }} onContextMenu={(e) => e.preventDefault()}>
          {menuCard ? (
            <>
              <button className="wt-context__item" type="button" onClick={() => { setMenu(null); openEditor(menuCard.id) }}>✎ 编辑卡片</button>
              <button className="wt-context__item" type="button" onClick={() => { nav.duplicateCard(menuCard.id); setMenu(null) }}>⧉ 复制卡片</button>
              {menuCard.kind === 'link' && <button className="wt-context__item" type="button" onClick={() => { addCardToDock(menuCard.id); setMenu(null) }}>⬇ 加入底部 Dock</button>}
              <div className="wt-context__divider" />
              <button className="wt-context__item wt-context__item--danger" type="button" onClick={() => { nav.removeCard(menuCard.id); setMenu(null) }}>🗑 删除卡片</button>
            </>
          ) : (
            <>
              <button className="wt-context__item" type="button" onClick={() => { setMenu(null); setMarket(true) }}>🔗 添加网址卡片</button>
              <button className="wt-context__item" type="button" onClick={() => { setMenu(null); nav.addWidget('folder') }}>📁 新建文件夹</button>
              <button className="wt-context__item" type="button" onClick={() => { setMenu(null); setMarket(true) }}>🧩 打开组件市场</button>
              <div className="wt-context__divider" />
              <button className="wt-context__item" type="button" onClick={() => { setMenu(null); setSettings({ open: true, tab: 'wallpaper' }) }}>🖼 更换壁纸 / 主题</button>
              <button className="wt-context__item" type="button" onClick={() => { setMenu(null); nav.setEditing(!nav.editing) }}>✎ 进入 / 退出编辑</button>
            </>
          )}
        </div>
      )}

      {folderCard && (
        <div className="folder-dialog" role="dialog" aria-modal="false" aria-label={folderCard.title} onPointerDown={(e) => { if (e.target === e.currentTarget) setFolderId(null) }}>
          <section className="folder-dialog__panel">
            <header className="folder-dialog__head">
              <div><h2><FolderRounded sx={{ fontSize: 18, verticalAlign: '-3px', mr: 0.6 }} />{folderCard.title}</h2><p>{folderLinks.length} 个图标 · 拖到弹层外可移出</p></div>
              <button className="folder-dialog__close" type="button" aria-label="关闭文件夹" onClick={() => setFolderId(null)}><CloseRounded sx={{ fontSize: 18 }} /></button>
            </header>
            {folderLinks.length ? (
              <div className="folder-dialog__grid">
                {folderLinks.map((l) => (
                  <button key={l.url} className="folder-dialog__item" type="button" title={l.title} draggable
                    onDragStart={(e) => { e.dataTransfer.setData('application/x-nav-folder-item', JSON.stringify({ folderId: folderCard.id, url: l.url, title: l.title, favicon: l.favicon })); e.dataTransfer.effectAllowed = 'copyMove' }}
                    onClick={() => { openUrl(l.url); setFolderId(null) }}>
                    <span className="folder-dialog__icon"><Favicon url={l.url} title={l.title} size={30} /></span>
                    <span className="folder-dialog__name">{l.title}</span>
                  </button>
                ))}
              </div>
            ) : <div className="folder-dialog__empty"><span>空文件夹</span><small>把画布上的图标拖到文件夹卡片上即可收纳</small></div>}
          </section>
        </div>
      )}

      <CardEditorDialog open={!!editorCard && minimized !== 'editor'} card={editorCard}
        onClose={() => setEditorCardId(null)}
        onMinimize={minimizeEditor}
        onSave={(id, patch) => { nav.updateCard(id, patch); setEditorCardId(null) }} />

      <NavMarket open={market} onClose={() => setMarket(false)} onMinimize={minimizeMarket}
        existingUrls={[
          ...activeBoard.cards.filter((c) => c.kind === 'link').map((c) => String(c.data?.url ?? '')),
          ...(nav.settings.dockLinks ?? []).map((l) => l.url),
        ].filter(Boolean)}
        tags={nav.state.boards.map((b) => b.name)}
        addLink={(url, title, favicon, meta) => nav.addLink(url, title, favicon, meta)}
        addWidget={(kind) => nav.addWidget(kind)}
        addDock={(url, title) => nav.addDock({ url, title })} />

      <NavSettings open={settings.open} initialTab={settings.tab} settings={nav.settings} nav={nav}
        accountName={account} cloudStatus={cloudStatus}
        onAccount={onAccount} onSignOut={onSignOut} onAddDock={() => { setSettings({ open: false }); setMarket(true) }}
        onMinimize={minimizeSettings}
        onClose={() => setSettings({ open: false })} update={(patch) => nav.updateSettings(patch)} onRefreshBing={refreshBing} />

      {showRestorePill && minimized && (
        <button className="restore-pill" type="button" title={`恢复${MINIMIZED_LABELS[minimized]}`} onClick={restoreMinimized}>
          {MINIMIZED_LABELS[minimized]}（已最小化）
        </button>
      )}

      {!simple && <a className="nav-icp" href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">粤ICP备2022143456号</a>}
    </div>
    <DragOverlay>
      {activeDragCard ? <CardDragPreview card={activeDragCard} iconSize={iconSize} /> : null}
    </DragOverlay>
    </DndContext>
  )
}

export default NavHomePage
