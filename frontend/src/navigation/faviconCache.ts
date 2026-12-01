/**
 * favicon 候选失败记录缓存（跨会话持久化）。
 *
 * 直连站点 /favicon.ico 对被墙或响应慢的站点会长时间挂起（TCP 超时可达 30~120 秒），
 * img 既不触发 onload 也不触发 onerror —— 这是「图标加载不出来、要加载很久」的主因。
 * 把失败的候选 URL 记下来（24 小时过期），后续渲染与探测直接跳过，
 * 避免每次启动都对着同一批挂起地址重复等待。
 */

const FAILS_KEY = 'nav-favicon-fails'
/** 失败记录保留时长：24 小时后允许重试（站点可能已恢复）。 */
const FAIL_TTL = 24 * 60 * 60 * 1000

const failures = load()

function load(): Map<string, number> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(FAILS_KEY)
    const obj = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>
    const now = Date.now()
    return new Map(
      Object.entries(obj)
        .filter((e): e is [string, number] => typeof e[1] === 'number' && now - e[1] < FAIL_TTL),
    )
  } catch {
    return new Map()
  }
}

let saveTimer: ReturnType<typeof setTimeout> | undefined

function persist(): void {
  if (typeof localStorage === 'undefined') return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(FAILS_KEY, JSON.stringify(Object.fromEntries(failures)))
    } catch { /* 存储满 / 隐私模式：失败记录仅保留在内存 */ }
  }, 500)
}

/** 候选 URL 是否在 TTL 内失败过（渲染与探测都应跳过）。 */
export function isRecentFailure(src: string): boolean {
  const ts = failures.get(src)
  return ts !== undefined && Date.now() - ts < FAIL_TTL
}

/** 标记一个候选失败（写缓存 + 防抖持久化）。 */
export function markFailure(src: string): void {
  if (!src) return
  failures.set(src, Date.now())
  persist()
}

/** 标记一个候选成功（清除失败记录）。 */
export function markSuccess(src: string): void {
  if (failures.delete(src)) persist()
}

/** 供测试重置内存态。 */
export function resetFailures(): void {
  failures.clear()
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(FAILS_KEY) } catch { /* ignore */ }
  }
}
