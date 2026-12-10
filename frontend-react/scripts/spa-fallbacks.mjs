// 为 BrowserRouter 的固定深路径生成目录入口，避免 GitHub Pages / Cloudflare /
// 边缘节点只按“未知路径”返回 404.html。每个固定路由输出 <route>/index.html，
// 内容与根 index.html 相同；浏览器直接打开 /safekeep/ 时由站点直接返回 200，
// 再由 React Router 按 URL 渲染。动态路由（/apps/:code、/resumes/:userId）仍由
// 404.html 兜底。
import { copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const dist = join(root, '..', 'dist')
const index = join(dist, 'index.html')

if (!existsSync(index)) {
  throw new Error(`找不到构建入口：${index}`)
}

const routes = [
  '/apps-home/',
  '/apps/',
  '/admin/apps/',
  '/tools-home/',
  '/safekeep/',
  '/article/studio/',
  '/article/preview/',
  '/widget-studio/',
  '/products/',
  '/products/superset/',
  '/wedesk/',
  '/zaima/',
  '/privacy/',
  '/terms/',
  '/test/',
  '/login/',
]

// 根目录和固定深路径的入口统一使用同一份 HTML。
for (const route of routes) {
  const target = join(dist, route.replace(/^\//, ''), 'index.html')
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(index, target)
}

// 未列出的路径（含动态详情页）由 404.html 承载同一份 SPA；浏览器仍能正常渲染。
copyFileSync(index, join(dist, '404.html'))

console.log(`SPA fallback: ${routes.length} 个固定路由 + 404.html`)
