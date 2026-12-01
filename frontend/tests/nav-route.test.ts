import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const SRC = join(ROOT, 'src')
const NAV_DIR = join(SRC, 'navigation')

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walk(p))
    else out.push(p)
  }
  return out
}

function read(rel: string): string {
  return readFileSync(join(SRC, rel), 'utf-8')
}

test('导航首页路由已接入且指向独立视图', () => {
  const router = read('router/index.ts')
  // 站点首页（/）本体就是导航页；/nav/ 旧路径重定向归一
  assert.match(router, /path:\s*'\/'/)
  assert.match(router, /name:\s*'nav-home'/)
  assert.match(router, /component: \(\) => import\('@\/navigation\/views\/NavHomeView\.vue'\)/)
  assert.match(router, /path: '\/nav\/'[\s\S]{0,120}redirect: '\/'/, '/nav/ 重定向到 /')
})

test('导航样式已全局引入但作用域限定', () => {
  assert.match(read('main.ts'), /styles\/navigation\.css/)
  const css = read('styles/navigation.css')
  assert.match(css, /\.nav-page/)
  assert.match(css, /\.nav-page--dark/)
})

test('硬性约束：导航模块不含浏览器扩展 API', () => {
  const files = walk(NAV_DIR)
  assert.ok(files.length >= 15, '导航模块应包含完整的组件与逻辑文件')
  for (const file of files) {
    const text = readFileSync(file, 'utf-8')
    // 禁止任何插件专属全局对象与 API
    assert.doesNotMatch(text, /\bchrome\.(tabs|runtime|storage|extension|action|scripting)\b/, file)
    assert.doesNotMatch(text, /\bbrowser\.(tabs|runtime|storage|extension|action|scripting)\b/, file)
    assert.doesNotMatch(text, /manifest_version|chrome-extension:\/\//, file)
  }
})

test('浏览模式是默认态，编辑控件只在编辑态挂载', () => {
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /const nav = useNavigation\(\)/)
  assert.match(view, /nav\.toggleEdit\(\)/, '必须有编辑切换入口（顶栏 编辑/完成）')
  // 编辑能力：全部卡片（链接/文件夹/小组件）浏览态也可拖拽换位（TabPlus 同款）
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /:draggable="true"/, '卡片任意模式可拖拽排序')
  // WeTab 骨架：右上角工具簇承载编辑切换，组件市场独立于编辑态可打开
  assert.match(view, /<TopBar/, '右上角工具簇应承载编辑/完成按钮')
  assert.match(view, /<MarketPanel/, '组件市场应从右侧滑出')
  assert.match(read('navigation/components/TopBar.vue'), /toggle-edit/, '编辑切换经 TopBar 触发')
})

test('支持多画布、导入导出与本地存储', () => {
  const nav = read('navigation/useNavigation.ts')
  assert.match(nav, /addBoard|removeBoard/)
  assert.match(nav, /downloadBackup/)
  assert.match(nav, /restoreBackup/)
  const storage = read('navigation/storage.ts')
  assert.match(storage, /ap-nav-home:v1/)
})
