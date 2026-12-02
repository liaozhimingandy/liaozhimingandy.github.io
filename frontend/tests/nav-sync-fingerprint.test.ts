import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stableStringify, stateFingerprint, stripDeviceState } from '../src/navigation/syncFingerprint.ts'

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

test('stateFingerprint：分类选择（activeBoardId）不参与指纹 —— 切分类不触发推送', () => {
  const base = {
    version: 3,
    boards: [
      { id: 'b1', name: '首页', cards: [{ id: 'c1' }] },
      { id: 'b2', name: '其它', cards: [] },
    ],
    settings: {},
  }
  const fpHome = stateFingerprint({ ...base, activeBoardId: 'b1' })
  const fpOther = stateFingerprint({ ...base, activeBoardId: 'b2' })
  assert.equal(fpHome, fpOther, '仅切换分类指纹不变（分类选择是设备本地视图状态）')
})

test('stripDeviceState：activeBoardId 归一为第一个分类，云端不存设备浏览位置', () => {
  const state = {
    version: 3,
    boards: [
      { id: 'b1', name: '首页', cards: [] },
      { id: 'b2', name: '其它', cards: [{ id: 'c2' }] },
    ],
    activeBoardId: 'b2',
    settings: {},
    savedAt: 42,
  }
  const payload = stripDeviceState(state)
  assert.equal(payload.activeBoardId, 'b1', '推送 payload 的分类归一到第一个')
  assert.equal(state.activeBoardId, 'b2', '原状态不被修改（本设备仍停在原分类）')
  assert.equal(payload.savedAt, 42, '其余字段原样保留')
  assert.equal(stripDeviceState({ boards: [], activeBoardId: 'x' }).activeBoardId, '', '无画布时归一为空串')
})
