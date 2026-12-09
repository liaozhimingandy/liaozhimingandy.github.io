/**
 * M3 令牌层回归：语义角色、TDesign 映射、暗色浮层、导入顺序。
 * 这些是导航页与 body 级弹窗的共同底座，缺失会静默退回旧蓝色。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8')

test('M3 语义令牌：光/暗两套角色 + TDesign 品牌映射', () => {
  const css = read('src/styles/m3.css')
  for (const role of ['primary', 'on-primary', 'primary-container', 'secondary', 'surface', 'surface-container-lowest', 'surface-container-high', 'outline-variant', 'error-container']) {
    assert.match(css, new RegExp(`--md-sys-color-${role}:`), `缺少角色 ${role}`)
  }
  assert.match(css, /\.nav-page--dark,\n\.m3-dark \{/, '暗色角色要同时覆盖导航页与 Teleport 浮层')
  assert.match(css, /--td-brand-color: var\(--md-sys-color-primary\);/, 'TDesign 主色必须跟随 M3 primary')
  assert.match(css, /--td-brand-color-7: #0061a4;/, 'TDesign 10 级品牌色第 7 级 = primary')
  assert.match(css, /prefers-reduced-motion/, '必须尊重 reduced-motion')
  assert.match(css, /:focus-visible/, '必须有全局键盘焦点环')
})

test('导航令牌只消费语义角色，不再写死旧品牌蓝', () => {
  const css = read('src/styles/navigation.css')
  assert.doesNotMatch(css, /#027aff/i, '导航令牌层不应再出现旧品牌蓝')
  assert.match(css, /--nav-primary: var\(--md-sys-color-primary\)/, '导航主色必须来自 M3 primary')
  assert.match(css, /--nav-surface-high: rgb\(var\(--md-sys-color-surface-container-high-rgb\)/, '工具条/弹层必须消费 tonal surface')
})

test('样式导入顺序：theme -> m3 -> global -> navigation', () => {
  const main = read('src/main.ts')
  const order = ['./styles/theme.css', './styles/m3.css', './styles/global.css', './styles/navigation.css']
    .map((p) => main.indexOf(p))
  assert.ok(order.every((i) => i >= 0), '四个样式入口都要被导入')
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'm3 必须在 theme 之后、global/navigation 之前')
  const global = read('src/styles/global.css')
  assert.match(global, /--color-brand: #0061a4;/, 'Tailwind 品牌 token 也必须跟随 M3 primary')
})

test('设置弹窗：Teleport 后仍可按暗色重挂角色，紧凑窗口有标准关闭键', () => {
  const vue = read('src/navigation/components/SettingsDialog.vue')
  assert.match(vue, /'m3-dark': dark/, '设置窗口需要按暗色挂 m3-dark')
  assert.match(vue, /aria-label="关闭设置"/, '紧凑全屏需要可读的关闭入口')
  assert.match(vue, /@media \(max-width: 640px\)/, '紧凑窗口使用全屏 dialog')
  assert.match(vue, /role="switch"/, '开关必须有 switch 语义')
})

test('移动端顶栏补设置入口（无侧栏时仍可打开设置）', () => {
  const topbar = read('src/navigation/components/TopBar.vue')
  const view = read('src/navigation/views/NavHomeView.vue')
  assert.match(topbar, /showSettings/, '顶栏需要移动端设置入口开关')
  assert.match(topbar, /aria-label="打开设置"/, '设置按钮必须有可读标签')
  assert.match(view, /:show-settings="isMobile"/, '移动端才补设置入口，桌面端避免重复')
})
