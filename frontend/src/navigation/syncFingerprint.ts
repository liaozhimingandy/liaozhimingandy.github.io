/**
 * 布局内容指纹：用于「内容没变就不推云端」的判重。
 *
 * 背景：每次落盘 saveState 都会刷新 savedAt（时间戳），如果把整个 state 直接
 * 序列化比较，"没有实际修改" 的回写也会被判成新内容，导致云端 revision 虚增。
 * 因此指纹必须排除易变/设备本地字段，只对真实内容做稳定序列化（键递归排序），
 * 保证语义等价的两个对象输出完全一致的字符串。
 *
 * 被排除的设备本地/同步簿记字段：
 *   - savedAt：最后修改时间，不参与内容判等；
 *   - syncVersion：配置同步版本号，只用于冲突比较，不参与内容判等；
 *   - activeBoardId：当前选中的分类 —— 这是设备自己的浏览位置，不是用户配置。
 *     否则 A 设备切到「其它」分类会被推上云端，30 秒内同步到 B 设备，
 *     B 正在看「首页」却被拽走（跨设备分类跳变 bug）。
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
 * 布局内容指纹：排除 savedAt、syncVersion（同步簿记）与 activeBoardId（设备本地
 * 分类选择）后做稳定序列化。两个内容相同的 state 无论键序/版本号/落盘时间/
 * 正在看哪个分类，指纹一定相同；指纹不同 = 用户配置确实变了。
 */
export function stateFingerprint(state: unknown): string {
  if (typeof state !== 'object' || state === null) return stableStringify(state)
  const {
    savedAt: _omitVolatile,
    syncVersion: _omitVersion,
    activeBoardId: _omitDeviceView,
    ...rest
  } = state as Record<string, unknown>
  return stableStringify(rest)
}

/**
 * 剥离设备本地视图状态，得到可上云的 payload：
 * activeBoardId 归一为第一个分类 —— 云端永远不存「某台设备正在看的分类」，
 * 其它设备拉到云端数据也不会被拽到别人正在看的分类上。
 */
export function stripDeviceState<T extends { activeBoardId?: string; boards?: Array<{ id: string }> }>(
  state: T,
): T {
  return { ...state, activeBoardId: state.boards?.[0]?.id ?? '' }
}
