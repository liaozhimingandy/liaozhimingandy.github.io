/** Widget Studio API 客户端：组件包 / 版本 / 发布。复用门户鉴权与统一错误形状。 */
import { cloudConfig } from '@/core/config'
import { authHeaders, PortalApiError, request } from '@/core/services/portal/api'

export interface WidgetManifest {
  slug: string
  name: string
  description?: string
  version: number
  tag: string
  defaultSize?: 'small' | 'medium' | 'large'
  permissions?: Array<'storage' | 'http' | 'location' | 'router' | 'clipboard' | 'fullscreen' | 'auth'>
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
  has_compiled?: boolean
  compiled_sha256?: string
  compiled_size?: number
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
  /** 源码与 manifest 和最新版本完全一致时复用旧版本，不再生成新版本号。 */
  reused?: boolean
  unchanged?: boolean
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
  compiled?: string
  publish: boolean
}): Promise<CreateVersionResult> {
  return request<CreateVersionResult>(`/v1/widgets/${id}/versions/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function publishVersion(
  id: string,
  version: number,
  compiled?: string,
): Promise<CreateVersionResult> {
  return request<CreateVersionResult>(`/v1/widgets/${id}/versions/${version}/publish/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(compiled ? { compiled } : {}),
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

export interface WidgetRuntimePayload {
  code: string
  format: 'function' | 'sfc'
  sha256?: string
  sourceSha256?: string
}

/** 读取运行时产物：后台有发布时预编译的函数体就优先返回，否则回退源码。 */
export async function downloadRuntime(id: string, version: number): Promise<WidgetRuntimePayload> {
  const base = cloudConfig().apiBase.replace(/\/+$/, '')
  let res: Response
  try {
    res = await fetch(`${base}/v1/widgets/${encodeURIComponent(id)}/versions/${version}/runtime/`, {
      headers: await authHeaders(),
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new PortalApiError('网络请求失败，请稍后重试', 0, 'NETWORK_ERROR')
  }
  if (!res.ok) {
    throw new PortalApiError('读取运行时产物失败', res.status, 'RUNTIME_HTTP_ERROR')
  }
  return {
    code: await res.text(),
    format: res.headers.get('X-Widget-Format') === 'function' ? 'function' : 'sfc',
    sha256: res.headers.get('X-Widget-SHA256') ?? undefined,
    sourceSha256: res.headers.get('X-Widget-Source-SHA256') ?? undefined,
  }
}

