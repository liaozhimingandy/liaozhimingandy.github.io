/**
 * config/manifest JSON 区块解析与默认值提取。
 */
import type { WidgetSfcIssue } from './types.ts'

export interface WidgetSfcConfigProperty {
  type?: string
  label?: string
  default?: unknown
  [key: string]: unknown
}

export interface WidgetSfcConfig {
  [key: string]: WidgetSfcConfigProperty
}

export function parseJsonBlock(
  source: string,
  block: 'config' | 'manifest',
): { value: Record<string, unknown> | null; issues: WidgetSfcIssue[] } {
  if (!source.trim()) return { value: {}, issues: [] }
  try {
    const parsed = JSON.parse(source)
    if (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object') {
      return { value: null, issues: [{ message: `<${block}> 必须是 JSON 对象`, block }] }
    }
    return { value: parsed as Record<string, unknown>, issues: [] }
  } catch (error) {
    return {
      value: null,
      issues: [{ message: `<${block}> JSON 解析失败：${error instanceof Error ? error.message : String(error)}`, block }],
    }
  }
}

export function configDefaults(config: WidgetSfcConfig): Record<string, unknown> {
  const defaults: Record<string, unknown> = {}
  for (const [key, definition] of Object.entries(config)) {
    if (definition && typeof definition === 'object' && 'default' in definition) {
      defaults[key] = definition.default
    }
  }
  return defaults
}
