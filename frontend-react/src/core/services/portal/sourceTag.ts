/**
 * 出站跳转来源标记：默认取当前访问域名的一级域名（可注册根域），而不是写死某个部署域名。
 *
 * 例：部署在 go.openaim.cn 时跳转外链带 ?utm_source=openaim.cn，
 *     部署在 www.alsoapp.com 时带 ?utm_source=alsoapp.com。
 * 保留 alsoapp.com 作为无 window 环境（Node 单测 / SSR）的兜底。
 */
export const DEFAULT_UTM_SOURCE = 'alsoapp.com'

/** 常见二级公共后缀：这些要保留三段（如 www.baidu.com.cn -> baidu.com.cn）。 */
const SECOND_LEVEL_SUFFIXES = new Set([
  'com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn', 'ac.cn',
  'com.hk', 'com.tw', 'com.sg', 'co.jp', 'co.uk',
])

/** 取一级域名（eTLD+1）：go.openaim.cn -> openaim.cn，www.alsoapp.com -> alsoapp.com。 */
export function registrableDomain(host: string): string {
  const h = host.toLowerCase().trim().replace(/\.$/, '')
  // 单段（localhost）或 IP 地址原样返回
  if (!h.includes('.') || /^\d+(\.\d+){3}$/.test(h)) return h
  const parts = h.split('.')
  const last2 = parts.slice(-2).join('.')
  if (parts.length >= 3 && SECOND_LEVEL_SUFFIXES.has(last2)) return parts.slice(-3).join('.')
  return last2
}

/** 当前部署域名的一级域名；浏览器里取 hostname，Node/SSR 回退默认域名。 */
export function currentUtmSource(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return registrableDomain(window.location.hostname)
  }
  return DEFAULT_UTM_SOURCE
}

/** 外部链接统一带来源标记，便于目标站点识别导流。已有 utm_source 则不覆盖。 */
export function withSourceTag(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url
  try {
    const target = new URL(url)
    // 大小写不敏感判重：目标链接自带 UTM_SOURCE / utm_source 都视为已有
    for (const key of target.searchParams.keys()) {
      if (key.toLowerCase() === 'utm_source') return url
    }
    target.searchParams.set('utm_source', currentUtmSource())
    return target.toString()
  } catch {
    return url
  }
}
