/**
 * 出站链接的 utm 来源标记。
 *
 * 通过本系统跳转到外部应用时统一带 `?utm_source=<当前访问域名>`（如
 * go.openaim.cn），让目标站点能识别流量来自哪个部署域名。纯函数，便于 Node 单测。
 *
 * 规则：
 *  - 只处理绝对 http(s) 链接；本站相对路径（/xxx）、mailto:、锚点等原样返回；
 *  - 已有任意 utm_source（大小写不敏感）时不覆盖，避免重复；
 *  - 保留原有 query / hash，utm 参数插在 hash 之前；
 *  - 非法 URL 原样返回，绝不因拼接失败阻断跳转。
 */
import { currentUtmSource, DEFAULT_UTM_SOURCE } from '../../utils/utm.ts'

/** 无 window 环境（Node 单测 / SSR）的兜底值，保留导出兼容既有调用方。 */
export const UTM_SOURCE = DEFAULT_UTM_SOURCE

export function withSourceTag(url: string): string {
  const raw = (url ?? '').trim()
  if (!raw) return raw

  // 相对路径 / 协议相对 / 非 http(s)（mailto、tel、data、javascript 等）不加
  if (!/^https?:\/\//i.test(raw)) return raw

  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return raw
  }

  // 已带 utm_source（任意值）则尊重原值，不覆盖
  for (const key of parsed.searchParams.keys()) {
    if (key.toLowerCase() === 'utm_source') return raw
  }

  parsed.searchParams.set('utm_source', currentUtmSource())
  return parsed.toString()
}
