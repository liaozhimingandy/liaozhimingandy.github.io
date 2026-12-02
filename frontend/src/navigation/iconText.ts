/**
 * 图标加载失败时的文字兜底：用名称而不是第三方占位图的字母 f。
 * 中文取前两字、英文取首字母，保证 32~60px 的图标方块里不溢出。
 */
export function nameInitial(name: string): string {
  const text = (name || '').trim()
  if (!text) return 'L'
  return /[^\x00-\x7F]/.test(text) ? text.slice(0, 2) : text.charAt(0).toUpperCase()
}
