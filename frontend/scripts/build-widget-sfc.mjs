/**
 * 编译 examples/*.widget 与 official/*.widget 为可直接被 Registry 导入的 TypeScript 模块。
 * 运行：node scripts/build-widget-sfc.mjs
 */
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileWidgetSfc } from '../src/widget-sfc/compiler.ts'

const root = dirname(fileURLToPath(import.meta.url))
const groups = [
  {
    dir: join(root, '..', 'src', 'widget-sfc', 'examples'),
    files: ['clock.widget', 'todo.widget'],
    runtimeImport: '../runtime/component.ts',
  },
  {
    dir: join(root, '..', 'src', 'widget-sfc', 'official'),
    files: [
      'clock.widget', 'weather.widget', 'hotsearch.widget', 'note.widget',
      'anniversary.widget', 'folder.widget', 'todo.widget', 'ai.widget',
      'quote.widget', 'offwork.widget', 'bigclock.widget', 'numcn.widget',
    ],
    runtimeImport: '../runtime/component.ts',
  },
]

for (const group of groups) {
  for (const file of group.files) {
    const source = await readFile(join(group.dir, file), 'utf8')
    const result = compileWidgetSfc(source, {
      filename: join(group.dir, file),
      runtimeImport: group.runtimeImport,
    })
    if (result.issues.length) {
      console.error(`[widget-sfc] ${file} 编译失败：`)
      for (const issue of result.issues) {
        console.error(`  [${issue.block}] ${issue.message}${issue.line ? ` (${issue.line}:${issue.column ?? 0})` : ''}`)
      }
      process.exitCode = 1
      continue
    }
    const output = file.replace(/\.widget$/i, '-sfc.ts')
    await writeFile(join(group.dir, output), result.code, 'utf8')
    console.log(`[widget-sfc] ${file} → ${output} (${result.manifest?.tag})`)
  }
}

