import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../src/navigation/defaults.ts'
import { normalizeState } from '../src/navigation/storage.ts'
import { fallbackQuote } from '../src/navigation/quote.ts'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
function read(rel: string): string {
  return readFileSync(`${ROOT}/src/${rel}`, 'utf-8')
}
function exists(rel: string): boolean {
  return existsSync(`${ROOT}/src/${rel}`)
}

test('默认布局为完整模式，导入状态可保留简洁模式', () => {
  assert.equal(DEFAULT_SETTINGS.layout, 'full')
  const state = normalizeState({
    boards: [{ id: 'b', name: '画布', cards: [] }],
    settings: { layout: 'simple' },
  })
  assert.equal(state.settings.layout, 'simple')

  // 非法值回退 full；旧备份（无 layout 字段）也回退 full
  const dirty = normalizeState({
    boards: [{ id: 'b', name: '画布', cards: [] }],
    settings: { layout: 'compact' },
  })
  assert.equal(dirty.settings.layout, 'full')
  const legacy = normalizeState({
    boards: [{ id: 'b', name: '画布', cards: [] }],
    settings: { mode: 'dark' },
  })
  assert.equal(legacy.settings.layout, 'full')
})

test('每日一言兜底数据结构完整', () => {
  const quote = fallbackQuote()
  assert.ok(quote.text.length > 0)
  assert.ok(quote.author.length > 0)
  assert.equal(quote.remote, false)
})

test('简洁模式与完整模式组件已接入主视图', () => {
  assert.ok(exists('navigation/components/SimpleHome.vue'), '缺少 SimpleHome.vue')
  assert.ok(exists('navigation/components/PageClock.vue'), '缺少 PageClock.vue')
  assert.ok(exists('navigation/quote.ts'), '缺少共享一言数据源')

  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /<SimpleHome/)
  assert.match(view, /<PageClock/)
  assert.match(view, /isSimple/)
  assert.match(read('navigation/types.ts'), /layout: 'full' \| 'simple'/, 'NavSettings 应声明双布局')

  const simple = read('navigation/components/SimpleHome.vue')
  assert.match(simple, /PageClock/)
  assert.match(simple, /SearchBar/)
  assert.match(simple, /dailyQuote/)
  // 简洁模式不得渲染卡片画布与 Dock
  assert.doesNotMatch(simple, /NavCanvas|NavDock/)
  assert.match(simple, /@media \(hover: none\)[\s\S]{0,80}opacity: 1/, '触屏设备常显退出工具条')

  const clock = read('navigation/components/PageClock.vue')
  assert.match(clock, /lunarText/)
  assert.match(clock, /showSeconds/)

  const settings = read('navigation/components/SettingsDialog.vue')
  assert.match(settings, /布局模式/)
  assert.match(settings, /'simple'/)
})
