/**
 * 布局内容指纹：用于「内容没变就不推云端」的判重。
 *
 * 背景：每次落盘 saveState 都会刷新 savedAt（时间戳），如果把整个 state 直接
 * 序列化比较，"没有实际修改" 的回写也会被判成新内容，导致云端 revision 虚增。
 * 因此指纹必须排除 savedAt 这类每次落盘必变的易变字段，只对真实内容做
 * 稳定序列化（键递归排序），保证语义等价的两个对象输出完全一致的字符串。
 */

/** 稳定序列化：对象键递归排序、跳过 undefined 值，数组保持顺序。 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const s = JSON.stringify(value)
    return s === undefined ? 'null' : s
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(',')}]`
  }
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`
}

/**
 * 布局内容指纹：排除 savedAt（每次落盘都变）后做稳定序列化。
 * 两个内容相同的 state 无论键序/落盘时间如何，指纹一定相同；
 * 指纹不同 = 内容确实变了，才需要推送云端。
 */
export function stateFingerprint(state: unknown): string {
  if (typeof state !== 'object' || state === null) return stableStringify(state)
  const { savedAt: _omitVolatile, ...rest } = state as Record<string, unknown>
  return stableStringify(rest)
}
