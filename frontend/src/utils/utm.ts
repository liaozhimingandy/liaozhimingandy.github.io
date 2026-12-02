/**
 * 出站跳转来源标记：默认取当前访问域名，而不是写死某个部署域名。
 *
 * 例：部署在 go.openaim.cn 时跳转外链带 ?utm_source=go.openaim.cn，
 * 部署在 www.alsoapp.com 时带 ?utm_source=www.alsoapp.com。
 * 保留 alsoapp.com 作为无 window 环境（Node 单测 / SSR）的兜底。
 */
export const DEFAULT_UTM_SOURCE = 'alsoapp.com'

export function currentUtmSource(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname
  }
  return DEFAULT_UTM_SOURCE
}
