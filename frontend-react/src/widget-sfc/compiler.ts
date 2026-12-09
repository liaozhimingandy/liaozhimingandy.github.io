/**
 * .widget → Lit 3 Web Component 的构建期编译器。
 * 输出普通 JS 模块；运行时只执行生成代码，不再解析整份 .widget。
 *
 * 注意：本模块同时被 Node 构建脚本与浏览器端 Widget Studio 引用，
 * 因此不能依赖 node:path 等 Node 内置模块。
 */
import type { WidgetManifest } from '../widgets/widget-contract.ts'
import type { WidgetSfcCompileOptions, WidgetSfcIssue } from './types.ts'
import { parseWidgetSfc } from './parser.ts'
import { parseScriptBlock } from './script.ts'
import { parseJsonBlock, configDefaults, type WidgetSfcConfig } from './config.ts'
import { compileTemplate } from './template.ts'
import { buildWidgetManifest } from './manifest.ts'

export interface WidgetSfcCompilerResult {
  code: string
  manifest: WidgetManifest | null
  issues: WidgetSfcIssue[]
  templateSource: string
  configDefaults: Record<string, unknown>
  scriptSource: string
}

export function compileWidgetSfc(
  source: string,
  options: WidgetSfcCompileOptions,
): WidgetSfcCompilerResult {
  const empty = {
    code: '',
    manifest: null,
    templateSource: '',
    configDefaults: {},
    scriptSource: '',
  }
  const parsed = parseWidgetSfc(source, options.filename)
  if (!parsed.descriptor) return { ...empty, issues: parsed.issues }
  const { descriptor } = parsed

  const issues: WidgetSfcIssue[] = []
  const script = parseScriptBlock(descriptor.script, options.filename)
  issues.push(...script.issues)
  const outputFormat = options.format ?? 'module'
  if (outputFormat === 'function' && script.imports.length) {
    issues.push({
      message: 'function 模式不支持 <script> 顶层 import，请把依赖内联为自包含代码',
      block: 'script',
    })
  }

  const configResult = parseJsonBlock(descriptor.config, 'config')
  issues.push(...configResult.issues)
  const config = (configResult.value ?? {}) as WidgetSfcConfig
  const defaults = configDefaults(config)

  const manifestResult = parseJsonBlock(descriptor.manifest, 'manifest')
  issues.push(...manifestResult.issues)
  const manifestBuild = buildWidgetManifest(
    options.filename,
    manifestResult.value ?? {},
    config,
  )
  issues.push(...manifestBuild.issues)
  const manifest = manifestBuild.manifest
  const runtimeTag = options.tag ?? manifest?.tag ?? ''
  if (manifest && runtimeTag) manifest.tag = runtimeTag

  let templateCode = ''
  try {
    templateCode = compileTemplate(descriptor.template, options.filename).code
    // 编译期校验生成模板代码的语法，避免把明显错误留到运行时。
    new Function('__ctx', '__html', 'nothing', '__interp', '__class', '__style', templateCode)
  } catch (error) {
    const issue = (error as { issue?: WidgetSfcIssue }).issue
    issues.push(issue ?? {
      message: `template 编译失败：${error instanceof Error ? error.message : String(error)}`,
      block: 'template',
    })
  }

  if (issues.length || !script.expression) {
    return {
      ...empty,
      manifest,
      issues,
      templateSource: templateCode,
      configDefaults: defaults,
      scriptSource: script.expression ?? '',
    }
  }

  const styleLiteral = JSON.stringify(descriptor.style)
  const templateLiteral = JSON.stringify(templateCode)
  const configLiteral = JSON.stringify(defaults)
  const configSchemaLiteral = JSON.stringify(config)
  const manifestLiteral = JSON.stringify(manifest)
  const name = (options.filename.split(/[\\/]/).pop() ?? 'widget').replace(/\.widget$/i, '')

  const code = [
    `/* Generated from ${name}.widget by widget-sfc compiler. */`,
    '// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.',
    ...(outputFormat === 'module'
      ? [`import { createWidgetComponent } from ${JSON.stringify(options.runtimeImport)}`]
      : []),
    script.header,
    '',
    `const __script = (${script.expression})`,
    `const __template = ${templateLiteral}`,
    `const __style = ${styleLiteral}`,
    `const __configDefaults = ${configLiteral}`,
    `const __configSchema = ${configSchemaLiteral}`,
    `const __manifest = ${manifestLiteral}`,
    '',
    ...(outputFormat === 'function' ? ['__manifest.tag = tag'] : []),
    'const __Widget = createWidgetComponent(__script, {',
    outputFormat === 'function' ? '  tag,' : `  tag: ${JSON.stringify(runtimeTag)},`,
    '  manifest: __manifest,',
    '  template: __template,',
    '  style: __style,',
    '  configDefaults: __configDefaults,',
    '  configSchema: __configSchema,',
    `  sourceFile: ${JSON.stringify(name + '.widget')},`,
    '})',
    '',
    outputFormat === 'function'
      ? 'return { widget: __Widget, manifest: __manifest }'
      : 'export default __Widget',
  ].join('\n')

  return {
    code,
    manifest,
    issues,
    templateSource: templateCode,
    configDefaults: defaults,
    scriptSource: script.expression,
  }
}
