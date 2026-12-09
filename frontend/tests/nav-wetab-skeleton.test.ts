import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../src/navigation/defaults.ts'
import { normalizeState } from '../src/navigation/storage.ts'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
function read(rel: string): string {
  return readFileSync(`${ROOT}/src/${rel}`, 'utf-8')
}
function exists(rel: string): boolean {
  return existsSync(`${ROOT}/src/${rel}`)
}

test('WeTab 五区骨架组件齐备且旧编辑面板已退役', () => {
  // 区域1 顶栏 / 区域2 侧边栏 / 区域3 画布 / 区域4 Dock / 区域5 市场
  for (const f of [
    'navigation/components/TopBar.vue',
    'navigation/components/SideBar.vue',
    'navigation/components/NavCanvas.vue',
    'navigation/components/NavDock.vue',
    'navigation/components/MarketPanel.vue',
  ]) {
    assert.ok(exists(`src/${f}`.replace(/^src\//, '')), `缺少骨架组件 ${f}`)
  }
  assert.ok(!existsSync(`${ROOT}/src/navigation/components/EditPanel.vue`), '旧编辑面板应已删除')
})

test('右上角工具簇：编辑/壁纸图标悬浮，移动端补设置入口，不再有通栏搜索', () => {
  const topbar = read('navigation/components/TopBar.vue')
  assert.match(topbar, /wt-topbar__actions/)
  assert.match(topbar, /position: fixed; top: 12px; right: 14px/, '右上角悬浮，非通栏')
  assert.match(topbar, /open-settings/, '壁纸快捷入口')
  assert.match(topbar, /toggle-edit/, '编辑/完成切换')
  assert.match(topbar, /v-if="showSettings"/, '设置按钮仅在移动端补位')
  assert.match(topbar, /aria-label="打开设置"/, '移动端设置入口可读')
  assert.doesNotMatch(topbar, /SearchBar/, '搜索已移到时钟下方居中')
})

test('左侧贴边图标栏：分类菜单 flyout、新建分类、设置与账号头像', () => {
  const sidebar = read('navigation/components/SideBar.vue')
  // 贴边窄栏：无圆角浮动，72px 固定宽（第三十七轮随 16px 字体加宽；图标下方带名称）
  assert.match(sidebar, /position: fixed; left: 0; top: 0; bottom: 0/)
  assert.match(sidebar, /width: 72px/)
  assert.match(sidebar, /rail-item/, '分类图标菜单')
  assert.match(sidebar, /rail-item__label/, '分类图标下方显示名称')
  assert.match(sidebar, /rail-board-panel/, '「+」弹出分类创建/编辑面板')
  assert.match(sidebar, /分类图标/, '面板含分类图标网格')
  assert.match(sidebar, /分类名称/, '面板含分类名称输入')
  assert.match(sidebar, /panel-save/, '面板保存按钮')
  assert.match(sidebar, /BOARD_ICONS/, '分类图标目录')
  assert.match(sidebar, /wt-flyout/, '分类菜单 flyout（分类内网址 + 管理操作）')
  assert.match(sidebar, /emit\('open-market'\)/)
  assert.match(sidebar, /emit\('open-settings'\)/, '底部设置入口')
  assert.match(sidebar, /emit\('export'\)/)
  assert.match(sidebar, /importInput/, '导入入口')
  // 账号入口 = 顶部品牌位头像（登录者名字首字），底部不再单独放账号按钮
  assert.match(sidebar, /accountName/, '品牌位接收登录者名字')
  assert.match(sidebar, /emit\('account'\)/, '头像点击查看账号/登录')
  assert.doesNotMatch(sidebar, /UserIcon/, '底部账号图标按钮已移除')
  assert.match(sidebar, /新建分类/, '「+」新建分类')
})

test('组件市场必须从右侧滑出且带遮罩，不做居中弹窗', () => {
  const market = read('navigation/components/MarketPanel.vue')
  assert.match(market, /market-mask/, '背景遮罩点击关闭')
  assert.match(market, /align-items: center; justify-content: center/, '页面居中弹窗')
  assert.match(market, /MacTrafficLights/, '右上角 mac 红绿灯（最小化/最大化/关闭）')
  assert.match(market, /market-in/, '弹出动画')
  assert.doesNotMatch(market, /t-dialog/, '不使用 t-dialog')
})

test('Dock 为底部居中悬浮药丸且可拖回画布；画布空态引导打开市场', () => {
  const dock = read('navigation/components/NavDock.vue')
  assert.match(dock, /left: 50%/, '居中药丸 Dock')
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /dock-drop/)
  assert.match(canvas, /打开组件市场/)
})

test('设置弹窗为左侧菜单布局：常规/主题/壁纸/时间日期/关于（数据变动记录已移除）', () => {
  const settings = read('navigation/components/SettingsDialog.vue')
  for (const tab of ['常规设置', '主题标签', '壁纸设置', '时间日期', '关于我们']) {
    assert.match(settings, new RegExp(tab))
  }
  assert.doesNotMatch(settings, /数据变动记录/, '数据变动记录菜单已移除')
  assert.match(settings, /initialTab/, '支持指定初始 Tab（壁纸快捷入口）')
  assert.match(settings, /ref<SettingsTab>\(props\.initialTab \?\? 'general'\)/, '懒加载首次挂载即落到指定 Tab')
  assert.match(settings, /sidebarExpanded/, '侧边栏状态可设置')
  assert.match(settings, /set-menu/, '左侧菜单布局')
  assert.match(settings, /clockShow/, '时间日期设置项')
  assert.match(settings, /wallpaper-preview/, '壁纸大预览图')
  assert.match(settings, /在线壁纸/, '在线壁纸按钮')
  assert.match(settings, /恢复默认/, '恢复默认按钮')
})

test('侧边栏展开状态被持久化且可从备份恢复', () => {
  assert.equal(DEFAULT_SETTINGS.sidebarExpanded, true)
  const state = normalizeState({
    boards: [{ id: 'b', name: '画布', cards: [] }],
    settings: { sidebarExpanded: false },
  })
  assert.equal(state.settings.sidebarExpanded, false)
  const legacy = normalizeState({
    boards: [{ id: 'b', name: '画布', cards: [] }],
    settings: {},
  })
  assert.equal(legacy.settings.sidebarExpanded, true)
})
