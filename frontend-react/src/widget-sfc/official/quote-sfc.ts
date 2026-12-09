/* Generated from quote.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"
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

function fallbackQuote() {
  return FALLBACK[Math.floor(Math.random() * FALLBACK.length)] ?? FALLBACK[0]
}

const __script = ({
  name: 'also-quote',
  state() {
    return {
      text: '',
      author: '',
      remote: false,
      loading: false,
      signature: '',
    }
  },
  onWidgetMount() { this.syncFromData() },
  onWidgetUpdate() { this.syncFromData() },
  methods: {
    syncFromData() {
      const sig = `${this.config?.cardId ?? ''}|${this.data?.cached?.fetchedAt ?? 0}`
      if (sig === this.state.signature) return
      this.state.signature = sig
      if (this.data?.cached?.text) {
        this.state.text = this.data.cached.text
        this.state.author = this.data.cached.author
        this.state.remote = false
        return
      }
      const local = fallbackQuote()
      this.state.text = local.text
      this.state.author = local.author
      void this.fetchQuote(false)
    },
    async fetchQuote(force) {
      const context = this.context
      if (!context || this.state.loading) return
      this.state.loading = true
      try {
        const data = await context.http.get('https://v1.hitokoto.cn/?encode=json&max_length=32', { timeoutMs: 4500 })
        const text = typeof data.hitokoto === 'string' ? data.hitokoto.trim() : ''
        if (!text) throw new Error('empty quote')
        this.state.text = text
        this.state.author = typeof data.from === 'string' && data.from.trim() ? data.from.trim() : '一言'
        this.state.remote = true
      } catch {
        if (force) {
          const local = fallbackQuote()
          this.state.text = local.text
          this.state.author = local.author
          this.state.remote = false
        }
      } finally {
        this.state.loading = false
        if (this.state.remote) {
          this.emitUpdate({
            cached: { text: this.state.text, author: this.state.author, fetchedAt: Date.now() },
          })
        }
      }
    },
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"widget ${__class((''))}\"><div class=\"mark ${__class((''))}\">“</div><div title=\"${(remote ? '来源：一言 API' : '离线语录')}\" class=\"text ${__class((''))}\">${__interp((text))}</div><div class=\"foot ${__class((''))}\"><span>— ${__interp((author))}</span><button type=\"button\" title=\"换一句\" .disabled=${(loading)} @click=${(__event) => { const $event = __event;  const __value = (fetchQuote(true)); if (typeof __value === 'function') __value(__event); }}>↻</button></div></div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 6px; padding: 10px 14px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }\n.mark { font-size: 30px; line-height: .8; color: var(--widget-accent, var(--md-sys-color-primary, #0061a4)); opacity: .5; }\n.text { font-size: 14px; line-height: 1.7; font-weight: 500; }\n.foot { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }\nbutton { border: 0; background: var(--widget-button-bg, rgba(255,255,255,.2)); border-radius: 6px; cursor: pointer; color: inherit; width: 22px; height: 22px; }\nbutton:disabled { opacity: .5; cursor: wait; }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.quote","name":"每日一言","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"quote.widget","tag":"also-quote","description":"每天一句治愈文案","defaultSize":"medium","permissions":["http"],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-quote",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "quote.widget",
})

export default __Widget