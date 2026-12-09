/** also-anniversary：纪念日倒计时（Lit），重复纪念日自动滚到下一次。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { widgetData, defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'

export interface AnniversaryData { title?: string; date?: string; repeatYearly?: boolean }
type Config = WidgetCardConfig<AnniversaryData>

function daysLeft(data: AnniversaryData): number | null {
  const raw = data.date ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const [y, m, d] = raw.split('-').map(Number)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  let target = new Date(y!, m! - 1, d!)
  if (data.repeatYearly && target < today) target = new Date(today.getFullYear(), m! - 1, d!)
  if (target < today) target = new Date(today.getFullYear() + 1, m! - 1, d!)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

export class AlsoAnniversary extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: Config

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px; text-align: center; padding: 10px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }
    .title { font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .date { font-size: 10px; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }
    .count { display: flex; align-items: baseline; gap: 3px; margin-top: 2px; }
    .num { font-size: 34px; font-weight: 700; line-height: 1; color: var(--widget-accent, var(--md-sys-color-primary, #0061a4)); font-variant-numeric: tabular-nums; }
    .unit { font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }
    .hint { font-size: 11px; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }
  `

  protected override render() {
    const data = widgetData(this.config)
    const days = daysLeft(data)
    return html`
      <div class="widget">
        <div class="title">${data.title || '重要日子'}</div>
        <div class="date">${data.date || '未设置日期'}</div>
        ${days === null
          ? html`<div class="hint">在编辑里设置日期</div>`
          : html`<div class="count"><span class="num">${days}</span><span class="unit">天</span></div>`}
      </div>
    `
  }
}

defineWidget('also-anniversary', AlsoAnniversary, officialWidgetManifest('anniversary'))
declare global { interface HTMLElementTagNameMap { 'also-anniversary': AlsoAnniversary } }
