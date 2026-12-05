/**
 * 把后端系统组件种子里的 `.widget` 源码预编译成 function 运行时产物。
 *
 * 用法：node frontend/scripts/compile-system-widgets.mjs <system_widgets.json>
 * 通常由 backend/scripts/build_system_widgets.py 自动调用。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { compileWidgetSfc } from '../src/widget-sfc/compiler.ts'

const path = process.argv[2]
if (!path) {
  console.error('用法：node compile-system-widgets.mjs <system_widgets.json>')
  process.exit(1)
}

const file = resolve(path)
const payload = JSON.parse(await readFile(file, 'utf8'))
if (!Array.isArray(payload.items)) {
  console.error(`${file}: 缺少 items`)
  process.exit(1)
}

let count = 0
for (const item of payload.items) {
  const source = String(item.source || '').trim()
  if (!source) continue
  const result = compileWidgetSfc(source, {
    filename: `${item.slug || 'system-widget'}.widget`,
    runtimeImport: '',
    format: 'function',
  })
  const issue = result.issues[0]
  if (issue) {
    console.error(`[${item.slug}] [${issue.block}] ${issue.message}`)
    process.exit(1)
  }
  if (!result.code) {
    console.error(`[${item.slug}] 编译产物为空`)
    process.exit(1)
  }
  item.compiled = result.code
  count += 1
}

await writeFile(file, JSON.stringify(payload, null, 2) + '\n', 'utf8')
console.log(`[system-widgets] 已预编译 ${count} 个组件 -> ${file}`)
