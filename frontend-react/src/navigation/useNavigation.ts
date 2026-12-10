import { useCallback, useEffect, useMemo, useState } from 'react'
import type { DockLink, LinkCardData, NavBoard, NavCard, NavSettings, NavState, WidgetKind } from './types'
import { SIZE_TO_GRID, WIDGET_DESCRIPTORS, WIDGET_LABEL, initialWidgetData } from './types'
import { createDefaultState, createEmptyState, uid, wallpaperCss } from './defaults'
import { exportJson, importJson, loadState, normalizeState, saveState, scopedKey } from './storage'
import { stateFingerprint } from './syncFingerprint'

/** 链接去重键：忽略首尾空格和末尾斜杠，保证同一分类不会出现重复网址。 */
function linkKey(url: string) {
  return url.trim().replace(/\/+$/, '')
}

function hasLink(board: NavBoard, url: string) {
  const key = linkKey(url)
  return board.cards.some((card) => card.kind === 'link' && linkKey(String(card.data?.url ?? '')) === key)
}

/** 导航数据编排：localStorage 为唯一真源，变更立即落盘。 */
export function useNavigation() {
  const [scope, setScope] = useState(() => scopedKey(null))
  const [state, setState] = useState<NavState>(() => loadState(scopedKey(null)))
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')

  const persist = useCallback((next: NavState, key = scope) => {
    try {
      const saved = saveState(next, key)
      setState(saved)
      setError('')
      return saved
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
      return next
    }
  }, [scope])

  /** 只有真实内容变化才递增 syncVersion；切分类、刷新回写等不伪装成新版本。 */
  const withVersion = useCallback((prev: NavState, next: NavState): NavState => {
    if (stateFingerprint(prev) === stateFingerprint(next)) return next
    return { ...next, syncVersion: (prev.syncVersion ?? 0) + 1, savedAt: Date.now() }
  }, [])

  const mutate = useCallback((fn: (draft: NavState) => void) => {
    setState((prev) => {
      const draft: NavState = JSON.parse(JSON.stringify(prev))
      fn(draft)
      return persist(withVersion(prev, draft))
    })
  }, [persist, withVersion])

  /** 应用云端/合并结果：保留远端 syncVersion，不在本机自增成“更新版本”。 */
  const applyRemoteState = useCallback((remote: NavState) => {
    setState(saveState(normalizeState(remote), scope))
  }, [scope])

  const activeBoard = useMemo(
    () => state.boards.find((b) => b.id === state.activeBoardId) ?? state.boards[0],
    [state],
  )
  const settings = state.settings

  const setActiveBoard = useCallback((id: string) => {
    mutate((d) => { d.activeBoardId = id })
  }, [mutate])

  const updateSettings = useCallback((patch: Partial<NavSettings>) => {
    setState((prev) => persist(withVersion(prev, { ...prev, settings: { ...prev.settings, ...patch } })))
  }, [persist, withVersion])

  function addBoard(name: string, icon?: string) {
    const id = uid('board')
    mutate((d) => {
      const board: NavBoard = { id, name: name.trim() || `画布 ${d.boards.length + 1}`, cards: [], ...(icon ? { icon } : {}) }
      d.boards.push(board)
      d.activeBoardId = id
    })
  }

  function renameBoard(id: string, name: string, icon?: string) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === id)
      if (b && name.trim()) { b.name = name.trim(); if (icon !== undefined) b.icon = icon }
    })
  }

  function removeBoard(id: string) {
    if (state.boards.length <= 1) return
    mutate((d) => {
      const index = d.boards.findIndex((b) => b.id === id)
      if (index < 0) return
      d.boards.splice(index, 1)
      if (d.activeBoardId === id) d.activeBoardId = d.boards[Math.max(0, index - 1)].id
    })
  }

  function addLink(url: string, title: string, favicon?: string, meta?: Partial<LinkCardData>) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      if (!b || !url.trim()) return
      if (hasLink(b, url)) return
      b.cards.push({
        id: uid('link'), kind: 'link', title: title.trim() || url, w: 1, h: 1, size: 'small',
        data: { url, siteTitle: title, ...(favicon ? { favicon } : {}), ...meta },
      })
    })
  }

  function addWidget(kind: WidgetKind) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      if (!b) return
      const size = WIDGET_DESCRIPTORS.find((w) => w.kind === kind)?.defaultSize ?? 'medium'
      const grid = SIZE_TO_GRID[size]
      b.cards.push({
        id: uid('w'), kind: 'widget', widget: kind, title: WIDGET_LABEL[kind], w: grid.w, h: grid.h, size, data: initialWidgetData(kind) ?? {},
      })
    })
  }

  function resizeCardSpan(id: string, w: number, h: number) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      const card = b?.cards.find((c) => c.id === id)
      if (card) { card.w = Math.max(1, Math.round(w)); card.h = Math.max(1, Math.round(h)) }
    })
  }

  /** 文件夹收纳：把链接卡片移入文件夹，源卡片从画布移除。 */
  function moveIntoFolder(sourceId: string, folderId: string) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      if (!b) return
      const source = b.cards.find((c) => c.id === sourceId)
      const folder = b.cards.find((c) => c.id === folderId)
      if (!source || !folder || source.kind !== 'link' || folder.widget !== 'folder') return
      const url = String(source.data?.url ?? '')
      if (!url) return
      const data = folder.data ?? {}
      const links = Array.isArray(data.links) ? data.links as Array<{ title: string; url: string; favicon?: string }> : []
      folder.data = { ...data, links: links.filter((l) => l.url !== url).concat({ title: source.title, url, favicon: String(source.data?.favicon ?? '') }) }
      b.cards = b.cards.filter((c) => c.id !== sourceId)
    })
  }

  /** 文件夹拖出：从文件夹移除并作为链接卡片放回画布。 */
  function moveOutOfFolder(folderId: string, url: string) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      const folder = b?.cards.find((c) => c.id === folderId)
      if (!b || !folder || folder.widget !== 'folder') return
      const data = folder.data ?? {}
      const links = Array.isArray(data.links) ? data.links as Array<{ title: string; url: string; favicon?: string }> : []
      const found = links.find((l) => l.url === url)
      if (!found) return
      folder.data = { ...data, links: links.filter((l) => l.url !== url) }
      if (hasLink(b, found.url)) return
      b.cards.push({ id: uid('link'), kind: 'link', title: found.title, w: 1, h: 1, size: 'small', data: { url: found.url, favicon: found.favicon, siteTitle: found.title } })
    })
  }

  function updateCardData(id: string, data: Record<string, unknown>) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      const card = b?.cards.find((c) => c.id === id)
      if (card) card.data = { ...(card.data ?? {}), ...data }
    })
  }

  /** 一键整理：大卡前置，其余链接按当前顺序形成紧凑方阵。 */
  function arrangeAppleStyle() {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      if (!b) return
      b.cards = [...b.cards].sort((a, c) => {
        const area = (x: NavCard) => x.w * x.h
        return area(c) - area(a)
      })
    })
  }

  function reorderDock(from: number, to: number) {
    const links = [...settings.dockLinks]
    if (from === to || from < 0 || to < 0) return
    const [moved] = links.splice(from, 1)
    if (!moved) return
    links.splice(to, 0, moved)
    updateSettings({ dockLinks: links })
  }

  function updateCard(id: string, patch: Partial<NavCard>) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      const index = b?.cards.findIndex((c) => c.id === id) ?? -1
      if (b && index >= 0) b.cards[index] = { ...b.cards[index], ...patch, id }
    })
  }

  function removeCard(id: string) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      if (b) b.cards = b.cards.filter((c) => c.id !== id)
    })
  }

  function duplicateCard(id: string) {
    const source = activeBoard?.cards.find((c) => c.id === id)
    if (!source) return
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      b?.cards.push({ ...source, id: uid(source.kind === 'link' ? 'link' : 'w'), title: `${source.title} 副本`, data: source.data ? { ...source.data } : undefined })
    })
  }

  function reorderCards(from: number, to: number) {
    mutate((d) => {
      const b = d.boards.find((x) => x.id === d.activeBoardId)
      if (!b || from === to) return
      const [moved] = b.cards.splice(from, 1)
      if (moved) b.cards.splice(to, 0, moved)
    })
  }

  function addDock(link: DockLink) {
    if (!/^https?:\/\//i.test(link.url)) return
    const key = linkKey(link.url)
    updateSettings({ dockLinks: [...settings.dockLinks.filter((l) => linkKey(l.url) !== key), link].slice(0, 12) })
  }

  function removeDock(url: string) {
    updateSettings({ dockLinks: settings.dockLinks.filter((l) => l.url !== url) })
  }

  function resetAll() {
    persist(createDefaultState())
  }

  function clearAll() {
    persist(createEmptyState())
  }

  function backup() {
    const text = exportJson(state)
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `also-nav-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function restore(text: string): boolean {
    try {
      persist(importJson(text))
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : '导入失败')
      return false
    }
  }

  /** 登录用户切换命名空间；匿名保留全局数据。 */
  function setUserScope(sub: string | null) {
    const key = scopedKey(sub)
    setScope(key)
    setState(loadState(key))
  }

  useEffect(() => {
    if (settings.mode !== 'system') return
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.navScheme = query.matches ? 'dark' : 'light'
    }
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [settings.mode])

  return {
    state, activeBoard, settings, editing, error,
    background: wallpaperCss(settings.wallpaperId, settings.customWallpaper, settings.bingWallpaper),
    setEditing, setActiveBoard, setUserScope,
    addBoard, renameBoard, removeBoard,
    addLink, addWidget, updateCard, removeCard, duplicateCard, reorderCards,
    resizeCardSpan, moveIntoFolder, moveOutOfFolder, updateCardData, arrangeAppleStyle, reorderDock,
    updateSettings, addDock, removeDock, resetAll, clearAll, backup, restore, persist, applyRemoteState,
  }
}

export type Navigation = ReturnType<typeof useNavigation>
