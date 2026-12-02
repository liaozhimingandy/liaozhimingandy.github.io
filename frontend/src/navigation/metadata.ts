/**
 * 网址卡片的 favicon / 标题获取（纯 Web 替代方案）。
 *
 * 浏览器插件可以直接读标签页标题，普通网页受同源策略限制无法抓取任意站点 HTML。
 * 这里用两条公开网页服务做降级链：
 *   1) favicon：Google s2 图像接口（img 标签跨域加载图片不受 CORS 限制），失败回退首字母；
 *   2) 标题：r.jina.ai 文本代理 → allorigins HTML 代理 → 域名兜底。
 * 任何一步失败都不影响添加卡片，只是标题显示域名。
 */

import { cloudConfig } from '../config.ts'
import { currentUtmSource } from '../utils/utm.ts'
import { isRecentFailure, markSuccess } from './faviconCache.ts'

export interface SiteMeta {
  title?: string
  favicon?: string
}

/** 规范化用户输入：补 https、拒绝非 http(s) 协议（防 javascript: 注入）。 */
export function normalizeUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * 跳转外链统一附带来源参数（utm_source=当前访问域名），便于统计各部署域名的引流效果。
 * - 来源取 window.location.hostname（如 go.openaim.cn），无 window 时回退 alsoapp.com；
 * - 仅处理 http(s) 链接（javascript:/data: 等原样返回）；
 * - 已带 utm_source（大小写不敏感）的不覆盖；已有 query/hash 由 URL API 正确拼接。
 */
export function withUtmSource(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url
  try {
    const u = new URL(url)
    for (const key of u.searchParams.keys()) {
      if (key.toLowerCase() === 'utm_source') return url
    }
    u.searchParams.set('utm_source', currentUtmSource())
    return u.toString()
  } catch {
    return url
  }
}

/** favicon 直链（Google s2，64px）。img 标签可直接加载，无 CORS 问题；国内访问不稳定，仅作兜底。 */
export function faviconUrl(url: string): string {
  const host = hostnameOf(url)
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`
}

/**
 * favicon 多源候选链（清晰度优先、避免占位假图）：
 *  1. 用户自定义图标（含上传的 dataURL）
 *  2. 服务端固化源 /v1/favicon?host=（主源，对齐 itab 图标固化 OSS）：后端聚合
 *     favicon.im 高清源等并过滤占位假图，转存自有磁盘 + 7 天 immutable 缓存，
 *     所有浏览器直出自家域名秒开；未固化（404）无缝回退下一条候选
 *  3. 站点直连 /apple-touch-icon.png（多数站点提供 180px 高清图标，img 不受 CORS 限制）
 *  4. 站点直连 /favicon.ico（经典路径；慢站点依赖渲染层看门狗超时跳过）
 *  5. cccyun 国内 favicon 服务（快但多数站只给 32px ICO，作为兜底）
 *  6. DuckDuckGo 图标代理（国内时通时不通，再兜一层）
 *  7. Google s2（国内访问不稳定，最后兜底）
 *
 * 注意：这里**不再直接**使用 favicon.im —— 它对未知域名会返回一张 200 的
 * 「灰圈 + 斜体 f」SVG 占位图（naturalWidth 可能 >0，前端难识别），曾被固化
 * 到 IndexedDB 后一直显示 f。高清抓取交给后端做，后端会识别并丢弃占位图。
 * 渲染层按序尝试：onerror / 看门狗超时切下一个候选，全部失败回退名称文字。
 */
export function faviconChain(url: string, custom?: string): string[] {
  let host = ''
  try {
    host = new URL(url).hostname
  } catch { /* 非法 URL：只保留自定义图标 */ }
  const candidates = [
    custom,
    host ? serverFaviconUrl(host) : '',
    host ? `https://${host}/apple-touch-icon.png` : '',
    host ? `https://${host}/favicon.ico` : '',
    host ? `https://favicon.cccyun.cc/${host}` : '',
    host ? `https://icons.duckduckgo.com/ip3/${host}.ico` : '',
    host ? faviconUrl(url) : '',
  ].filter((s): s is string => !!s)
  return [...new Set(candidates)]
}

