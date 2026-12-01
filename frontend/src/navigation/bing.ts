/**
 * Bing 每日壁纸数据源（60s.viki.moe 开源接口，CORS 全开）。
 *
 * 接口：GET https://60s.viki.moe/v2/bing
 * 返回：{ code: 200, data: { title, copyright, cover, cover_4k, update_date } }
 *  - cover     1920x1080 每日一图（国内直连可用）
 *  - cover_4k  UHD 版本
 * fetch 可注入，便于 Node 单测；非 200 code / 网络失败向上抛可读错误。
 */

export interface BingWallpaper {
  /** 当日壁纸标题（如「帝企鹅的家园」） */
  title: string
  /** 版权信息（含作者，如「帝企鹅，南极洲 (© …)」） */
  copyright: string
  /** 1920x1080 壁纸 URL */
  url: string
  /** UHD 4K 壁纸 URL */
  url4k: string
  /** 更新日期（接口返回的 update_date 字符串） */
  date: string
}

const BING_ENDPOINT = 'https://60s.viki.moe/v2/bing'

export async function fetchBingWallpaper(fetchImpl: typeof globalThis.fetch = globalThis.fetch.bind(globalThis)): Promise<BingWallpaper> {
  let resp: Response
  try {
    resp = await fetchImpl(BING_ENDPOINT)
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
  const url = typeof data?.cover === 'string' && /^https?:\/\//i.test(data.cover) ? data.cover : ''
  if (!url) throw new Error('Bing 每日壁纸接口未返回图片地址')
  return {
    title: typeof data?.title === 'string' ? data.title : 'Bing 每日壁纸',
    copyright: typeof data?.copyright === 'string' ? data.copyright : '',
    url,
    url4k: typeof data?.cover_4k === 'string' && /^https?:\/\//i.test(data.cover_4k) ? data.cover_4k : url,
    date: typeof data?.update_date === 'string' ? data.update_date : '',
  }
}
