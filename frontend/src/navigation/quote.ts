/**
 * 每日一言数据源（纯 Web）：优先 hitokoto 一言公开接口，失败降级为内置语录。
 * 按天缓存 + 失败计数，避免每次进入简洁模式都发请求。
 */

export interface DailyQuote {
  text: string
  /** 出处 / 作者，可能为「佚名」 */
  author: string
  /** 是否来自在线接口 */
  remote: boolean
}

const FALLBACK_QUOTES: Array<{ text: string; author: string }> = [
  { text: '争事闲磨芳草歇。客里风光，又过清明节。', author: '苏轼' },
  { text: '生活明朗，万物可爱。', author: '丰子恺' },
  { text: '且将新火试新茶，诗酒趁年华。', author: '苏轼' },
  { text: '你不必很厉害才能开始，但要开始才能很厉害。', author: '佚名' },
  { text: '所有闪闪发光的日子，都源于平凡的坚持。', author: '佚名' },
  { text: '保持热爱，奔赴山海。', author: '佚名' },
  { text: '慢一点也没关系，重要的是一直在走。', author: '佚名' },
  { text: '心里有光，慢食三餐。', author: '汪曾祺' },
]

const HITOKOTO_URL = 'https://v1.hitokoto.cn/?encode=json&max_length=32'
const REQUEST_TIMEOUT_MS = 4500

/** 模块级缓存：同一会话内同一天只请求一次。 */
let cache: { day: number; quote: DailyQuote } | null = null

function dayKey(): number {
  return Math.floor(Date.now() / 86400000)
}

function fallback(): DailyQuote {
  const list = FALLBACK_QUOTES
  const pick = list[Math.floor(Math.random() * list.length)] ?? list[0]
  return { text: pick.text, author: pick.author, remote: false }
}

/**
 * 获取今日一言；`force` 为 true 时跳过当日缓存重新请求。
 * 在线接口超时 / 断网 / 结构异常时返回内置语录，绝不抛错。
 */
export async function dailyQuote(force = false): Promise<DailyQuote> {
  if (!force && cache && cache.day === dayKey()) return cache.quote
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    const res = await fetch(HITOKOTO_URL, { signal: controller.signal })
    clearTimeout(timer)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as { hitokoto?: unknown; from?: unknown }
    const text = typeof data.hitokoto === 'string' ? data.hitokoto.trim() : ''
    if (!text) throw new Error('empty quote')
    const quote: DailyQuote = {
      text,
      author: typeof data.from === 'string' && data.from.trim() ? data.from.trim() : '一言',
      remote: true,
    }
    cache = { day: dayKey(), quote }
    return quote
  } catch {
    const quote = fallback()
    // 失败也按天缓存，避免频繁请求；next day 自动重试
    cache = { day: dayKey(), quote }
    return quote
  }
}

/** 同步取当日兜底语录（组件初始化占位，避免闪空）。 */
export function fallbackQuote(): DailyQuote {
  return { ...fallback(), remote: false }
}