/** 服务端固化源（方案 A）：后端 /v1/favicon 统一抓取转存，长缓存直出。
 * apiBase 为空 = 同源模式（fetch 走相对路径，Vite dev proxy / 生产后端托管均可达）。 */
function serverFaviconUrl(host: string): string {
  const base = cloudConfig().apiBase
  return `${base}/v1/favicon?host=${encodeURIComponent(host)}`
}

/** 无自定义图标时的首选候选（直连 favicon.ico 优先，国内网络下通常最快命中）。 */
export function primaryFavicon(url: string, custom?: string): string {
  return faviconChain(url, custom)[0] ?? ''
}

/** 用 Image 对象探测一张图能否成功加载（Node/测试环境无 Image 时视为失败）。 */
export function probeImage(src: string, timeoutMs = 3000): Promise<boolean> {
  const ImageCtor = typeof Image === 'function' ? Image : null
  if (!ImageCtor) return Promise.resolve(false)
  return new Promise((resolve) => {
    const img = new ImageCtor()
    const timer = setTimeout(() => {
      img.src = ''
      resolve(false)
    }, timeoutMs)
    img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth > 0) }
    img.onerror = () => { clearTimeout(timer); resolve(false) }
    img.src = src
  })
}

/**
 * 自动获取 favicon：所有候选并行竞速探测（总耗时 ≈ 单候选超时封顶，串行则最长 5×超时），
 * 按链序取第一个成功者；成功的候选清除失败记录，失败的不写持久缓存
 * （探测并发高，同域排队可能造成「假失败」，持久失败标记交由渲染层实际展示时写入）。
 * 全部失败返回 undefined（调用方落 undefined，渲染层再实时回退）。
 */
export async function resolveFavicon(url: string, custom?: string, timeoutMs = 3000): Promise<string | undefined> {
  const chain = faviconChain(url, custom).filter((src) => !isRecentFailure(src))
  if (!chain.length) return undefined
  const probed = await Promise.allSettled(
    chain.map(async (src) => ((await probeImage(src, timeoutMs)) ? src : Promise.reject(new Error('probe failed')))),
  )
  let succeeded: string | undefined
  probed.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      if (!succeeded) {
        succeeded = chain[i]
        markSuccess(chain[i])
      }
    }
  })
  return succeeded
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: 'follow' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

function titleFromHtml(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (!match) return undefined
  const title = match[1]
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim()
  return title || undefined
}

/**
 * 尝试抓取站点标题；失败时返回 undefined，调用方用域名兜底。
 * 只把用户填写的 URL 传给公开代理，不在本应用服务端中转，符合纯 Web 约束。
 */
export async function fetchSiteTitle(url: string, timeoutMs = 5000): Promise<string | undefined> {
  const target = normalizeUrl(url)
  if (!target) return undefined

  // 1) r.jina.ai：返回 Markdown，标题通常在开头 "# xxx" 或 "Title: xxx"
  try {
    const text = await fetchWithTimeout(`https://r.jina.ai/${target}`, timeoutMs)
    const line = text.split('\n').map((l) => l.trim()).find((l) => /^(#|Title:)/i.test(l))
    if (line) {
      const title = line.replace(/^#+\s*/, '').replace(/^Title:\s*/i, '').trim().slice(0, 80)
      if (title) return title
    }
  } catch { /* 走下一条降级链 */ }

  // 2) allorigins：返回原始 HTML，正则提取 <title>
  try {
    const html = await fetchWithTimeout(
      `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`,
      timeoutMs,
    )
    const title = titleFromHtml(html)
    if (title) return title.slice(0, 80)
  } catch { /* 兜底域名 */ }

  return undefined
}
