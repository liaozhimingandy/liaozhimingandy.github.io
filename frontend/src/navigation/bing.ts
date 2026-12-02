/**
 * Bing 每日壁纸数据源。
 *
 * 主源：后端代理 /v1/bing（服务端转发 Bing 官方 HPImageArchive 接口，
 * 官方接口无 CORS 头浏览器直连必失败，由后端归一化 + 内存缓存直出），
 * 返回近 8 天壁纸列表（当日排首），可做「近 8 天壁纸选择」。
 *
 * 兜底：60s.viki.moe 开源接口（CORS 全开、单图）——后端未部署 / 代理
 * 502 时静态站点仍可用；返回结构 { code, data: { title, copyright,
 * cover, cover_4k, update_date } } 归一化成单元素列表。
 *
 * fetch 可注入，便于 Node 单测；非 200 / 网络失败向上抛可读错误。
 */

import { cloudConfig } from '../config.ts'

export interface BingWallpaper {
  /** 当日壁纸标题（如「帝企鹅的家园」） */
  title: string
  /** 版权信息（含作者，如「帝企鹅，南极洲 (© …)」） */
  copyright: string
  /** 1920x1080 壁纸 URL */
  url: string
  /** UHD 4K 壁纸 URL（官方 urlbase + _UHD.jpg） */
  url4k: string
  /** 缩略图 URL（官方 urlbase + _400x240.jpg，设置面板选择网格用） */
  thumb: string
  /** 壁纸日期（YYYY-MM-DD） */
  date: string
}

/** 第三方兜底接口（单图，返回 { code, data } 结构）。 */
const BING_FALLBACK_ENDPOINT = 'https://60s.viki.moe/v2/bing'

function isHttpUrl(v: unknown): v is string {
  return typeof v === 'string' && /^https?:\/\//i.test(v)
}

/** 官方代理路径：apiBase 为空 = 同源相对路径（Vite dev proxy / 生产后端托管通吃）。 */
function proxyUrl(): string {
  return `${cloudConfig().apiBase}/v1/bing`
}

/** 后端代理：GET /v1/bing → { images: BingWallpaper[] }（近 8 天，当日排首）。 */
async function fetchViaProxy(fetchImpl: typeof globalThis.fetch): Promise<BingWallpaper[]> {
  const resp = await fetchImpl(proxyUrl())
  if (!resp.ok) throw new Error(`代理 ${resp.status}`)
  const body = (await resp.json()) as { images?: unknown }
  const images = Array.isArray(body?.images) ? body.images : []
  const list = images.filter(
    (i): i is BingWallpaper =>
      !!i && typeof i === 'object' && isHttpUrl((i as BingWallpaper).url),
  )
  if (!list.length) throw new Error('代理响应 images 为空')
  return list.map((i) => ({
    title: typeof i.title === 'string' ? i.title : 'Bing 每日壁纸',
    copyright: typeof i.copyright === 'string' ? i.copyright : '',
    url: i.url,
    url4k: isHttpUrl(i.url4k) ? i.url4k : i.url,
    thumb: isHttpUrl(i.thumb) ? i.thumb : i.url,
    date: typeof i.date === 'string' ? i.date : '',
  }))
}

/** 第三方兜底：60s.viki.moe 单图 → 单元素列表。 */
async function fetchViaFallback(fetchImpl: typeof globalThis.fetch): Promise<BingWallpaper[]> {
  let resp: Response
  try {
    resp = await fetchImpl(BING_FALLBACK_ENDPOINT)
  } catch {
    throw new Error('Bing 每日壁纸获取失败，请检查网络')
  }
  if (!resp.ok) throw new Error(`Bing 每日壁纸获取失败（${resp.status}）`)
  let body: unknown
  try {
    body = await resp.json()
  } catch {
    throw new Error('Bing 每日壁纸接口返回异常')
  }
  const data = (body as { data?: Record<string, unknown> }).data
  const url = isHttpUrl(data?.cover) ? data.cover : ''
  if (!url) throw new Error('Bing 每日壁纸接口未返回图片地址')
  return [
    {
      title: typeof data?.title === 'string' ? data.title : 'Bing 每日壁纸',
      copyright: typeof data?.copyright === 'string' ? data.copyright : '',
      url,
      url4k: isHttpUrl(data?.cover_4k) ? data.cover_4k : url,
      thumb: url,
      date: typeof data?.update_date === 'string' ? data.update_date : '',
    },
  ]
}

/** 近 8 天 Bing 壁纸列表（当日排首）：主走后端代理，失败回落第三方接口。 */
export async function fetchBingWallpapers(fetchImpl: typeof globalThis.fetch = globalThis.fetch.bind(globalThis)): Promise<BingWallpaper[]> {
  try {
    return await fetchViaProxy(fetchImpl)
  } catch (proxyErr) {
    console.warn('[nav-wallpaper] 后端代理不可用，回落第三方接口:', proxyErr)
    return await fetchViaFallback(fetchImpl)
  }
}

/** 当日 Bing 壁纸（近 8 天列表首项；兼容旧调用点：开机自动拉取 / 设置刷新按钮）。 */
export async function fetchBingWallpaper(fetchImpl: typeof globalThis.fetch = globalThis.fetch.bind(globalThis)): Promise<BingWallpaper> {
  const list = await fetchBingWallpapers(fetchImpl)
  return list[0]
}
