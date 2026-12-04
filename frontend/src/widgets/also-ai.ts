/** also-ai：AI 工具快捷入口（Lit），所有跳转走 context.router。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'

const TOOLS = [
  { label: 'AI 写作', icon: '✍️', url: 'https://www.wps.cn/ai', color: '#e8484d' },
  { label: 'PPT 模板', icon: '📊', url: 'https://www.canva.cn/', color: '#00c4cc' },
  { label: '思维导图', icon: '🧠', url: 'https://naotu.baidu.com/', color: '#4e6ef2' },
  { label: 'PDF 工具', icon: '📄', url: 'https://smallpdf.com/cn', color: '#e34d59' },
]

export class AlsoAi extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: WidgetCardConfig

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }
    .head { font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }
    .grid { flex: 1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px; }
    button { display: flex; align-items: center; justify-content: center; gap: 5px; border: 1px solid var(--widget-border, rgba(255,255,255,.4)); border-radius: 10px; background: var(--widget-button-bg, rgba(255,255,255,.22)); cursor: pointer; font: inherit; font-size: 11px; color: inherit; }
    button:hover { background: var(--widget-button-hover, rgba(255,255,255,.42)); }
    .icon { width: 22px; height: 22px; border-radius: 7px; display: flex; align-items: center; justify-content: center; font-size: 12px; }
    .label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `

  private open(url: string): void {
    void this.context?.router.open(url)
  }

  protected override render() {
    return html`
      <div class="widget">
        <div class="head">🤖 AI 工具箱</div>
        <div class="grid">
          ${TOOLS.map((tool) => html`
            <button type="button" title=${tool.label} @click=${() => this.open(tool.url)}>
              <span class="icon" style="background:${tool.color}">${tool.icon}</span>
              <span class="label">${tool.label}</span>
            </button>
          `)}
        </div>
      </div>
    `
  }
}

defineWidget('also-ai', AlsoAi, officialWidgetManifest('ai'))
declare global { interface HTMLElementTagNameMap { 'also-ai': AlsoAi } }
