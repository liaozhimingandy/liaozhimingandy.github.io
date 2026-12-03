/**
 * 导航配置跨设备同步的版本比较与合并（纯函数，便于单测）。
 *
 * 权威判据是 syncVersion（每次真实修改 +1），savedAt 只在双方都缺少版本号
 * （旧客户端 / 历史数据）时作为兜底。绝不能只看内容 hash：hash 只能判断
 * 「是否相同」，无法判断「谁更新」。
 */
import type { NavBoard, NavCard, NavState } from './types.ts'

export type Freshness = 'local' | 'remote' | 'same'

/** 读取配置同步版本；旧数据没有该字段时视为 0。 */
export function configVersionOf(state: Pick<NavState, 'syncVersion'>): number {
  const v = Number(state.syncVersion)
  return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0
}

/** 读取最后修改时间；非法/缺失时视为 0。 */
export function savedAtOf(state: Pick<NavState, 'savedAt'>): number {
  const t = Number(state.savedAt)
  return Number.isFinite(t) && t > 0 ? t : 0
}

/**
 * 比较哪一侧更新：
 *  - 版本号不同 → 版本号大的一方更新；
 *  - 版本号相同且都为 0（旧数据）→ 用 savedAt 兜底；
 *  - 其余相同 → same（内容不同时由调用方按冲突处理）。
 */
export function compareFreshness(
  local: Pick<NavState, 'syncVersion' | 'savedAt'>,
  remote: Pick<NavState, 'syncVersion' | 'savedAt'>,
): Freshness {
  const lv = configVersionOf(local)
  const rv = configVersionOf(remote)
  if (lv !== rv) return lv > rv ? 'local' : 'remote'
  if (lv === 0) {
    const lt = savedAtOf(local)
    const rt = savedAtOf(remote)
    if (lt !== rt) return lt > rt ? 'local' : 'remote'
  }
  return 'same'
}

export interface ConfigSummary {
  boards: number
  cards: number
}

export function summarizeConfig(state: Pick<NavState, 'boards'>): ConfigSummary {
  return {
    boards: state.boards.length,
    cards: state.boards.reduce((sum, b) => sum + b.cards.length, 0),
  }
}

/**
 * 合并本地与云端配置（保守并集）：
 *  - 分类按 id 对齐；同名不同 id 视为两个分类，保留双方；
 *  - 同一分类内卡片按 id 并集；重复 id 由更新的一侧胜出；
 *  - 设置整体取更新的一侧（字段级合并无法判断意图，避免产生混合配置）；
 *  - activeBoardId 保留本机当前分类，维持设备本地浏览位置。
 *
 * 已知取舍：并集无法表达「删除」。若一侧删除了分类/卡片，另一侧仍保留，
 * 合并后该项会回来。因此 UI 必须提示「合并会保留双方新增，删除项可能恢复」，
 * 并给用户「只用本机 / 只用云端」的明确出口。
 */
export function mergeNavStates(local: NavState, remote: NavState): NavState {
  const freshness = compareFreshness(local, remote)
  const preferRemote = freshness === 'remote'
  const preferred = preferRemote ? remote : local
  const fallback = preferRemote ? local : remote

  const mergedBoards: NavBoard[] = []
  const remoteBoardById = new Map(remote.boards.map((b) => [b.id, b]))
  const consumedRemote = new Set<string>()

  for (const localBoard of local.boards) {
    const remoteBoard = remoteBoardById.get(localBoard.id)
    if (!remoteBoard) {
      mergedBoards.push(cloneBoard(localBoard))
      continue
    }
    consumedRemote.add(remoteBoard.id)
    mergedBoards.push(mergeBoard(localBoard, remoteBoard, preferRemote))
  }
  for (const remoteBoard of remote.boards) {
    if (!consumedRemote.has(remoteBoard.id)) mergedBoards.push(cloneBoard(remoteBoard))
  }

  const activeBoardId = mergedBoards.some((b) => b.id === local.activeBoardId)
    ? local.activeBoardId
    : mergedBoards[0]?.id ?? ''

  const version = Math.max(local.version, remote.version)
  const syncVersion = Math.max(configVersionOf(local), configVersionOf(remote)) + 1

  return {
    version,
    syncVersion,
    savedAt: Date.now(),
    boards: mergedBoards.length ? mergedBoards : cloneBoards(fallback.boards),
    activeBoardId,
    settings: JSON.parse(JSON.stringify(preferred.settings)) as NavState['settings'],
  }
}

function mergeBoard(local: NavBoard, remote: NavBoard, preferRemote: boolean): NavBoard {
  const primary = preferRemote ? remote : local
  const secondary = preferRemote ? local : remote
  const cards: NavCard[] = []
  const secondaryById = new Map(secondary.cards.map((c) => [c.id, c]))
  const consumed = new Set<string>()

  for (const card of primary.cards) {
    cards.push(cloneCard(card))
    const twin = secondaryById.get(card.id)
    if (twin) consumed.add(twin.id)
  }
  for (const card of secondary.cards) {
    if (!consumed.has(card.id)) cards.push(cloneCard(card))
  }

  return {
    ...cloneBoard(primary),
    cards,
  }
}

function cloneBoards(boards: NavBoard[]): NavBoard[] {
  return boards.map(cloneBoard)
}

function cloneBoard(board: NavBoard): NavBoard {
  return { ...board, cards: board.cards.map(cloneCard) }
}

function cloneCard(card: NavCard): NavCard {
  return JSON.parse(JSON.stringify(card)) as NavCard
}
