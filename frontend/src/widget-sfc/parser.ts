/**
 * .widget 区块解析：复用 Vue SFC 的 `@vue/compiler-sfc` 顶层区块解析器，
 * 不自写正则切块。第一版要求 template/script 必填，config 可选，manifest/style 最多一个。
 */
import { parse } from '@vue/compiler-sfc'
import type { WidgetSfcDescriptor, WidgetSfcIssue } from './types.ts'

export function parseWidgetSfc(source: string, filename: string): {
  descriptor: WidgetSfcDescriptor | null
  issues: WidgetSfcIssue[]
} {
  const issues: WidgetSfcIssue[] = []
  if (!source.trim()) {
    return { descriptor: null, issues: [{ message: '空 .widget 文件', block: 'file' }] }
  }

  let parsed: ReturnType<typeof parse>
  try {
    parsed = parse(source, { filename })
  } catch (error) {
    return {
      descriptor: null,
      issues: [{
        message: error instanceof Error ? error.message : '无法解析 .widget 文件',
        block: 'file',
      }],
    }
  }

  for (const error of parsed.errors) {
    const loc = 'loc' in error ? error.loc : undefined
    issues.push({
      message: error.message,
      block: error.message.toLowerCase().includes('template') ? 'template' : error.message.toLowerCase().includes('script') ? 'script' : 'file',
      line: loc?.start.line,
      column: loc?.start.column,
    })
  }

  const { descriptor } = parsed
  if (!descriptor.template) issues.push({ message: '缺少 <template> 区块', block: 'template' })
  if (!descriptor.script) issues.push({ message: '缺少 <script> 区块', block: 'script' })
  if (descriptor.script?.lang && descriptor.script.lang !== 'js') {
    issues.push({
      message: `<script lang="${descriptor.script.lang}"> 暂不支持；第一版只接受 JavaScript`,
      block: 'script',
      line: descriptor.script.loc.start.line,
      column: descriptor.script.loc.start.column,
    })
  }
  if (descriptor.styles.length > 1) {
    issues.push({ message: '只允许一个 <style> 区块', block: 'style' })
  }
  if (descriptor.styles[0]?.lang) {
    issues.push({
      message: `<style lang="${descriptor.styles[0].lang}"> 暂不支持；第一版只接受 CSS`,
      block: 'style',
      line: descriptor.styles[0].loc.start.line,
      column: descriptor.styles[0].loc.start.column,
    })
  }

  const custom = new Map<string, typeof descriptor.customBlocks>()
  for (const block of descriptor.customBlocks) {
    const list = custom.get(block.type) ?? []
    list.push(block)
    custom.set(block.type, list)
  }
  for (const [type, blocks] of custom) {
    if (type !== 'config' && type !== 'manifest') {
      issues.push({ message: `不支持的顶层区块 <${type}>`, block: 'file' })
    } else if (blocks.length > 1) {
      issues.push({ message: `只允许一个 <${type}> 区块`, block: type, line: blocks[1]?.loc.start.line })
    }
  }

  if (issues.length) return { descriptor: null, issues }

  return {
    descriptor: {
      filename,
      template: descriptor.template!.content,
      script: descriptor.script!.content,
      style: descriptor.styles.map((style) => style.content).join('\n'),
      config: custom.get('config')?.[0]?.content.trim() ?? '',
      manifest: custom.get('manifest')?.[0]?.content.trim() ?? '',
    },
    issues,
  }
}
