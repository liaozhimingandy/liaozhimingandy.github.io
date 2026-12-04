/**
 * template 区块编译：@vue/compiler-core 只负责解析 HTML/指令 AST，
 * 本模块把 AST 转成 lit-html 模板代码。第一版支持：
 * {{ }}、v-if/v-else-if/v-else、v-for、@click、:class、:style、普通属性和 :attr。
 * 明确拒绝未实现的指令，不静默忽略。
 */
import { parse, type ElementNode, type RootNode, type TemplateChildNode } from '@vue/compiler-dom'
import type { WidgetSfcIssue } from './types.ts'

export interface CompiledTemplate {
  code: string
}

class TemplateError extends Error {
  issue: WidgetSfcIssue
  constructor(message: string, node?: { loc?: { start: { line: number; column: number } } }) {
    super(message)
    this.name = 'TemplateError'
    this.issue = {
      message,
      block: 'template',
      line: node?.loc?.start.line,
      column: node?.loc?.start.column,
    }
  }
}

interface RenderContext {
  /** 当前缩进层级，用于生成可读代码。 */
  indent: number
}

function pad(indent: number): string {
  return '  '.repeat(indent)
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${')
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${')
}

function attrName(name: string): string {
  return name.replace(/^:/, '')
}

function expressionText(expression: { type: number; content?: string; loc?: { source: string } } | null | undefined): string {
  if (!expression) return ''
  if (expression.type === 4 && typeof expression.content === 'string') return expression.content
  return expression.loc?.source ?? ''
}

function directiveName(node: ElementNode, name: string): string | null {
  const directive = node.props.find((prop) => prop.type === 7 && prop.name === name)
  return directive?.type === 7 ? expressionText(directive.exp) || null : null
}

export function compileTemplate(source: string, filename: string): CompiledTemplate {
  let ast: RootNode
  try {
    ast = parse(source)
  } catch (error) {
    throw new TemplateError(
      `template 解析失败（${filename}）：${error instanceof Error ? error.message : String(error)}`,
    )
  }
  const body = renderChildren(ast.children, { indent: 2 })
  return {
    code: `with (__ctx) {\n${pad(2)}return __html\`${body}\n${pad(2)}\`;\n}`,
  }
}

function renderChildren(children: TemplateChildNode[], ctx: RenderContext): string {
  let output = ''
  for (let index = 0; index < children.length; index += 1) {
    const node = children[index]
    if (node.type === 1 && directiveName(node, 'if') !== null) {
      const branches: Array<{ node: ElementNode; condition: string | null }> = [{
        node,
        condition: directiveName(node, 'if'),
      }]
      let cursor = index + 1
      while (cursor < children.length) {
        const next = children[cursor]
        if (next.type !== 1) break
        const elseIf = directiveName(next, 'else-if')
        if (elseIf !== null) {
          branches.push({ node: next, condition: elseIf })
          cursor += 1
          continue
        }
        if (directiveName(next, 'else') !== null || next.props.some((p) => p.type === 7 && p.name === 'else')) {
          branches.push({ node: next, condition: null })
          cursor += 1
        }
        break
      }
      output += renderConditional(branches, ctx)
      index = cursor - 1
      continue
    }
    if (node.type === 1 && (directiveName(node, 'else-if') !== null || node.props.some((p) => p.type === 7 && p.name === 'else'))) {
      throw new TemplateError('v-else/v-else-if 必须紧跟在 v-if 或 v-else-if 后', node)
    }
    output += renderNode(node, ctx)
  }
  return output
}

function renderConditional(
  branches: Array<{ node: ElementNode; condition: string | null }>,
  ctx: RenderContext,
): string {
  let expression = branches[branches.length - 1]?.condition === null
    ? `__html\`${renderElement(branches[branches.length - 1].node, ctx, true)}\``
    : 'nothing'
  for (let index = branches.length - 1; index >= 0; index -= 1) {
    const branch = branches[index]
    if (branch.condition === null) continue
    const branchHtml = renderElement(branch.node, ctx, true)
    expression = `(${branch.condition}) ? __html\`${branchHtml}\` : ${expression}`
  }
  return `\${${expression}}`
}

function renderNode(node: TemplateChildNode, ctx: RenderContext): string {
  if (node.type === 2) return escapeHtmlText(node.content)
  if (node.type === 5) {
    return `\${__interp((${expressionText(node.content)}))}`
  }
  if (node.type === 1) return renderElement(node, ctx)
  if (node.type === 3) return ''
  throw new TemplateError('不支持的模板节点', node)
}

function renderElement(node: ElementNode, ctx: RenderContext, ignoreCondition = false): string {
  const forExpression = directiveName(node, 'for')
  if (!ignoreCondition && forExpression) return renderFor(node, forExpression, ctx)

  const tag = node.tag
  const attrs = renderAttributes(node, ignoreCondition)
  const children = node.tag === 'template'
    ? renderChildren(node.children, ctx)
    : renderChildren(node.children, { indent: ctx.indent + 1 })
  if (node.tag === 'template') return children
  if (node.isSelfClosing) return `<${tag}${attrs} />`
  return `<${tag}${attrs}>${children}</${tag}>`
}

function renderFor(node: ElementNode, expression: string, ctx: RenderContext): string {
  const match = expression.trim().match(/^\s*(?:\(([^)]+)\)|([A-Za-z_$][\w$]*))\s+(?:in|of)\s+([\s\S]+)$/)
  if (!match) throw new TemplateError(`无法解析 v-for 表达式：${expression}`, node)
  const aliases = (match[1] ?? match[2]).split(',').map((value) => value.trim())
  const source = match[3].trim()
  if (directiveName(node, 'if') !== null) {
    throw new TemplateError('第一版不允许在同一个元素上同时使用 v-for 和 v-if', node)
  }
  const inner = renderElement(node, ctx, true)
  return `\${(${source}).map((${aliases.join(', ')}) => __html\`${inner}\`)}`
}

function renderAttributes(node: ElementNode, ignoreCondition: boolean): string {
  const parts: string[] = []
  let staticClass: string | null = null
  let dynamicClass: string | null = null
  let staticStyle: string | null = null
  let dynamicStyle: string | null = null
  let dynamicAttrCount = 0

  for (const prop of node.props) {
    if (prop.type === 6) {
      if (prop.name === 'key' || prop.name === 'ref') continue
      if (prop.name === 'class') {
        staticClass = prop.value?.content ?? ''
      } else if (prop.name === 'style') {
        staticStyle = prop.value?.content ?? ''
      } else if (prop.value) {
        parts.push(`${prop.name}="${escapeAttr(prop.value.content)}"`)
      } else {
        parts.push(prop.name)
      }
      continue
    }

    if (prop.type !== 7) continue
    if (prop.name === 'if' || prop.name === 'else-if' || prop.name === 'else') {
      if (prop.name !== 'if' && !ignoreCondition) {
        throw new TemplateError(`${prop.rawName} 缺少配对条件`, node)
      }
      continue
    }
    if (prop.name === 'for') continue

    if (prop.name === 'on') {
      if (!prop.arg || prop.arg.type !== 4) throw new TemplateError('事件绑定必须带事件名', node)
      if (!prop.exp) throw new TemplateError('事件绑定缺少表达式', node)
      const event = prop.arg.content
      const modifiers = prop.modifiers.map((modifier) => typeof modifier === 'string' ? modifier : modifier.content)
      for (const modifier of modifiers) {
        if (!['stop', 'prevent', 'self'].includes(modifier)) {
          throw new TemplateError(`暂不支持事件修饰符 .${modifier}`, node)
        }
      }
      const guards = modifiers.map((modifier) => {
        if (modifier === 'stop') return '__event.stopPropagation();'
        if (modifier === 'prevent') return '__event.preventDefault();'
        return 'if (__event.target !== __event.currentTarget) return;'
      }).join(' ')
      const expression = expressionText(prop.exp)
      parts.push(`@${event}=\${(__event) => { const $event = __event; ${guards} const __value = (${expression}); if (typeof __value === 'function') __value(__event); }}`)
      continue
    }

    if (prop.name === 'bind' || (prop.rawName ?? '').startsWith(':')) {
      if (!prop.arg || prop.arg.type !== 4) throw new TemplateError('第一版只支持带属性名的 v-bind/:attr', node)
      if (!prop.exp) throw new TemplateError('v-bind 缺少表达式', node)
      const name = prop.arg.content
      if (name === 'key' || name === 'ref') continue
      if (name === 'class') {
        dynamicClass = expressionText(prop.exp)
        dynamicAttrCount += 1
        continue
      }
      if (name === 'style') {
        dynamicStyle = expressionText(prop.exp)
        dynamicAttrCount += 1
        continue
      }
      const isProperty = prop.modifiers.some((modifier) => (typeof modifier === 'string' ? modifier : modifier.content) === 'prop')
      if (isProperty) {
        parts.push(`.${name}=\${(${expressionText(prop.exp)})}`)
      } else {
        parts.push(`${attrName(name)}="\${(${expressionText(prop.exp)})}"`)
      }
      dynamicAttrCount += 1
      continue
    }

    throw new TemplateError(`暂不支持指令 ${prop.rawName}`, node)
  }
  void dynamicAttrCount

  if (staticClass !== null || dynamicClass !== null) {
    const staticPart = staticClass ? `${escapeAttr(staticClass)} ` : ''
    parts.push(`class="${staticPart}\${__class((${dynamicClass ?? "''"}))}"`)
  }
  if (staticStyle !== null || dynamicStyle !== null) {
    const staticPart = staticStyle ? `${escapeAttr(staticStyle)} ` : ''
    parts.push(`style="${staticPart}\${__style((${dynamicStyle ?? "''"}))}"`)
  }
  return parts.length ? ` ${parts.join(' ')}` : ''
}
