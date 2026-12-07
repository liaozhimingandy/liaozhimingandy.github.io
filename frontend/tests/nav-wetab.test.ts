import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildSearchUrl, SEARCH_ENGINES } from '../src/navigation/search.ts'
import { DEFAULT_SETTINGS } from '../src/navigation/defaults.ts'
import { normalizeState } from '../src/navigation/storage.ts'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
function read(rel: string): string {
  return readFileSync(`${ROOT}/src/${rel}`, 'utf-8')
}

test('多引擎搜索 URL 正确编码且空词不打开页面', () => {
  assert.match(buildSearchUrl('baidu', '周杰伦 新歌')!, /^https:\/\/www\.baidu\.com\/s\?wd=/)
  assert.match(buildSearchUrl('google', 'vue')!, /^https:\/\/www\.google\.com\/search\?q=vue/)
  assert.match(buildSearchUrl('bing', 'ts')!, /^https:\/\/www\.bing\.com\/search\?q=ts/)
  assert.match(buildSearchUrl('sogou', 'a')!, /^https:\/\/www\.sogou\.com\/web\?query=a/)
  for (const engine of ['baidu', 'google', 'bing', 'sogou']) {
    assert.match(buildSearchUrl(engine, 'utm')!, /[?&]utm_source=alsoapp\.com/, `${engine} 搜索跳转带 utm_source`)
  }
  assert.equal(buildSearchUrl('baidu', '   '), null)
  assert.equal(SEARCH_ENGINES.length, 4)
})

test('搜索引擎使用真实品牌 logo，失败回退短字', () => {
  for (const engine of SEARCH_ENGINES) {
    assert.match(engine.home, /^https:\/\//, `${engine.id} 配置官网首页供 favicon 固化`)
  }
  const bar = read('navigation/components/SearchBar.vue')
  assert.match(bar, /SearchEngineLogo/, '搜索框接入品牌图标组件')
  assert.doesNotMatch(bar, /active\.mark/, '主图标不再直接显示文字')
  const logo = read('navigation/components/SearchEngineLogo.vue')
  assert.match(logo, /useFaviconFallback/, '复用 favicon 多源回退')
  assert.match(logo, /engine\.home/, '按官网抓取真实 logo')
  assert.match(logo, /logo\.phase !== 'text'/, '加载阶段也渲染 img，避免永远停在小字')
  assert.match(logo, /engine-logo__mark/, '加载失败回退短字')
})

test('默认设置包含 WeTab 风格搜索引擎与 Dock 配置', () => {
  assert.equal(DEFAULT_SETTINGS.searchEngine, 'baidu')
  assert.equal(DEFAULT_SETTINGS.leftDockEnabled, true)
  assert.equal(DEFAULT_SETTINGS.bottomDockEnabled, true)
  assert.ok(DEFAULT_SETTINGS.dockLinks.length >= 2)
  assert.ok(DEFAULT_SETTINGS.dockLinks.every((l) => l.url.startsWith('https://')))
})

test('旧备份导入时自动补齐 Dock，非法 URL 被过滤', () => {
  const state = normalizeState({
    boards: [{ id: 'b1', name: '旧画布', cards: [] }],
    activeBoardId: 'b1',
    settings: { mode: 'dark' },
  })
  assert.equal(state.settings.mode, 'dark')
  assert.equal(state.settings.searchEngine, 'baidu')
  assert.ok(state.settings.dockLinks.length >= 2)

  const dirty = normalizeState({
    boards: [{ id: 'b1', name: '画布', cards: [] }],
    settings: {
      dockLinks: [
        { title: '安全', url: 'https://example.com' },
        { title: '危险', url: 'javascript:alert(1)' },
      ],
      searchEngine: 'unknown',
    },
  })
  assert.equal(dirty.settings.dockLinks.length, 1)
  assert.equal(dirty.settings.dockLinks[0].title, '安全')
  assert.equal(dirty.settings.searchEngine, 'baidu')
})

test('主页接入居中搜索框与悬浮药丸 Dock，编辑态可拖入拖出', () => {
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /<TopBar/, '右上角工具簇已接入')
  assert.match(view, /<SearchBar/, '搜索框居中在大时钟下方')
  assert.match(view, /<NavDock/)
  assert.match(view, /buildSearchUrl/)
  assert.match(view, /@search="onSearch"/)
  const dock = read('navigation/components/NavDock.vue')
  assert.match(dock, /wt-dock__inner/, 'Dock 为居中药丸样式')
  assert.match(dock, /settings\.bottomDockEnabled/)
  assert.match(dock, /wt-dock--drop/, 'Dock 需作为拖拽放置目标')
  assert.match(dock, /application\/x-nav-dock/, 'Dock 图标可拖回画布')
  assert.match(dock, /left: 50%/, 'Dock 悬浮居中（非通栏）')
  assert.match(dock, /wt-dock__trash/, 'Dock 右端垃圾桶：拖入即移除')
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /nav-card--app/)
})
