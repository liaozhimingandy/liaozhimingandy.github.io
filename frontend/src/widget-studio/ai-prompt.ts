/**
 * Widget Studio 的「复制 AI 提示词」内容。
 *
 * 目标：用户把这段开发规范发给任意大模型，模型先等用户补充需求，
 * 再按规范只输出一个可粘贴回 Studio 的 `.widget` 文件。
 */
import promptTemplate from '../../../backend/src/app/widgets/prompt_template.md?raw'

export interface WidgetAiPromptInput {
  slug?: string
  tag?: string
  source?: string
}

const RULES = (promptTemplate as string).trimEnd()

/** 生成可直接发给大模型的完整提示词，附带当前 Studio 上下文。 */
export function buildWidgetAiPrompt(input: WidgetAiPromptInput = {}): string {
  const slug = (input.slug || 'my-widget').trim()
  const tag = (input.tag || `also-${slug}`).trim()
  const source = (input.source || '').trim()
  const context = `\n\n## 当前 Studio 上下文（生成时请沿用）\n- slug: ${slug}\n- tag: ${tag}\n\n## 用户需求\n[尚未填写。请在这里补充具体需求；如果为空，请先向用户提问，不要直接生成代码。]\n\n## 当前 .widget 源码（可选参考）\n\`\`\`\`widget\n${source || '（当前没有源码；收到需求后从零生成）'}\n\`\`\`\``
  return `${RULES}${context}`
}
