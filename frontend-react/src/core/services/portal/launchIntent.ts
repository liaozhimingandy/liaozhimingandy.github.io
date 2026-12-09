/** 启动意图：登录后自动续做被登录拦下的应用启动。 */
const KEY = 'ap-react-launch-intent'
const TTL = 10 * 60 * 1000

interface Intent {
  code: string
  at: number
}

export function markLaunchIntent(code: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() } satisfies Intent))
  } catch {
    /* 隐私模式忽略 */
  }
}

export function consumeLaunchIntent(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Intent
    if (typeof value.code !== 'string' || Date.now() - value.at > TTL) return null
    return value.code
  } catch {
    return null
  }
}
