/* Generated from numcn.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"
import { rmbUpper } from '../../navigation/rmbUpper.ts'

const __script = ({
  name: 'also-numcn',
  state() {
    return {
      value: '',
      copied: false,
      copyTimer: null,
      signature: '',
    }
  },
  computed: {
    upper() { return rmbUpper(this.state.value) },
  },
  onWidgetMount() { this.syncFromData() },
  onWidgetUpdate() { this.syncFromData() },
  onWidgetUnmount() { this.clearCopyTimer() },
  onWidgetDestroy() { this.clearCopyTimer() },
  methods: {
    syncFromData() {
      const sig = `${this.config?.cardId ?? ''}|${this.data?.input ?? ''}`
      if (sig === this.state.signature) return
      this.state.signature = sig
      this.state.value = this.data.input ?? ''
    },
    persist(value) {
      this.state.value = value
      this.emitUpdate({ input: value })
    },
    async copy(text) {
      if (!text) return
      try {
        await this.context?.device.clipboard?.writeText(text)
        this.state.copied = true
        if (this.state.copyTimer) clearTimeout(this.state.copyTimer)
        this.state.copyTimer = setTimeout(() => { this.state.copied = false }, 1200)
      } catch { /* 剪贴板不可用静默 */ }
    },
    openLarge() {
      const dialog = this.shadowRoot?.querySelector('dialog')
      if (dialog && !dialog.open) dialog.showModal()
    },
    clearCopyTimer() {
      if (this.state.copyTimer) clearTimeout(this.state.copyTimer)
      this.state.copyTimer = null
    },
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"widget ${__class((''))}\"><button type=\"button\" title=\"最大化\" @click=${(__event) => { const $event = __event;  const __value = (openLarge); if (typeof __value === 'function') __value(__event); }} class=\"zoom ${__class((''))}\">⛶</button><div class=\"${__class((upper ? 'out' : 'out empty'))}\"><span title=\"${(upper)}\" class=\"upper ${__class((''))}\">${__interp((upper || '壹拾贰圆整'))}</span>${(upper) ? __html`<button type=\"button\" title=\"${(copied ? '已复制' : '复制大写结果')}\" @click=${(__event) => { const $event = __event;  const __value = (copy(upper)); if (typeof __value === 'function') __value(__event); }} class=\"${__class((copied ? 'copy ok' : 'copy'))}\">${__interp((copied ? '✓' : '⧉'))}</button>` : nothing}</div><div class=\"in ${__class((''))}\"><input type=\"text\" inputmode=\"decimal\" maxlength=\"16\" placeholder=\"输入金额（如 12）\" .value=${(value)} @input=${(__event) => { const $event = __event;  const __value = (persist($event.target.value)); if (typeof __value === 'function') __value(__event); }} class=\"input ${__class((''))}\" /><span class=\"hint ${__class((''))}\">${__interp((value.trim() && !upper ? '请输入有效金额' : '输入金额，实时转换'))}</span></div><dialog><div class=\"large ${__class((''))}\"><div class=\"badge ${__class((''))}\">数字大写转换</div><div class=\"${__class((upper ? 'large-out' : 'large-out empty'))}\">${__interp((upper || '在下方输入金额，实时转换'))}</div><button .disabled=${(!upper)} @click=${(__event) => { const $event = __event;  const __value = (copy(upper)); if (typeof __value === 'function') __value(__event); }} class=\"${__class((copied ? 'large-copy ok' : 'large-copy'))}\">${__interp((copied ? '✓ 已复制' : '⧉ 复制结果'))}</button><div class=\"large-in ${__class((''))}\"><input type=\"text\" inputmode=\"decimal\" maxlength=\"16\" placeholder=\"输入金额（如 12 / 12.34 / 1,234.56）\" .value=${(value)} @input=${(__event) => { const $event = __event;  const __value = (persist($event.target.value)); if (typeof __value === 'function') __value(__event); }} class=\"large-input ${__class((''))}\" /></div><div class=\"large-tip ${__class((''))}\">支持整数与小数（最多两位角分），自动四舍五入 · 人民币大写规则</div></div></dialog></div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { position: relative; box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 6px; background: #1b1c21; border-radius: var(--widget-radius, inherit); overflow: hidden; padding: 8px 12px; user-select: none; color: #f2f3f5; }\n.zoom { position: absolute; top: 6px; right: 6px; z-index: 2; width: 20px; height: 20px; border: 0; border-radius: 6px; cursor: pointer; display: flex; align-items: center; justify-content: center; background: rgba(255,255,255,.1); color: rgba(255,255,255,.85); opacity: 0; transition: opacity .15s ease, background .15s ease; }\n.widget:hover .zoom { opacity: 1; }\n.out { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 26px; position: relative; }\n.upper { font-size: 17px; font-weight: 700; color: #f2f3f5; letter-spacing: .06em; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.out.empty .upper { color: rgba(255,255,255,.28); font-weight: 500; }\n.copy { flex: none; width: 22px; height: 22px; border: 0; border-radius: 6px; cursor: pointer; background: rgba(255,255,255,.1); color: rgba(255,255,255,.85); opacity: 0; transition: opacity .15s ease; }\n.widget:hover .copy, .copy.ok { opacity: 1; }\n.copy.ok { color: #4ade80; }\n.in { display: flex; flex-direction: column; align-items: center; gap: 1px; }\n.input { width: 72%; box-sizing: border-box; border: 0; outline: 0; background: transparent; border-bottom: 1.5px solid rgba(240,185,55,.75); text-align: center; font: inherit; font-size: 15px; font-weight: 600; color: #fff; padding: 1px 4px 2px; }\n.input::placeholder { color: rgba(255,255,255,.3); font-weight: 400; font-size: 12px; }\n.input:focus { border-bottom-color: #f0b937; }\n.hint { font-size: 10px; color: rgba(255,255,255,.35); line-height: 1.4; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\ndialog { width: min(720px, 92vw); border: 0; padding: 0; border-radius: 12px; background: transparent; color: inherit; }\ndialog::backdrop { background: rgba(0,0,0,.62); backdrop-filter: blur(4px); }\n.large { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; padding: 28px 24px 18px; min-height: 320px; background: #1b1c21; border-radius: 10px; user-select: none; }\n.badge { font-size: 14px; font-weight: 700; color: #1b1c21; letter-spacing: .12em; background: #f0b937; border-radius: 6px; padding: 6px 18px; }\n.large-out { font-size: min(6vw, 44px); font-weight: 800; color: #f2f3f5; letter-spacing: .08em; text-align: center; line-height: 1.3; min-height: 58px; max-width: 100%; overflow-wrap: anywhere; }\n.large-out.empty { color: rgba(255,255,255,.3); font-weight: 500; font-size: min(4vw, 26px); }\n.large-copy { display: flex; align-items: center; gap: 6px; border: 0; border-radius: 8px; cursor: pointer; padding: 8px 18px; background: rgba(255,255,255,.1); color: rgba(255,255,255,.9); font: inherit; font-size: 13px; font-weight: 600; }\n.large-copy:disabled { opacity: .35; cursor: default; }\n.large-copy.ok { color: #4ade80; }\n.large-input { width: 100%; box-sizing: border-box; border: 0; outline: 0; background: transparent; border-bottom: 2px solid rgba(240,185,55,.75); text-align: center; font: inherit; font-size: 26px; font-weight: 700; color: #fff; padding: 4px 8px 6px; }\n.large-input::placeholder { color: rgba(255,255,255,.28); font-weight: 400; font-size: 14px; }\n.large-tip { font-size: 11px; color: rgba(255,255,255,.35); }\n.large-in { width: min(420px, 86%); }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.numcn","name":"数字大写","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"numcn.widget","tag":"also-numcn","description":"金额数字转人民币中文大写","defaultSize":"medium","permissions":["clipboard"],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-numcn",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "numcn.widget",
})

export default __Widget