/**
 * 门户轻量状态：模块级单例 + useSyncExternalStore。
 * 与 Vue 端职责一致，只是把 reactive 换成订阅快照。
 */
import { useSyncExternalStore } from 'react'
import {
  addFavorite,
  listApps,
  listCategories,
  listFavorites,
  listRecent,
  PortalApiError,
  removeFavorite,
  searchApps,
  type PortalApp,
  type PortalCategory,
} from './api'

interface PortalState {
  categories: PortalCategory[]
  apps: PortalApp[]
  favorites: PortalApp[]
  recent: PortalApp[]
  loading: boolean
  error: string
  loaded: boolean
}

let state: PortalState = {
  categories: [],
  apps: [],
  favorites: [],
  recent: [],
  loading: false,
  error: '',
  loaded: false,
}

const listeners = new Set<() => void>()

function setState(patch: Partial<PortalState>): void {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function snapshot(): PortalState {
  return state
}

export function usePortalStore(): PortalState {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

export async function loadCatalog(): Promise<void> {
  if (state.loading) return
  setState({ loading: true, error: '' })
  const results = await Promise.allSettled([listCategories(), listApps({ page: 1, pageSize: 100 })])
  const patch: Partial<PortalState> = { loading: false }
  if (results[0].status === 'fulfilled') patch.categories = results[0].value.items
  if (results[1].status === 'fulfilled') {
    patch.apps = results[1].value.items
    patch.loaded = true
  }
  const failed = results.find((r) => r.status === 'rejected')
  if (failed?.status === 'rejected') {
    const reason = failed.reason
    patch.error = reason instanceof PortalApiError ? reason.message : '加载应用目录失败'
  }
  setState(patch)
}

export function appsInCategory(code: string): PortalApp[] {
  if (code === 'all') return state.apps
  return state.apps.filter((a) => a.categories.includes(code))
}

/** 登录后才加载收藏/最近；未登录静默清空，不产生错误提示。 */
export async function loadUserData(authenticated: boolean): Promise<void> {
  if (!authenticated) {
    setState({ favorites: [], recent: [] })
    return
  }
  const [favs, recents] = await Promise.allSettled([listFavorites(), listRecent(10)])
  setState({
    favorites: favs.status === 'fulfilled' ? favs.value.items : [],
    recent: recents.status === 'fulfilled' ? recents.value.items : [],
  })
}

export async function searchRemote(q: string, category = ''): Promise<PortalApp[]> {
  const res = await searchApps(q, category)
  return res.items
}

/** 启动成功后更新本地最近访问，无需等下一次接口刷新。 */
export function touchRecent(app: PortalApp): void {
  setState({
    recent: [
      {
        ...app,
        last_visited_at: new Date().toISOString(),
        visit_count: (app.visit_count ?? 0) + 1,
      },
      ...state.recent.filter((r) => r.id !== app.id),
    ].slice(0, 10),
  })
}

export function favoriteIds(): Set<string> {
  return new Set(state.favorites.map((a) => a.id))
}

/** 收藏/取消收藏；失败抛出，由 UI 显示提示。 */
export async function toggleFavorite(app: PortalApp): Promise<boolean> {
  const has = state.favorites.some((a) => a.id === app.id)
  if (has) await removeFavorite(app.id)
  else await addFavorite(app.id)
  setState({
    favorites: has
      ? state.favorites.filter((a) => a.id !== app.id)
      : [...state.favorites, app],
  })
  return !has
}
