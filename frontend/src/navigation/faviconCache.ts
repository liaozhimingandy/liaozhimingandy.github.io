/**
 * favicon 候选失败记录缓存（跨会话持久化，短 TTL）。
 *
 * 直连站点 /favicon.ico 对被墙或响应慢的站点会长时间挂起（TCP 超时可达 30~120 秒），
 * img 既不触发 onload 也不触发 onerror —— 这是「图标加载不出来、要加载很久」的主因。
 * 把失败的候选 URL 记下来，后续渲染与探测直接跳过，避免重复等待。
 *
 * TTL 统一 30 分钟：渲染层看门狗已把单候选的最坏代价压到 4s，持久缓存的收益很小，
 * 而长 TTL 的毒化风险（一次服务故障 → 全站图标 24h 不重试）远大于收益 —— 短 TTL
 * 让任何一次源故障最多影响半小时。存储值为「过期时刻」而非「写入时刻」：
 * 旧版本写入的时间戳在新语义下全部早于当前时间，会被视为已过期自动清空（自愈）。
 */

const FAILS_KEY = 'nav-favicon-fails'
/** 失败记录保留时长：30 分钟后允许重试（源可能已恢复）。 */
export const FAIL_TTL = 30 * 60 * 1000

const failures = load()

/** 加载持久缓存：存的是过期时刻，早于当前时间的条目（含旧格式时间戳）全部丢弃。 */
function load(): Map<string, number> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(FAILS_KEY)
    const obj = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>
    const now = Date.now()
    return new Map(
      Object.entries(obj)
        .filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > now),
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
  const expireAt = failures.get(src)
  return expireAt !== undefined && expireAt > Date.now()
}

/** 标记一个候选失败（30 分钟后允许重试）。 */
export function markFailure(src: string): void {
  if (!src) return
  failures.set(src, Date.now() + FAIL_TTL)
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
