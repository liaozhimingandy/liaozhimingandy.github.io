/**
 * 网址卡片的 favicon / 标题获取（纯 Web 替代方案）。
 *
 * 浏览器插件可以直接读标签页标题，普通网页受同源策略限制无法抓取任意站点 HTML。
 * 这里用两条公开网页服务做降级链：
 *   1) favicon：Google s2 图像接口（img 标签跨域加载图片不受 CORS 限制），失败回退首字母；
 *   2) 标题：r.jina.ai 文本代理 → allorigins HTML 代理 → 域名兜底。
 * 任何一步失败都不影响添加卡片，只是标题显示域名。
 */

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

/** favicon 直链（Google s2，64px）。img 标签可直接加载，无 CORS 问题；国内访问不稳定，仅作兜底。 */
export function faviconUrl(url: string): string {
  const host = hostnameOf(url)
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`
}

/**
 * favicon 多源候选链（按可靠性从高到低）：
 *  1. 用户自定义图标（含上传的 dataURL）
 *  2. cccyun 国内公共 favicon 服务（主源：国内网络下最快最稳，实测 ~0.4s）
 *  3. favicon.im 国际镜像
 *  4. 站点直连 /favicon.ico（img 标签加载不受 CORS 限制；对被墙/慢站点会挂起，
 *     依赖渲染层看门狗超时与失败缓存跳过）
 *  5. Google s2 兜底（国内访问不稳定）
 * 渲染层按序尝试：onerror / 看门狗超时切下一个候选，全部失败回退首字母。
 * （原主源 api.iowen.cn 证书已过期下线：HTTPS 握手失败秒级 onerror，
 *   不但拖慢每个图标的第一步，还会把全部候选毒化进失败缓存 24 小时。）
 */
export function faviconChain(url: string, custom?: string): string[] {
  let host = ''
  try {
    host = new URL(url).hostname
  } catch { /* 非法 URL：只保留自定义图标 */ }
  const candidates = [
    custom,
    host ? `https://favicon.cccyun.cc/${host}` : '',
    host ? `https://favicon.im/${host}?larger=true` : '',
    host ? `https://${host}/favicon.ico` : '',
    host ? faviconUrl(url) : '',
  ].filter((s): s is string => !!s)
  return [...new Set(candidates)]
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
