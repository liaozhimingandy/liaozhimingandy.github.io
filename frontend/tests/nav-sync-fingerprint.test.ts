import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stableStringify, stateFingerprint } from '../src/navigation/syncFingerprint.ts'

test('stableStringify：键序无关、语义等价对象输出一致', () => {
  assert.equal(
    stableStringify({ b: 1, a: { d: [3, 1, 2], c: '文' } }),
    stableStringify({ a: { c: '文', d: [3, 1, 2] }, b: 1 }),
    '递归排序后键序不影响输出',
  )
  assert.equal(stableStringify([3, 1, 2]), '[3,1,2]', '数组保持顺序')
  assert.equal(stableStringify(undefined), 'null', 'undefined 归一为 null')
  assert.equal(stableStringify({ x: undefined }), '{}', 'undefined 值被跳过')
})

test('stateFingerprint：排除 savedAt，内容相同指纹一致', () => {
  const base = {
    version: 3,
    boards: [{ id: 'b1', name: '首页', cards: [{ id: 'c1', kind: 'link' }] }],
    settings: { deskGap: 30 },
  }
  const fp1 = stateFingerprint({ ...base, savedAt: 1700000000000 })
  const fp2 = stateFingerprint({ ...base, savedAt: 1799999999999 })
  assert.equal(fp1, fp2, '仅 savedAt 变化不改变指纹（内容没变不推云端）')

  const changed = stateFingerprint({ ...base, boards: [{ ...base.boards[0]!, cards: [] }], savedAt: 1 })
  assert.notEqual(fp1, changed, '真实内容变化指纹必然不同')
})

test('stateFingerprint：真实落盘往返后指纹稳定（模拟 saveState 刷 savedAt）', () => {
  const persisted = (state: Record<string, unknown>, ts: number) => ({ ...state, savedAt: ts, version: 3 })
  const content = { boards: [{ id: 'b1' }], settings: { dockLinks: [{ url: 'https://a.com' }] } }
  const before = stateFingerprint(persisted(content, 1000))
  const after = stateFingerprint(persisted(content, 2000))
  assert.equal(before, after, '同内容多次落盘指纹必须一致')
})
