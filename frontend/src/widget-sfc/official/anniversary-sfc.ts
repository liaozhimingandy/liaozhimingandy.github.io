/* Generated from anniversary.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"


const __script = ({
  name: 'also-anniversary',
  computed: {
    days() {
      const raw = this.data.date ?? ''
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
      const [y, m, d] = raw.split('-').map(Number)
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      let target = new Date(y, m - 1, d)
      if (this.data.repeatYearly && target < today) target = new Date(today.getFullYear(), m - 1, d)
      if (target < today) target = new Date(today.getFullYear() + 1, m - 1, d)
      return Math.round((target.getTime() - today.getTime()) / 86400000)
    },
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"widget ${__class((''))}\"><div class=\"title ${__class((''))}\">${__interp((data.title || '重要日子'))}</div><div class=\"date ${__class((''))}\">${__interp((data.date || '未设置日期'))}</div>${(days === null) ? __html`<div class=\"hint ${__class((''))}\">在编辑里设置日期</div>` : __html`<div class=\"count ${__class((''))}\"><span class=\"num ${__class((''))}\">${__interp((days))}</span><span class=\"unit ${__class((''))}\">天</span></div>`}</div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px; text-align: center; padding: 10px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }\n.title { font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.date { font-size: 10px; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }\n.count { display: flex; align-items: baseline; gap: 3px; margin-top: 2px; }\n.num { font-size: 34px; font-weight: 700; line-height: 1; color: var(--widget-accent, var(--md-sys-color-primary, #0061a4)); font-variant-numeric: tabular-nums; }\n.unit { font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }\n.hint { font-size: 11px; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.anniversary","name":"纪念日","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"anniversary.widget","tag":"also-anniversary","description":"纪念日倒计时","defaultSize":"medium","permissions":[],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-anniversary",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "anniversary.widget",
})

export default __Widget