/** also-numcn：数字大写转换（Lit）。复制走 context.device.clipboard，最大化用原生 dialog 顶层层。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { emitWidgetUpdate, widgetData, defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'
import { rmbUpper } from '../navigation/rmbUpper.ts'

export interface NumCnData { input?: string }
type Config = WidgetCardConfig<NumCnData>

export class AlsoNumCn extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: Config
  private value = ''
  private copied = false
  private copyTimer: ReturnType<typeof setTimeout> | null = null
  private signature = ''

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { position: relative; box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 6px; background: #1b1c21; border-radius: var(--widget-radius, inherit); overflow: hidden; padding: 8px 12px; user-select: none; color: #f2f3f5; }
    .zoom { position: absolute; top: 6px; right: 6px; z-index: 2; width: 20px; height: 20px; border: 0; border-radius: 6px; cursor: pointer; display: flex; align-items: center; justify-content: center; background: rgba(255,255,255,.1); color: rgba(255,255,255,.85); opacity: 0; transition: opacity .15s ease, background .15s ease; }
    .widget:hover .zoom { opacity: 1; }
    .out { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 26px; position: relative; }
    .upper { font-size: 17px; font-weight: 700; color: #f2f3f5; letter-spacing: .06em; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .out.empty .upper { color: rgba(255,255,255,.28); font-weight: 500; }
    .copy { flex: none; width: 22px; height: 22px; border: 0; border-radius: 6px; cursor: pointer; background: rgba(255,255,255,.1); color: rgba(255,255,255,.85); opacity: 0; transition: opacity .15s ease; }
    .widget:hover .copy, .copy.ok { opacity: 1; }
    .copy.ok { color: #4ade80; }
    .in { display: flex; flex-direction: column; align-items: center; gap: 1px; }
    .input { width: 72%; box-sizing: border-box; border: 0; outline: 0; background: transparent; border-bottom: 1.5px solid rgba(240,185,55,.75); text-align: center; font: inherit; font-size: 15px; font-weight: 600; color: #fff; padding: 1px 4px 2px; }
    .input::placeholder { color: rgba(255,255,255,.3); font-weight: 400; font-size: 12px; }
    .input:focus { border-bottom-color: #f0b937; }
    .hint { font-size: 10px; color: rgba(255,255,255,.35); line-height: 1.4; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    dialog { width: min(720px, 92vw); border: 0; padding: 0; border-radius: 12px; background: transparent; color: inherit; }
    dialog::backdrop { background: rgba(0,0,0,.62); backdrop-filter: blur(4px); }
    .large { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; padding: 28px 24px 18px; min-height: 320px; background: #1b1c21; border-radius: 10px; user-select: none; }
    .badge { font-size: 14px; font-weight: 700; color: #1b1c21; letter-spacing: .12em; background: #f0b937; border-radius: 6px; padding: 6px 18px; }
    .large-out { font-size: min(6vw, 44px); font-weight: 800; color: #f2f3f5; letter-spacing: .08em; text-align: center; line-height: 1.3; min-height: 58px; max-width: 100%; overflow-wrap: anywhere; }
    .large-out.empty { color: rgba(255,255,255,.3); font-weight: 500; font-size: min(4vw, 26px); }
    .large-copy { display: flex; align-items: center; gap: 6px; border: 0; border-radius: 8px; cursor: pointer; padding: 8px 18px; background: rgba(255,255,255,.1); color: rgba(255,255,255,.9); font: inherit; font-size: 13px; font-weight: 600; }
    .large-copy:disabled { opacity: .35; cursor: default; }
    .large-copy.ok { color: #4ade80; }
    .large-input { width: 100%; box-sizing: border-box; border: 0; outline: 0; background: transparent; border-bottom: 2px solid rgba(240,185,55,.75); text-align: center; font: inherit; font-size: 26px; font-weight: 700; color: #fff; padding: 4px 8px 6px; }
    .large-input::placeholder { color: rgba(255,255,255,.28); font-weight: 400; font-size: 14px; }
    .large-tip { font-size: 11px; color: rgba(255,255,255,.35); }
    .large-in { width: min(420px, 86%); }
  `

  protected override updated(): void {
    const sig = `${this.config?.cardId ?? ''}|${widgetData(this.config).input ?? ''}`
    if (sig === this.signature) return
    this.signature = sig
    this.value = widgetData(this.config).input ?? ''
    this.requestUpdate()
  }

  private persist(value: string): void {
    this.value = value
    emitWidgetUpdate<NumCnData>(this, this.config, { input: value })
    this.requestUpdate()
  }

  private async copy(text: string): Promise<void> {
    if (!text) return
    try {
      await this.context?.device.clipboard?.writeText(text)
      this.copied = true
      this.requestUpdate()
      if (this.copyTimer) clearTimeout(this.copyTimer)
      this.copyTimer = setTimeout(() => { this.copied = false; this.requestUpdate() }, 1200)
    } catch { /* 剪贴板不可用静默 */ }
  }

  private openLarge(): void {
    const dialog = this.shadowRoot?.querySelector('dialog')
    if (dialog && !dialog.open) dialog.showModal()
  }

  /** P1 生命周期清理：卸载时清掉复制提示 timer，避免已卸载元素继续 requestUpdate。 */
  override disconnectedCallback(): void {
    if (this.copyTimer) clearTimeout(this.copyTimer)
    this.copyTimer = null
    super.disconnectedCallback()
  }

  protected override render() {
    const upper = rmbUpper(this.value)
    return html`
      <div class="widget">
        <button class="zoom" type="button" title="最大化" @click=${this.openLarge}>⛶</button>
        <div class=${upper ? 'out' : 'out empty'}>
          <span class="upper" title=${upper}>${upper || '壹拾贰圆整'}</span>
          ${upper ? html`<button class=${this.copied ? 'copy ok' : 'copy'} type="button" title=${this.copied ? '已复制' : '复制大写结果'} @click=${() => this.copy(upper)}>${this.copied ? '✓' : '⧉'}</button>` : ''}
        </div>
        <div class="in">
          <input class="input" type="text" inputmode="decimal" maxlength="16" placeholder="输入金额（如 12）" .value=${this.value} @input=${(e: Event) => this.persist((e.target as HTMLInputElement).value)} />
          <span class="hint">${this.value.trim() && !upper ? '请输入有效金额' : '输入金额，实时转换'}</span>
        </div>
        <dialog>
          <div class="large">
            <div class="badge">数字大写转换</div>
            <div class=${upper ? 'large-out' : 'large-out empty'}>${upper || '在下方输入金额，实时转换'}</div>
            <button class=${this.copied ? 'large-copy ok' : 'large-copy'} ?disabled=${!upper} @click=${() => this.copy(upper)}>${this.copied ? '✓ 已复制' : '⧉ 复制结果'}</button>
            <div class="large-in">
              <input class="large-input" type="text" inputmode="decimal" maxlength="16" placeholder="输入金额（如 12 / 12.34 / 1,234.56）" .value=${this.value} @input=${(e: Event) => this.persist((e.target as HTMLInputElement).value)} />
            </div>
            <div class="large-tip">支持整数与小数（最多两位角分），自动四舍五入 · 人民币大写规则</div>
          </div>
        </dialog>
      </div>
    `
  }
}

defineWidget('also-numcn', AlsoNumCn, officialWidgetManifest('numcn'))
declare global { interface HTMLElementTagNameMap { 'also-numcn': AlsoNumCn } }
