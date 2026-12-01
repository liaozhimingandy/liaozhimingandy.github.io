/**
 * 热搜榜（纯 Web）：公开 JSON API + 超时降级。
 * 不内置任何需要密钥的第三方服务；失败时组件展示缓存数据或「暂无数据」。
 */
import type { HotPlatform } from './types.ts'

export interface HotItem {
  title: string
  url?: string
  hot?: string
}

export const HOT_PLATFORMS: Array<{ id: HotPlatform; label: string }> = [
  { id: 'weibo', label: '微博' },
  { id: 'zhihu', label: '知乎' },
  { id: 'bilibili', label: 'B站' },
  { id: 'baidu', label: '百度' },
]

const PLATFORM_TYPE: Record<HotPlatform, string> = {
  weibo: 'wbHot',
  zhihu: 'zhihuHot',
  bilibili: 'bili',
  baidu: 'baiduHot',
}

interface VvhanResponse {
  success?: boolean
  data?: Array<{ title?: string; name?: string; url?: string; hot?: string | number; hotValue?: string | number }>
}

async function getJson<T>(url: string, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json() as T
  } finally {
    clearTimeout(timer)
  }
}

/** 按平台拉取热榜；平台端点失败时回退综合榜，仍失败返回空数组。 */
export async function fetchHotSearch(platform: HotPlatform = 'weibo'): Promise<HotItem[]> {
  const endpoints = [
    `https://api.vvhan.com/api/hotlist?type=${PLATFORM_TYPE[platform]}`,
    'https://api.vvhan.com/api/hotlist/all',
  ]
  for (const url of endpoints) {
    try {
      const res = await getJson<VvhanResponse>(url)
      if (!res.success || !Array.isArray(res.data)) continue
      const items = res.data
        .map((d) => ({
          title: (d.title || d.name || '').trim(),
          url: d.url || '',
          hot: d.hot != null ? String(d.hot) : d.hotValue != null ? String(d.hotValue) : '',
        }))
        .filter((d) => !!d.title)
        .slice(0, 20)
      if (items.length) return items
    } catch { /* 下一个端点 */ }
  }
  return []
}
