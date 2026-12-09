/** also-quote：每日一言（Lit），网络失败降级内置语录，结果持久化回卡片。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { emitWidgetUpdate, widgetData, defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'

export interface QuoteData { cached?: { text: string; author: string; fetchedAt: number } }
type Config = WidgetCardConfig<QuoteData>

const FALLBACK = [
  { text: '争事闲磨芳草歇。客里风光，又过清明节。', author: '苏轼' },
  { text: '生活明朗，万物可爱。', author: '丰子恺' },
  { text: '且将新火试新茶，诗酒趁年华。', author: '苏轼' },
  { text: '你不必很厉害才能开始，但要开始才能很厉害。', author: '佚名' },
  { text: '所有闪闪发光的日子，都源于平凡的坚持。', author: '佚名' },
  { text: '保持热爱，奔赴山海。', author: '佚名' },
  { text: '慢一点也没关系，重要的是一直在走。', author: '佚名' },
  { text: '心里有光，慢食三餐。', author: '汪曾祺' },
]

function fallbackQuote(): { text: string; author: string } {
  return FALLBACK[Math.floor(Math.random() * FALLBACK.length)] ?? FALLBACK[0]!
}

export class AlsoQuote extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: Config
  private text = ''
  private author = ''
  private remote = false
  private loading = false
  private signature = ''

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 6px; padding: 10px 14px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }
    .mark { font-size: 30px; line-height: .8; color: var(--widget-accent, var(--md-sys-color-primary, #0061a4)); opacity: .5; }
    .text { font-size: 14px; line-height: 1.7; font-weight: 500; }
    .foot { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }
    button { border: 0; background: var(--widget-button-bg, rgba(255,255,255,.2)); border-radius: 6px; cursor: pointer; color: inherit; width: 22px; height: 22px; }
    button:disabled { opacity: .5; cursor: wait; }
  `

  protected override updated(): void {
    const data = widgetData(this.config)
    const sig = `${this.config?.cardId ?? ''}|${data.cached?.fetchedAt ?? 0}`
    if (sig === this.signature) return
    this.signature = sig
    if (data.cached?.text) {
      this.text = data.cached.text
      this.author = data.cached.author
      this.remote = false
      this.requestUpdate()
      return
    }
    const local = fallbackQuote()
    this.text = local.text
    this.author = local.author
    void this.fetchQuote(false)
  }

  private async fetchQuote(force: boolean): Promise<void> {
    const context = this.context
    if (!context || this.loading) return
    this.loading = true
    this.requestUpdate()
    try {
      const data = await context.http.get<{ hitokoto?: unknown; from?: unknown }>(
        'https://v1.hitokoto.cn/?encode=json&max_length=32',
        { timeoutMs: 4500 },
      )
      const text = typeof data.hitokoto === 'string' ? data.hitokoto.trim() : ''
      if (!text) throw new Error('empty quote')
      this.text = text
      this.author = typeof data.from === 'string' && data.from.trim() ? data.from.trim() : '一言'
      this.remote = true
    } catch {
      if (force) {
        const local = fallbackQuote()
        this.text = local.text
        this.author = local.author
        this.remote = false
      }
    } finally {
      this.loading = false
      this.requestUpdate()
      if (this.remote) {
        emitWidgetUpdate<QuoteData>(this, this.config, {
          cached: { text: this.text, author: this.author, fetchedAt: Date.now() },
        })
      }
    }
  }

  protected override render() {
    return html`
      <div class="widget">
        <div class="mark">“</div>
        <div class="text" title=${this.remote ? '来源：一言 API' : '离线语录'}>${this.text}</div>
        <div class="foot">
          <span>— ${this.author}</span>
          <button type="button" title="换一句" ?disabled=${this.loading} @click=${() => this.fetchQuote(true)}>↻</button>
        </div>
      </div>
    `
  }
}

defineWidget('also-quote', AlsoQuote, officialWidgetManifest('quote'))
declare global { interface HTMLElementTagNameMap { 'also-quote': AlsoQuote } }
