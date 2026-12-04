/**
 * script 区块提取 `export default { ... }` 对象表达式，并允许前置 import。
 * 编译阶段做语法校验（new Function 编译），不执行用户代码。
 */
import type { WidgetSfcIssue } from './types.ts'

const IMPORT_LINE = /^import\s+(?:[\s\S]*?\sfrom\s+)?['"][^'"]+['"]\s*;?[ \t]*$/gm

export function parseScriptBlock(source: string, filename: string): {
  expression: string | null
  imports: string[]
  header: string
  issues: WidgetSfcIssue[]
} {
  const match = source.match(/export\s+default\s+([\s\S]*)/)
  if (!match || match.index === undefined) {
    return {
      expression: null,
      imports: [],
      header: '',
      issues: [{ message: `${filename}: <script> 必须包含 \`export default {}\``, block: 'script' }],
    }
  }
  const prelude = source.slice(0, match.index).trim()
  const importMatches = prelude.match(IMPORT_LINE) ?? []
  const imports = importMatches.map((line) => line.trim())
  const declarations = prelude.replace(IMPORT_LINE, '').trim()
  try {
    // 顶层只允许 import 和声明；这里只编译不执行，尽早发现语法错误。
    new Function(declarations)
  } catch (error) {
    return {
      expression: null,
      imports,
      header: prelude,
      issues: [{
        message: `<script> 顶层声明语法错误：${error instanceof Error ? error.message : String(error)}`,
        block: 'script',
      }],
    }
  }
  const expression = match[1].trim().replace(/;\s*$/, '')
  if (!expression.startsWith('{')) {
    return {
      expression: null,
      imports,
      header: prelude,
      issues: [{ message: '<script> 的 export default 必须是对象字面量', block: 'script' }],
    }
  }
  try {
    // 仅编译不执行；import 标识符不需要可解析。
    new Function(`return (${expression})`)
  } catch (error) {
    return {
      expression: null,
      imports,
      header: prelude,
      issues: [{
        message: `script 语法错误：${error instanceof Error ? error.message : String(error)}`,
        block: 'script',
      }],
    }
  }
  return { expression, imports, header: prelude, issues: [] }
}


/** 生成可放进生成代码的 script 对象源码；保留用户表达式，便于调试。 */
export function renderScriptExpression(expression: string): string {
  return expression
}

