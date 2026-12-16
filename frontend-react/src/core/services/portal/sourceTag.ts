/**
 * 出站跳转来源标记：默认取当前访问域名，而不是写死某个部署域名。
 *
 * 例：部署在 openaim.cn 时跳转外链带 ?utm_source=openaim.cn，
 *     部署在 www.alsoapp.com 时带 ?utm_source=www.alsoapp.com。
 * 保留 alsoapp.com 作为无 window 环境（Node 单测 / SSR）的兜底。
 */
export const DEFAULT_UTM_SOURCE = 'alsoapp.com'

/** 当前部署域名；浏览器里取 hostname，Node/SSR 回退默认域名。 */
export function currentUtmSource(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname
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
    if (!target.searchParams.has('utm_medium')) target.searchParams.set('utm_medium', 'portal')
    return target.toString()
  } catch {
    return url
  }
}
