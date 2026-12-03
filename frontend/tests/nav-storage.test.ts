import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  STORAGE_KEY, exportJson, importJson, loadState,
  normalizeState, saveState, scopedKey, type StorageAdapter,
} from '../src/navigation/storage.ts'
import { createDefaultState } from '../src/navigation/defaults.ts'

function memory(): StorageAdapter {
  const map = new Map<string, string>()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v) },
  }
}

test('首次加载返回默认状态且带 WeTab 分类画布', () => {
  const state = loadState(memory())
  assert.equal(state.boards.length, 5)
  assert.equal(state.boards[0].name, '首页')
  assert.equal(state.boards[1].name, 'AI')
  assert.ok(state.boards.every((b) => b.cards.length > 0))
})

test('save 后 load 能完整恢复，且写入 timestamp', () => {
  const adapter = memory()
  const state = createDefaultState()
  const saved = saveState(state, adapter)
  assert.ok(saved.savedAt && saved.savedAt > 0)
  const loaded = loadState(adapter)
  assert.equal(loaded.boards.length, state.boards.length)
  assert.equal(loaded.activeBoardId, state.activeBoardId)
  assert.equal(adapter.getItem(STORAGE_KEY) !== null, true)
})

test('同步版本号：默认从 0 开始，归一化/落盘均可保留', () => {
  assert.equal(createDefaultState().syncVersion, 0)
  const out = normalizeState({
    version: 3,
    syncVersion: 12,
    savedAt: 1700000000123,
    boards: [{ id: 'b1', name: '首页', cards: [] }],
    settings: {},
    activeBoardId: 'b1',
  })
  assert.equal(out.syncVersion, 12)
  assert.equal(out.savedAt, 1700000000123)

  // 应用云端状态时显式传时间戳：不能被普通落盘刷新
  const adapter = memory()
  const saved = saveState(out, adapter, STORAGE_KEY, 1700000000999)
  assert.equal(saved.syncVersion, 12)
  assert.equal(saved.savedAt, 1700000000999, '调用方给定的最后修改时间必须保留')
})

test('导出 JSON 再导入可等价恢复', () => {
  const state = createDefaultState()
  const restored = importJson(exportJson(state))
  assert.equal(restored.boards.length, state.boards.length)
  assert.deepEqual(restored.settings, state.settings)
  assert.equal(restored.boards[0].cards.length, state.boards[0].cards.length)
})

test('导入非法 JSON 抛出可读错误', () => {
  assert.throws(() => importJson('{ not json'), /JSON 解析失败/)
  assert.throws(() => importJson('{"foo":1}'), /文件结构不正确/)
})

test('normalizeState 收敛脏字段：坏卡片丢弃、坐标裁剪、设置 clamp', () => {
  const dirty = {
    version: 1,
    boards: [{
      id: 'b1',
      name: '测试',
      cards: [
        { id: 'ok', kind: 'link', title: '好卡', x: 99, y: -2, w: 99, h: 0, data: { url: 'https://a.com' } },
        { id: 'bad', kind: 'unknown', title: '坏卡', x: 0, y: 0, w: 2, h: 2 },
        { id: 'bad2', kind: 'widget', widget: 'not-exists', title: '坏组件', x: 0, y: 0, w: 2, h: 2 },
      ],
    }],
    activeBoardId: 'missing',
    settings: { mode: 'weird', overlay: 9, cardOpacity: -1, cardRadius: 999 },
  }
  const out = normalizeState(dirty)
  assert.equal(out.boards[0].cards.length, 1, '两张非法卡片应被丢弃')
  const c = out.boards[0].cards[0]
  // v1 脏卡片走迁移：w99/h0 推断为 medium(2x1)；v3 语义只保留 span，不输出坐标
  assert.equal(c.w, 2)
  assert.equal(c.h, 1)
  assert.equal((c as unknown as { x?: number }).x, undefined, 'v3 卡片不应携带 x 坐标')
  assert.equal((c as unknown as { y?: number }).y, undefined, 'v3 卡片不应携带 y 坐标')
  assert.equal(out.version, 3)
  assert.equal(out.activeBoardId, 'b1')
  assert.equal(out.settings.mode, 'light')
  assert.equal(out.settings.overlay, 1)
  assert.equal(out.settings.cardOpacity, 0.35)
  assert.equal(out.settings.cardRadius, 32)
})

test('normalizeState 保留空画布（用户删光卡片）', () => {
  const out = normalizeState({
    version: 1,
    boards: [{ id: 'empty', name: '空', cards: [] }],
    activeBoardId: 'empty',
    settings: { mode: 'dark' },
  })
  assert.equal(out.boards.length, 1)
  assert.equal(out.boards[0].cards.length, 0)
  assert.equal(out.settings.mode, 'dark')
})

test('normalizeState 对完全非法输入返回默认状态', () => {
  const out = normalizeState('not an object')
  assert.equal(out.boards.length, 5)
})

test('save 遇到配额错误抛出可操作提示', () => {
  const quota: StorageAdapter = {
    getItem: () => null,
    setItem: () => { throw new Error('QuotaExceededError') },
  }
  assert.throws(() => saveState(createDefaultState(), quota), /存储空间不足/)
})

test('千人千面：scopedKey 按用户隔离，匿名回落全局 key；同适配器互不覆盖', () => {
  const adapter = memory()
  const sub = 'user-abc-123'
  const key = scopedKey(sub)
  assert.notEqual(key, STORAGE_KEY)
  assert.equal(scopedKey(null), STORAGE_KEY)
  assert.equal(scopedKey(''), STORAGE_KEY)
  assert.ok(key.startsWith(`${STORAGE_KEY}:u:`), '用户作用域前缀')
  // 匿名与用户作用域各自保存互不影响
  const anon = createDefaultState()
  anon.settings.deskColumns = 4
  saveState(anon, adapter, STORAGE_KEY)
  const mine = createDefaultState()
  mine.settings.deskColumns = 6
  saveState(mine, adapter, key)
  assert.equal(loadState(adapter, STORAGE_KEY).settings.deskColumns, 4)
  assert.equal(loadState(adapter, key).settings.deskColumns, 6)
})
