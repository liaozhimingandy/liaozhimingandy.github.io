/** 外部链接统一带来源标记，便于目标站点识别 Also Apps 导流。 */
export function withSourceTag(url: string): string {
  try {
    const target = new URL(url)
    if (!target.searchParams.has('utm_source')) target.searchParams.set('utm_source', 'alsoapp.com')
    if (!target.searchParams.has('utm_medium')) target.searchParams.set('utm_medium', 'portal')
    return target.toString()
  } catch {
    return url
  }
}
