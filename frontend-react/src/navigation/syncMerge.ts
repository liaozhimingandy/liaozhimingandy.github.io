/** 导航配置跨设备同步的版本比较与保守合并。 */
import type { NavBoard, NavCard, NavState } from './types'

export type Freshness = 'local' | 'remote' | 'same'

export function configVersionOf(state: Pick<NavState, 'syncVersion'>): number {
  const v = Number(state.syncVersion)
  return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0
}

export function savedAtOf(state: Pick<NavState, 'savedAt'>): number {
  const t = Number(state.savedAt)
  return Number.isFinite(t) && t > 0 ? t : 0
}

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

/** 保守并集：分类/卡片按 id 合并，设置取更新一侧，设备当前分类保留本机。 */
export function mergeNavStates(local: NavState, remote: NavState): NavState {
  const preferred = compareFreshness(local, remote) === 'remote' ? remote : local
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
    mergedBoards.push(mergeBoard(localBoard, remoteBoard, preferred === remote))
  }
  for (const remoteBoard of remote.boards) {
    if (!consumedRemote.has(remoteBoard.id)) mergedBoards.push(cloneBoard(remoteBoard))
  }

  return {
    version: Math.max(local.version, remote.version),
    syncVersion: Math.max(configVersionOf(local), configVersionOf(remote)) + 1,
    savedAt: Date.now(),
    boards: mergedBoards,
    activeBoardId: mergedBoards.some((b) => b.id === local.activeBoardId) ? local.activeBoardId : mergedBoards[0]?.id ?? '',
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
    if (secondaryById.has(card.id)) consumed.add(card.id)
  }
  for (const card of secondary.cards) if (!consumed.has(card.id)) cards.push(cloneCard(card))
  return { ...cloneBoard(primary), cards }
}

function cloneBoard(board: NavBoard): NavBoard {
  return { ...board, cards: board.cards.map(cloneCard) }
}

function cloneCard(card: NavCard): NavCard {
  return JSON.parse(JSON.stringify(card)) as NavCard
}
