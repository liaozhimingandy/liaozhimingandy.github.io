/**
 * 前端构建期配置（与后端 API 契约保持一致）。
 * 业务代码不散读 import.meta.env；所有部署差异集中在这里做降级。
 */
const ENV: ImportMetaEnv = import.meta.env

export const DEFAULT_LOGTO_ENDPOINT = 'https://account.alsoapp.com'
export const DEFAULT_LOGTO_APP_ID = 'plu65e7c0nypndqg7s4hp'
export const PUBLIC_BASE: string = ENV.BASE_URL || '/'

export interface LogtoConfig {
  enabled: boolean
  endpoint: string
  appId: string
  resource: string
  redirectUri: string
  postLogoutRedirectUri: string
  scopes: string[]
}

function trim(v: string | undefined): string {
  return (v ?? '').trim()
}

function apiBase(): string {
  return trim(ENV.VITE_API_BASE_URL).replace(/\/+$/, '')
}

export function apiConfigured(): boolean {
  return true
}

export function cloudConfig(): { apiBase: string } {
  return { apiBase: apiBase() }
}

export function resolveLogtoConfig(env: Partial<ImportMetaEnv> = {}, origin = ''): LogtoConfig {
  const endpoint = (trim(env.VITE_LOGTO_ENDPOINT) || DEFAULT_LOGTO_ENDPOINT).replace(/\/+$/, '')
  const appId = trim(env.VITE_LOGTO_APP_ID) || DEFAULT_LOGTO_APP_ID
  const disabled = trim(env.VITE_LOGTO_DISABLED) === '1'
  const rawRedirect = trim(env.VITE_LOGTO_REDIRECT_URI)
  let redirectUri = rawRedirect
  if (!redirectUri && origin) {
    redirectUri = new URL(trim(env.BASE_URL) || '/', origin).toString().replace(/\/?$/, '/')
  }
  return {
    enabled: !disabled && !!endpoint && !!appId && !!redirectUri,
    endpoint,
    appId,
    resource: trim(env.VITE_LOGTO_RESOURCE),
    redirectUri,
    postLogoutRedirectUri: trim(env.VITE_LOGTO_POST_LOGOUT_REDIRECT_URI) || redirectUri,
    scopes: trim(env.VITE_LOGTO_SCOPES)
      ? trim(env.VITE_LOGTO_SCOPES).split(',').map((s) => s.trim()).filter(Boolean)
      : [],
  }
}

export function logtoConfig(): LogtoConfig {
  return resolveLogtoConfig(ENV, typeof window === 'undefined' ? '' : window.location.origin)
}

export function logtoEnabled(): boolean {
  return logtoConfig().enabled
}

export function devUserSub(): string {
  return trim(ENV.VITE_DEV_USER_SUB)
}

export function devIdentityOverride(): string {
  return ENV.DEV ? devUserSub() : ''
}
