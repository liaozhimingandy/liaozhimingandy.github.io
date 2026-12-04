/**
 * Vite 插件：构建/开发阶段把 .widget 编译成 JS 模块。
 * 注意：编译发生在构建阶段；浏览器运行时不会解析 .widget 源文件。
 */
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { dirname, relative } from 'node:path'
import type { Plugin } from 'vite'
import { compileWidgetSfc } from './compiler.ts'

const runtimeFile = fileURLToPath(new URL('./runtime/component.ts', import.meta.url))

export function widgetSfcPlugin(): Plugin {
  return {
    name: 'also-widget-sfc',
    enforce: 'pre',
    async load(id) {
      // ?raw 需要拿到源文件原文（Studio 示例编辑器用），不能被编译钩子截走。
      if (id.includes('?raw')) return null
      const filename = id.split('?')[0]
      if (!filename.endsWith('.widget')) return null
      const source = await readFile(filename, 'utf8')
      const relativeRuntime = relative(dirname(filename), runtimeFile).replace(/\\/g, '/')
      const runtimeImport = relativeRuntime.startsWith('.') ? relativeRuntime : `./${relativeRuntime}`
      const result = compileWidgetSfc(source, { filename, runtimeImport })
      if (result.issues.length) {
        const details = result.issues
          .map((issue) => `[${issue.block}] ${issue.message}${issue.line ? ` (${issue.line}:${issue.column ?? 0})` : ''}`)
          .join('\n')
        this.error(`[widget-sfc] ${filename} 编译失败：\n${details}`)
      }
      return result.code
    },
  }
}
