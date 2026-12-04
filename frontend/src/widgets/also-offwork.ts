/** also-offwork：下班/休息倒计时（Lit）。状态机复用 navigation/offwork.ts 的纯逻辑。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { widgetData, defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'
import { buildOffworkStats, formatCountdown, resolveOffworkStatus } from '../navigation/offwork.ts'
import type { OffworkCardData } from '../navigation/types.ts'

type Config = WidgetCardConfig<OffworkCardData>

export class AlsoOffwork extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: Config
  private now = new Date()
  private timer: ReturnType<typeof setInterval> | null = null

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { --ow-text: #2b2317; --ow-sub: #8a7a5c; --ow-chip: rgba(255,255,255,.85); box-sizing: border-box; width: 100%; height: 100%; display: flex; align-items: center; gap: 8px; padding: 12px 14px; background: var(--offwork-bg, linear-gradient(135deg, #fffdf7, #fff6e3)); border-radius: var(--widget-radius, inherit); overflow: hidden; color: var(--ow-text); font-family: var(--widget-font, inherit); }
    .main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .label { font-size: 11.5px; color: var(--ow-sub); white-space: nowrap; }
    .label span { color: #0a8756; font-weight: 600; }
    .clock { font-size: 30px; font-weight: 800; line-height: 1.1; color: var(--ow-text); font-variant-numeric: tabular-nums; letter-spacing: 1px; white-space: nowrap; }
    .stats { display: flex; gap: 6px; margin-top: 2px; min-width: 0; }
    .chip { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 1px; background: var(--ow-chip); border-radius: 7px; padding: 4px 2px; box-shadow: 0 1px 4px rgba(120,90,20,.10); }
    .chip-label { font-size: 10px; color: var(--ow-sub); white-space: nowrap; }
    .chip-value { font-size: 13px; font-weight: 700; color: var(--ow-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .chip-value i { font-style: normal; font-size: 9.5px; font-weight: 500; color: var(--ow-sub); margin-left: 1px; }
    .chip.money { flex: 1.35; }
    .chip.money .chip-value { font-size: 11.5px; letter-spacing: 0; }
    svg { width: 74px; flex: none; align-self: flex-end; margin-right: 2px; }
  `

  override connectedCallback(): void {
    super.connectedCallback()
    this.timer = setInterval(() => { this.now = new Date(); this.requestUpdate() }, 1000)
  }

  override disconnectedCallback(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    super.disconnectedCallback()
  }

  private rootStyle(): string {
    const d = widgetData(this.config)
    const parts: string[] = []
    if (d.bgImage) parts.push(`background-image:url("${d.bgImage}");background-size:cover;background-position:center`)
    else if (d.bgColor) parts.push(`background:${d.bgColor}`)
    if (d.textColor) parts.push(`--ow-text:${d.textColor};--ow-sub:${d.textColor}`)
    if (d.fontFamily) parts.push(`font-family:${d.fontFamily}`)
    return parts.join(';')
  }

  protected override render() {
    const data = widgetData(this.config)
    const status = resolveOffworkStatus(this.now, data)
    const countdown = formatCountdown(status.target.getTime() - this.now.getTime())
    const stats = buildOffworkStats(this.now, data)
    return html`
      <div class="widget" style=${this.rootStyle()}>
        <div class="main">
          <div class="label">${status.label}${status.phase === 'rest' ? html`<span>，距离上班</span>` : ''}</div>
          <div class="clock">${countdown}</div>
          ${stats.length ? html`
            <div class="stats">
              ${stats.map((s) => html`
                <div class=${s.money ? 'chip money' : 'chip'}>
                  <span class="chip-label">${s.label}</span>
                  <span class="chip-value">${s.value}<i>${s.unit}</i></span>
                </div>
              `)}
            </div>
          ` : ''}
        </div>
        <svg class="offwork-mascot" viewBox="0 0 64 64" aria-hidden="true">
          <ellipse cx="34" cy="40" rx="16" ry="15" fill="#f6c445" />
          <ellipse cx="34" cy="46" rx="11" ry="8" fill="#fbe6b2" />
          <circle cx="23" cy="22" r="7" fill="#f6c445" /><circle cx="45" cy="22" r="7" fill="#f6c445" />
          <circle cx="23" cy="22" r="3.4" fill="#e8a0b4" /><circle cx="45" cy="22" r="3.4" fill="#e8a0b4" />
          <circle cx="28" cy="32" r="2.1" fill="#3d2e1f" /><circle cx="40" cy="32" r="2.1" fill="#3d2e1f" />
          <ellipse cx="34" cy="36" rx="2.6" ry="1.9" fill="#3d2e1f" />
          <path d="M30 39 Q34 43 38 39" stroke="#3d2e1f" stroke-width="1.4" fill="none" stroke-linecap="round" />
          <ellipse cx="24" cy="36" rx="2.6" ry="1.6" fill="#f4a7b9" opacity=".75" />
          <ellipse cx="44" cy="36" rx="2.6" ry="1.6" fill="#f4a7b9" opacity=".75" />
          <rect x="46" y="30" width="15" height="11" rx="2.5" fill="#fff" stroke="#d8d8d8" />
          <text x="53.5" y="38.6" text-anchor="middle" font-size="7.5" fill="#e34d59" font-weight="700">GO</text>
          <circle cx="52" cy="45" r="2.6" fill="#e8a04c" /><circle cx="40" cy="47" r="2.6" fill="#e8a04c" />
        </svg>
      </div>
    `
  }
}

defineWidget('also-offwork', AlsoOffwork, officialWidgetManifest('offwork'))
declare global { interface HTMLElementTagNameMap { 'also-offwork': AlsoOffwork } }
