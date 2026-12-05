import { test } from 'node:test'
import assert from 'node:assert/strict'
import { migrateSystemWidgetCards } from '../src/navigation/system-widgets.ts'
import type { WidgetPackage } from '../src/services/widgets.ts'
import type { NavBoard } from '../src/navigation/types.ts'

const notePackage = {
  id: '80b6b383-45b1-53c1-aaf2-b1795cc1dc34',
  slug: 'system-note',
  name: '备忘录',
  description: '多条笔记，本地保存',
  icon: '',
  author_name: 'Also 系统',
  visibility: 'public',
  status: 'published',
  latest_version: 2,
  manifest: {
    tag: 'also-note',
    defaultSize: 'medium',
    permissions: [],
  },
} as unknown as WidgetPackage

test('系统组件迁移：已安装卡片随系统包新版本升级，保留业务数据', () => {
  const boards: NavBoard[] = [{
    id: 'b2',
    name: '首页',
    cards: [{
      id: 'note-v1',
      kind: 'widget',
      title: '备忘录',
      w: 2,
      h: 1,
      community: {
        packageId: notePackage.id,
        version: 1,
        slug: 'system-note',
        name: '备忘录',
        tag: 'also-note',
        sha256: 'old-source-hash',
      },
      data: { text: '不能丢' },
    }],
  }]

  const moved = migrateSystemWidgetCards(boards, [notePackage])
  assert.equal(moved, 1)
  assert.equal(boards[0].cards[0].community?.version, 2)
  assert.equal(boards[0].cards[0].community?.sha256, undefined, '旧源码哈希由运行时响应头覆盖')
  assert.deepEqual(boards[0].cards[0].data, { text: '不能丢' })
})

test('系统组件迁移：只有非内置组件转后台引用，卡片不携带源码', () => {
  const boards: NavBoard[] = [{
    id: 'b1',
    name: '首页',
    cards: [
      { id: 'clock', kind: 'widget', title: '时钟', w: 2, h: 1, widget: 'clock' },
      { id: 'note', kind: 'widget', title: '备忘录', w: 2, h: 1, widget: 'note', data: { text: '保留' } },
      { id: 'quote', kind: 'widget', title: '每日一言', w: 2, h: 1, widget: 'quote' },
    ],
  }]

  const moved = migrateSystemWidgetCards(boards, [notePackage])

  assert.equal(moved, 1, '只迁移目录里已有的非内置组件')
  const clock = boards[0].cards[0]
  assert.equal(clock.widget, 'clock', '时钟保持内置')
  const note = boards[0].cards[1]
  assert.equal(note.widget, undefined)
  assert.equal(note.community?.packageId, notePackage.id)
  assert.equal(note.community?.version, 2)
  assert.equal(note.community?.slug, 'system-note')
  assert.equal(note.community?.tag, 'also-note')
  assert.equal('source' in (note.community ?? {}), false)
  assert.deepEqual(note.data, { text: '保留' }, '业务数据必须保留')
  const quote = boards[0].cards[2]
  assert.equal(quote.widget, 'quote', '目录暂缺时保持原样，避免卡片消失')
})
