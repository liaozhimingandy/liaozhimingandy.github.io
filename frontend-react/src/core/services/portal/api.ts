import { apiConfigured, cloudConfig, devIdentityOverride, devUserSub } from '@/core/config'
import { currentAccessToken, currentSub } from '@/core/services/auth/logto'

export interface PortalApp {
  id: string
  code: string
  name: string
  subtitle: string
  description: string
  detail: string
  icon_url: string
  cover_url: string
  launch_url: string
  app_type: 'application' | 'tool' | 'game' | 'service'
  open_mode: 'same_tab' | 'new_tab'
  status: 'draft' | 'published' | 'disabled'
  visibility: 'public' | 'private'
  auth_required: boolean
  is_featured: boolean
  show_on_home: boolean
  is_new: boolean
  is_offline_soon: boolean
  sort_order: number
  published_at: string | null
  categories: string[]
  created_at: string
  updated_at: string
  favorited?: boolean
  sort_order_user?: number
  last_visited_at?: string
  visit_count?: number
}

export interface PortalCategory {
  id: string
  code: string
  name: string
  description: string
  icon: string
  parent_id: string | null
  sort_order: number
  status: string
}

export interface AppListResult {
  items: PortalApp[]
  total: number
  page: number
  page_size: number
}

export interface LaunchCheck {
  allowed: boolean
  reason: 'LOGIN_REQUIRED' | 'NOT_DEPLOYED' | 'APP_FORBIDDEN' | null
  message: string
  app: PortalApp
  url?: string
  open_mode?: 'same_tab' | 'new_tab'
}

export class PortalApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message)
    this.name = 'PortalApiError'
  }
}

export async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = await currentAccessToken().catch(() => null)
  if (token) headers.Authorization = `Bearer ${token}`
  const sub = devIdentityOverride() || (await currentSub().catch(() => null)) || devUserSub()
  if (sub) headers['X-User-Sub'] = sub
  return headers
}

/** JSON 请求体快捷构造，供文章/组件等接口复用。 */
export function jsonBody(body: unknown): Pick<RequestInit, 'headers' | 'body'> {
  return {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!apiConfigured()) throw new PortalApiError('后端 API 未配置', 0, 'API_NOT_CONFIGURED')
  const url = `${cloudConfig().apiBase}${path}`
  let res: Response
  try {
    res = await fetch(url, {
      ...init,
      headers: { ...(await authHeaders()), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new PortalApiError('网络请求失败，请稍后重试', 0, 'NETWORK_ERROR')
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    throw new PortalApiError(
      String(body.message ?? '请求失败'),
      res.status,
      String(body.error ?? 'HTTP_ERROR'),
    )
  }
  return body as T
}

export function listApps(
  params: { category?: string; keyword?: string; featured?: boolean; home?: boolean; page?: number; pageSize?: number } = {},
): Promise<AppListResult> {
  const q = new URLSearchParams()
  if (params.category) q.set('category', params.category)
  if (params.keyword) q.set('keyword', params.keyword)
  if (params.featured) q.set('featured', 'true')
  if (params.home) q.set('home', 'true')
  if (params.page) q.set('page', String(params.page))
  if (params.pageSize) q.set('page_size', String(params.pageSize))
  return request<AppListResult>(`/v1/portal/apps${q.toString() ? `?${q}` : ''}`)
}

export function listCategories(): Promise<{ items: PortalCategory[]; total: number }> {
  return request('/v1/portal/categories')
}

export function searchApps(q: string, category = ''): Promise<{ items: PortalApp[]; total: number }> {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (category) params.set('category', category)
  return request(`/v1/portal/apps/search?${params}`)
}

export function getApp(code: string): Promise<PortalApp & { favorited: boolean }> {
  return request(`/v1/portal/apps/${encodeURIComponent(code)}`)
}

export function checkLaunch(code: string): Promise<LaunchCheck> {
  return request(`/v1/portal/apps/${encodeURIComponent(code)}/launch`, { method: 'POST' })
}

export function recordVisit(appId: string): Promise<{ ok: boolean }> {
  return request(`/v1/portal/me/recent/${encodeURIComponent(appId)}`, { method: 'POST' })
}

export function listFavorites(): Promise<{ items: PortalApp[]; total: number }> {
  return request('/v1/portal/me/favorites')
}

export function addFavorite(appId: string): Promise<{ ok: boolean }> {
  return request(`/v1/portal/me/favorites/${encodeURIComponent(appId)}`, { method: 'POST' })
}

export function removeFavorite(appId: string): Promise<{ ok: boolean }> {
  return request(`/v1/portal/me/favorites/${encodeURIComponent(appId)}`, { method: 'DELETE' })
}

export function listRecent(limit = 10): Promise<{ items: PortalApp[]; total: number }> {
  return request(`/v1/portal/me/recent?limit=${limit}`)
}

export interface MyCapabilities {
  authenticated: boolean
  is_admin: boolean
  can_manage_apps: boolean
}

export function getMyCapabilities(): Promise<MyCapabilities> {
  return request('/v1/portal/me/capabilities')
}
