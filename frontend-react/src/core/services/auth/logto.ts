/**
 * Logto 登录态封装（@logto/browser）。
 * 未配置或 VITE_LOGTO_DISABLED=1 时全部降级为空操作，不阻断页面。
 */
import LogtoClient from '@logto/browser'
import { logtoConfig, type LogtoConfig } from '@/core/config'

let client: LogtoClient | null = null
let lastAuthState: AuthState | null = null
let initPromise: Promise<AuthState> | null = null

function cfg(): LogtoConfig {
  return logtoConfig()
}

function getClient(): LogtoClient | null {
  if (!cfg().enabled) return null
  if (client === null) {
    const c = cfg()
    client = new LogtoClient(
      {
        endpoint: c.endpoint,
        appId: c.appId,
        resources: c.resource ? [c.resource] : [],
        scopes: c.scopes,
        requestTimeoutMs: 10000,
      },
      true,
    )
  }
  return client
}

export interface AuthState {
  configured: boolean
  authenticated: boolean
  sub: string | null
}

export interface DisplayUser {
  sub: string
  name: string
  email: string
  picture: string
}

export function isConfigured(): boolean {
  return cfg().enabled
}

function hasCallbackParams(): boolean {
  const q = new URLSearchParams(window.location.search)
  return q.has('code') && q.has('state')
}

function stripCallbackParams(): void {
  const url = new URL(window.location.href)
  for (const k of ['code', 'state', 'iss', 'session_state', 'error', 'error_description']) {
    url.searchParams.delete(k)
  }
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
}

async function runInitAuth(): Promise<AuthState> {
  let c: LogtoClient | null
  try {
    c = getClient()
  } catch {
    lastAuthState = { configured: false, authenticated: false, sub: null }
    return lastAuthState
  }
  if (!c) {
    lastAuthState = { configured: false, authenticated: false, sub: null }
    return lastAuthState
  }
  const isCallback = hasCallbackParams()
  try {
    if (isCallback) {
      const clean = new URL(window.location.href)
      clean.hash = ''
      await c.handleSignInCallback(clean.toString())
    }
    const authed = await c.isAuthenticated()
    const sub = authed ? (await c.getIdTokenClaims()).sub : null
    lastAuthState = { configured: true, authenticated: authed, sub: sub ?? null }
    return lastAuthState
  } catch {
    lastAuthState = { configured: true, authenticated: false, sub: null }
    return lastAuthState
  } finally {
    if (isCallback) stripCallbackParams()
  }
}

/** main.tsx 与导航页都可能触发初始化；共享同一个 Promise，避免回调被处理两次。 */
export function initAuth(): Promise<AuthState> {
  if (!initPromise) initPromise = runInitAuth()
  return initPromise
}

export async function signIn(): Promise<void> {
  await getClient()?.signIn({ redirectUri: cfg().redirectUri })
}

export async function signOut(): Promise<void> {
  const c = getClient()
  if (!c) {
    lastAuthState = { configured: false, authenticated: false, sub: null }
    return
  }
  await c.clearAllTokens()
  lastAuthState = { configured: true, authenticated: false, sub: null }
  window.location.assign(cfg().postLogoutRedirectUri)
}

export async function isAuthenticated(): Promise<boolean> {
  const c = getClient()
  if (!c) return false
  try {
    return await c.isAuthenticated()
  } catch {
    return false
  }
}

export async function currentSub(): Promise<string | null> {
  const c = getClient()
  if (!c) return null
  try {
    if (!(await c.isAuthenticated())) return null
    return (await c.getIdTokenClaims()).sub ?? null
  } catch {
    return null
  }
}

export async function currentAccessToken(): Promise<string | null> {
  const c = getClient()
  if (!c) return null
  try {
    if (!(await c.isAuthenticated())) return null
    return await c.getAccessToken(cfg().resource || undefined)
  } catch {
    return null
  }
}

export async function displayUser(): Promise<DisplayUser | null> {
  const c = getClient()
  if (!c) return null
  try {
    if (!(await c.isAuthenticated())) return null
    const claims = await c.getIdTokenClaims()
    return {
      sub: claims.sub,
      name: String(claims.name ?? claims.username ?? ''),
      email: String(claims.email ?? ''),
      picture: String(claims.picture ?? ''),
    }
  } catch {
    return null
  }
}
