/** Bing 每日壁纸：后端 /v1/bing 优先，失败回落 60s.viki.moe。 */
import { cloudConfig } from '@/core/config'

export interface BingWallpaper {
  title: string
  copyright: string
  url: string
  url4k?: string
  thumb?: string
  date?: string
}

interface RawBing {
  title?: unknown
  copyright?: unknown
  url?: unknown
  url4k?: unknown
  thumb?: unknown
  date?: unknown
}

function normalize(item: RawBing): BingWallpaper | null {
  if (typeof item.url !== 'string' || !/^https?:\/\//i.test(item.url)) return null
  return {
    title: typeof item.title === 'string' ? item.title : 'Bing 每日壁纸',
    copyright: typeof item.copyright === 'string' ? item.copyright : '',
    url: item.url,
    url4k: typeof item.url4k === 'string' ? item.url4k : undefined,
    thumb: typeof item.thumb === 'string' ? item.thumb : undefined,
    date: typeof item.date === 'string' ? item.date : undefined,
  }
}

async function viaProxy(): Promise<BingWallpaper[]> {
  const base = cloudConfig().apiBase.replace(/\/+$/, '')
  const res = await fetch(`${base}/v1/bing`, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`Bing 代理 ${res.status}`)
  const body = await res.json() as { images?: RawBing[] }
  const images = Array.isArray(body.images) ? body.images.map(normalize).filter((x): x is BingWallpaper => !!x) : []
  if (!images.length) throw new Error('Bing 代理未返回图片')
  return images
}

async function viaFallback(): Promise<BingWallpaper[]> {
  const res = await fetch('https://60s.viki.moe/v2/bing', { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`Bing 兜底 ${res.status}`)
  const body = await res.json() as { data?: RawBing }
  const one = body.data ? normalize(body.data) : null
  if (!one) throw new Error('Bing 兜底未返回图片')
  return [one]
}

export async function fetchBingWallpapers(): Promise<BingWallpaper[]> {
  try {
    return await viaProxy()
  } catch {
    return await viaFallback()
  }
}

export async function fetchBingWallpaper(): Promise<BingWallpaper> {
  return (await fetchBingWallpapers())[0]
}
