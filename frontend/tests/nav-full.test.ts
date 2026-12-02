import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { chineseDay, lunarText } from '../src/navigation/lunar.ts'
import { HOT_PLATFORMS } from '../src/navigation/hotsearch.ts'
import { DEFAULT_SETTINGS } from '../src/navigation/defaults.ts'
import { normalizeState } from '../src/navigation/storage.ts'
import { WIDGET_DESCRIPTORS, WIDGET_GROUPS } from '../src/navigation/types.ts'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
function read(rel: string): string {
  return readFileSync(`${ROOT}/src/${rel}`, 'utf-8')
}

test('农历日期转换与浏览器原生格式化', () => {
  assert.equal(chineseDay(1), '初一')
  assert.equal(chineseDay(10), '初十')
  assert.equal(chineseDay(11), '十一')
  assert.equal(chineseDay(20), '二十')
  assert.equal(chineseDay(23), '廿三')
  assert.equal(chineseDay(30), '三十')
  assert.match(lunarText(new Date('2026-11-30')), /^农历/)
})

test('组件市场只列出添加后可直接使用的组件，且分组完整', () => {
  const kinds = WIDGET_DESCRIPTORS.map((w) => w.kind)
  for (const kind of ['clock', 'bigclock', 'numcn', 'weather', 'hotsearch', 'note', 'todo', 'ai', 'offwork', 'quote']) {
    assert.ok(kinds.includes(kind as never), `缺少组件 ${kind}`)
  }
  // 空壳组件：纪念日需进编辑态设日期、文件夹需拖图标/编辑填网址才有内容，均不进市场
  for (const kind of ['anniversary', 'folder']) {
    assert.ok(!kinds.includes(kind as never), `${kind} 不应出现在可添加组件清单`)
  }
  const groups = new Set(WIDGET_GROUPS.map((g) => g.id))
  assert.ok(WIDGET_DESCRIPTORS.every((w) => groups.has(w.group)))
  assert.equal(HOT_PLATFORMS.length, 4)
})

test('旧版单条便签迁移为多条，主题 system 与模糊度被保留', () => {
  const state = normalizeState({
    boards: [{
      id: 'b', name: '画布',
      cards: [{ id: 'n', kind: 'widget', widget: 'note', title: '备忘', x: 0, y: 0, w: 3, h: 3, data: { text: '旧便签' } }],
    }],
    settings: { mode: 'system', wallpaperBlur: 5 },
  })
  const note = state.boards[0].cards[0].data as { notes: Array<{ text: string }>; text?: string }
  assert.equal(note.notes[0].text, '旧便签')
  assert.equal(note.text, undefined, '旧 text 字段应被移除')
  assert.equal(state.settings.mode, 'system')
  assert.equal(state.settings.wallpaperBlur, 5)
  assert.equal(DEFAULT_SETTINGS.wallpaperBlur, 0)
})

test('右键菜单、直接拖拽入 Dock 与主题跟随系统已接入', () => {
  const context = read('navigation/components/ContextMenu.vue')
  assert.match(context, /复制卡片/)
  assert.match(context, /加入底部 Dock/)
  assert.match(context, /更换壁纸/)
  const canvas = read('navigation/components/NavCanvas.vue')
  // 写入方与读取方必须用同一个 MIME 键，否则拖到 Dock 什么都不发生
  assert.match(canvas, /setData\('application\/x-nav-card', card\.id\)/, '画布拖拽写入 Dock 识别键')
  assert.doesNotMatch(canvas, /e\.altKey/, '普通拖拽即可加入 Dock，无需按 Alt')
  const dock = read('navigation/components/NavDock.vue')
  assert.match(dock, /getData\('application\/x-nav-card'\)/)
  assert.match(dock, /@drop\.stop\.prevent="onTrashDrop/, '垃圾桶阻止冒泡，不与 Dock 添加冲突')
  assert.match(dock, /remove-dock/)
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /nav\.persist\(\)/, '加入 Dock 后立即落盘，防抖不吞更新')
  assert.match(view, /<ContextMenu/)
  assert.match(view, /nav\.effectiveMode\.value/)
  assert.match(view, /duplicateCard/)
  const settings = read('navigation/components/SettingsDialog.vue')
  assert.match(settings, /跟随系统/)
  assert.match(settings, /wallpaperBlur/)
})
