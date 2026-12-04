/** Widget Studio API 客户端：组件包 / 版本 / 发布。复用门户鉴权与统一错误形状。 */
import { cloudConfig } from '@/config.ts'
import { authHeaders, PortalApiError, request } from '@/services/portal/api.ts'

export interface WidgetManifest {
  slug: string
  name: string
  description?: string
  version: number
  tag: string
  defaultSize?: 'small' | 'medium' | 'large'
  permissions?: Array<'storage' | 'http' | 'location' | 'router' | 'clipboard' | 'fullscreen'>
  author?: string
}

export interface WidgetPackage {
  id: string
  slug: string
  name: string
  description: string
  icon: string
  author_sub?: string
  author_name: string
  visibility: 'private' | 'public'
  status: 'draft' | 'published' | 'disabled'
  latest_version: number
  manifest: Partial<WidgetManifest>
  created_at: string
  updated_at: string
}

export interface WidgetVersion {
  id: string
  widget_id: string
  version: number
  manifest: WidgetManifest
  sha256: string
  size: number
  status: 'draft' | 'published' | 'disabled'
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface WidgetDetail {
  item: WidgetPackage
  versions: WidgetVersion[]
}

export interface CreateVersionResult {
  item: WidgetVersion
  package: WidgetPackage
}

export async function listMyWidgets(): Promise<WidgetPackage[]> {
  const res = await request<{ items: WidgetPackage[] }>('/v1/widgets/')
  return res.items
}

/** 公开社区目录：published + public，不含系统动态组件。 */
export async function listPublishedWidgets(): Promise<WidgetPackage[]> {
  const res = await request<{ items: WidgetPackage[] }>('/v1/widgets/catalog/')
  return res.items
}

/** 系统动态组件清单：时钟/下班/天气之外的后台组件。源码需再按版本读取。 */
export async function listSystemWidgets(): Promise<WidgetPackage[]> {
  const res = await request<{ items: WidgetPackage[] }>('/v1/widgets/system/')
  return res.items
}

export async function getWidget(id: string): Promise<WidgetDetail> {
  return request<WidgetDetail>(`/v1/widgets/${id}/`)
}

export async function createWidget(payload: {
  slug: string
  name: string
  description?: string
  author_name?: string
  visibility?: 'private' | 'public'
}): Promise<WidgetPackage> {
  const res = await request<{ item: WidgetPackage }>('/v1/widgets/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return res.item
}

export async function patchWidget(id: string, payload: {
  name?: string
  description?: string
  author_name?: string
  visibility?: 'private' | 'public'
  status?: 'draft' | 'published' | 'disabled'
}): Promise<WidgetPackage> {
  const res = await request<{ item: WidgetPackage }>(`/v1/widgets/${id}/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return res.item
}

export async function createVersion(id: string, payload: {
  manifest: WidgetManifest
  script: string
  publish: boolean
}): Promise<CreateVersionResult> {
  return request<CreateVersionResult>(`/v1/widgets/${id}/versions/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function publishVersion(id: string, version: number): Promise<CreateVersionResult> {
  return request<CreateVersionResult>(`/v1/widgets/${id}/versions/${version}/publish/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
}

export async function deleteWidget(id: string): Promise<void> {
  await request<{ ok: boolean }>(`/v1/widgets/${id}/`, { method: 'DELETE' })
}

/** 读取某版本脚本。接口返回 text/javascript，不是 JSON，因此单独封装。 */
export async function downloadScript(id: string, version: number): Promise<string> {
  const base = cloudConfig().apiBase.replace(/\/+$/, '')
  let res: Response
  try {
    res = await fetch(`${base}/v1/widgets/${encodeURIComponent(id)}/versions/${version}/script/`, {
      headers: await authHeaders(),
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new PortalApiError('网络请求失败，请稍后重试', 0, 'NETWORK_ERROR')
  }
  if (!res.ok) {
    throw new PortalApiError('读取脚本失败', res.status, 'SCRIPT_HTTP_ERROR')
  }
  return res.text()
}
