/** 配置内容指纹：排除每次都变的时间戳、同步版本号和设备本地分类选择。 */

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const s = JSON.stringify(value)
    return s === undefined ? 'null' : s
  }
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`
}

export function stateFingerprint(state: unknown): string {
  if (typeof state !== 'object' || state === null) return stableStringify(state)
  const {
    savedAt: _savedAt,
    syncVersion: _syncVersion,
    activeBoardId: _activeBoardId,
    ...rest
  } = state as Record<string, unknown>
  return stableStringify(rest)
}

export function stripDeviceState<T extends { activeBoardId?: string; boards?: Array<{ id: string }> }>(state: T): T {
  return { ...state, activeBoardId: state.boards?.[0]?.id ?? '' }
}
