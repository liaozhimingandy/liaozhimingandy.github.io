import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  compareFreshness, configVersionOf, mergeNavStates, summarizeConfig,
} from '../src/navigation/syncMerge.ts'
import type { NavState } from '../src/navigation/types.ts'

function state(partial: {
  syncVersion?: number
  savedAt?: number
  boards: Array<{ id: string; name?: string; cards: Array<{ id: string; kind?: string }> }>
  settings?: Record<string, unknown>
}): NavState {
  return {
    version: 3,
    syncVersion: partial.syncVersion ?? 0,
    savedAt: partial.savedAt,
    boards: partial.boards.map((b) => ({
      id: b.id,
      name: b.name ?? b.id,
      cards: b.cards.map((c) => ({ id: c.id, kind: c.kind ?? 'link', title: c.id })),
    })),
    activeBoardId: partial.boards[0]?.id ?? '',
    settings: partial.settings ?? {},
  } as unknown as NavState
}

test('版本比较：syncVersion 优先，双方都为 0 时用 savedAt 兜底', () => {
  assert.equal(compareFreshness(state({ syncVersion: 5, boards: [] }), state({ syncVersion: 4, boards: [] })), 'local')
  assert.equal(compareFreshness(state({ syncVersion: 3, boards: [] }), state({ syncVersion: 9, boards: [] })), 'remote')
  assert.equal(
    compareFreshness(state({ syncVersion: 0, savedAt: 100, boards: [] }), state({ syncVersion: 0, savedAt: 200, boards: [] })),
    'remote',
    '旧数据没有版本号时用最后修改时间',
  )
  assert.equal(
    compareFreshness(state({ syncVersion: 7, savedAt: 100, boards: [] }), state({ syncVersion: 7, savedAt: 900, boards: [] })),
    'same',
    '版本号相同不能靠 savedAt 判谁更新',
  )
  assert.equal(configVersionOf({ syncVersion: undefined }), 0)
  assert.equal(configVersionOf({ syncVersion: -1 }), 0)
})

test('合并：分类与卡片按 id 取并集，重复卡片由较新一侧胜出', () => {
  const local = state({
    syncVersion: 2,
    savedAt: 100,
    boards: [
      { id: 'home', name: '首页', cards: [{ id: 'a' }, { id: 'both' }] },
      { id: 'local-only', cards: [{ id: 'l1' }] },
    ],
    settings: { deskGap: 20, localOnly: true },
  })
  const remote = state({
    syncVersion: 5,
    savedAt: 200,
    boards: [
      { id: 'home', name: '首页（云端）', cards: [{ id: 'b' }, { id: 'both' }] },
      { id: 'remote-only', cards: [{ id: 'r1' }] },
    ],
    settings: { deskGap: 40, remoteOnly: true },
  })

  const merged = mergeNavStates(local, remote)
  assert.equal(merged.boards.length, 3)
  assert.deepEqual(merged.boards.map((b) => b.id), ['home', 'local-only', 'remote-only'])
  assert.deepEqual(merged.boards[0]!.cards.map((c) => c.id).sort(), ['a', 'b', 'both'])
  assert.equal(merged.settings.deskGap, 40, '设置整体取较新一侧（云端 v5）')
  assert.equal(merged.syncVersion, 6, '合并结果必须比双方都新，避免再次被判旧')
  assert.ok(merged.savedAt && merged.savedAt > 200)
  assert.equal(merged.activeBoardId, 'home', '保留本机当前分类')
})

test('合并：双方版本相同也保留双方新增内容', () => {
  const local = state({ syncVersion: 4, boards: [{ id: 'a', cards: [{ id: 'x' }] }] })
  const remote = state({ syncVersion: 4, boards: [{ id: 'a', cards: [{ id: 'y' }] }] })
  const merged = mergeNavStates(local, remote)
  assert.deepEqual(merged.boards[0]!.cards.map((c) => c.id), ['x', 'y'])
  assert.equal(merged.syncVersion, 5)
})

test('summarizeConfig 统计分类与卡片数量', () => {
  assert.deepEqual(summarizeConfig(state({ boards: [{ id: 'a', cards: [{ id: '1' }, { id: '2' }] }] })), {
    boards: 1,
    cards: 2,
  })
})
