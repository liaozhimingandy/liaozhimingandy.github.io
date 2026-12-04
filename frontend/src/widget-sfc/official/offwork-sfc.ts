/* Generated from offwork.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"
import {
  buildOffworkStats,
  formatCountdown,
  resolveOffworkStatus,
} from '../../navigation/offwork.ts'

const __script = ({
  name: 'also-offwork',
  state() {
    return {
      now: new Date(),
      timer: null,
    }
  },
  computed: {
    compactLayout() { return (this.layout?.rows ?? 1) < 2 },
    status() { return resolveOffworkStatus(this.state.now, this.data) },
    countdown() {
      const status = resolveOffworkStatus(this.state.now, this.data)
      return formatCountdown(status.target.getTime() - this.state.now.getTime())
    },
    stats() { return buildOffworkStats(this.state.now, this.data) },
    rootStyle() {
      const data = this.data
      const parts = []
      if (data.bgImage) parts.push(`background-image:url("${data.bgImage}");background-size:cover;background-position:center`)
      else if (data.bgColor) parts.push(`background:${data.bgColor}`)
      if (data.textColor) parts.push(`--ow-text:${data.textColor};--ow-sub:${data.textColor}`)
      if (data.fontFamily) parts.push(`font-family:${data.fontFamily}`)
      return parts.join(';')
    },
  },
  onWidgetCreate() { this.startTimer() },
  onWidgetActivate() { this.startTimer() },
  onWidgetDeactivate() { this.stopTimer() },
  onWidgetUnmount() { this.stopTimer() },
  onWidgetDestroy() { this.stopTimer() },
  methods: {
    startTimer() {
      if (this.state.timer) return
      this.state.now = new Date()
      this.state.timer = setInterval(() => { this.state.now = new Date() }, 1000)
    },
    stopTimer() {
      if (!this.state.timer) return
      clearInterval(this.state.timer)
      this.state.timer = null
    },
  },
})
const __template = "with (__ctx) {\n    return __html`<div data-compact=\"${(compactLayout ? 'true' : 'false')}\" class=\"widget ${__class((''))}\" style=\"${__style((rootStyle))}\"><div class=\"main ${__class((''))}\"><div class=\"label ${__class((''))}\">${__interp((status.label))}${(status.phase === 'rest') ? __html`<span>，距离上班</span>` : nothing}</div><div class=\"clock ${__class((''))}\">${__interp((countdown))}</div>${(stats.length) ? __html`<div class=\"stats ${__class((''))}\">${(stats).map((stat) => __html`<div class=\"${__class((stat.money ? 'chip money' : 'chip'))}\"><span class=\"chip-label ${__class((''))}\">${__interp((stat.label))}</span><span class=\"chip-value ${__class((''))}\">${__interp((stat.value))}<i>${__interp((stat.unit))}</i></span></div>`)}</div>` : nothing}</div><svg viewBox=\"0 0 64 64\" aria-hidden=\"true\" class=\"offwork-mascot ${__class((''))}\"><ellipse cx=\"34\" cy=\"40\" rx=\"16\" ry=\"15\" fill=\"#f6c445\" /><ellipse cx=\"34\" cy=\"46\" rx=\"11\" ry=\"8\" fill=\"#fbe6b2\" /><circle cx=\"23\" cy=\"22\" r=\"7\" fill=\"#f6c445\" /><circle cx=\"45\" cy=\"22\" r=\"7\" fill=\"#f6c445\" /><circle cx=\"23\" cy=\"22\" r=\"3.4\" fill=\"#e8a0b4\" /><circle cx=\"45\" cy=\"22\" r=\"3.4\" fill=\"#e8a0b4\" /><circle cx=\"28\" cy=\"32\" r=\"2.1\" fill=\"#3d2e1f\" /><circle cx=\"40\" cy=\"32\" r=\"2.1\" fill=\"#3d2e1f\" /><ellipse cx=\"34\" cy=\"36\" rx=\"2.6\" ry=\"1.9\" fill=\"#3d2e1f\" /><path d=\"M30 39 Q34 43 38 39\" stroke=\"#3d2e1f\" stroke-width=\"1.4\" fill=\"none\" stroke-linecap=\"round\" /><ellipse cx=\"24\" cy=\"36\" rx=\"2.6\" ry=\"1.6\" fill=\"#f4a7b9\" opacity=\".75\" /><ellipse cx=\"44\" cy=\"36\" rx=\"2.6\" ry=\"1.6\" fill=\"#f4a7b9\" opacity=\".75\" /><rect x=\"46\" y=\"30\" width=\"15\" height=\"11\" rx=\"2.5\" fill=\"#fff\" stroke=\"#d8d8d8\" /><text x=\"53.5\" y=\"38.6\" text-anchor=\"middle\" font-size=\"7.5\" fill=\"#e34d59\" font-weight=\"700\">GO</text><circle cx=\"52\" cy=\"45\" r=\"2.6\" fill=\"#e8a04c\" /><circle cx=\"40\" cy=\"47\" r=\"2.6\" fill=\"#e8a04c\" /></svg></div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { --ow-text: #2b2317; --ow-sub: #8a7a5c; --ow-chip: rgba(255,255,255,.85); box-sizing: border-box; width: 100%; height: 100%; display: flex; align-items: center; gap: 8px; padding: 12px 14px; background: var(--offwork-bg, linear-gradient(135deg, #fffdf7, #fff6e3)); border-radius: var(--widget-radius, inherit); overflow: hidden; color: var(--ow-text); font-family: var(--widget-font, inherit); }\n.widget[data-compact='true'] { padding: 7px 12px; gap: 6px; }\n.main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }\n.label { font-size: 11.5px; color: var(--ow-sub); white-space: nowrap; }\n.label span { color: #0a8756; font-weight: 600; }\n.clock { font-size: 30px; font-weight: 800; line-height: 1.1; color: var(--ow-text); font-variant-numeric: tabular-nums; letter-spacing: 1px; white-space: nowrap; }\n.stats { display: flex; gap: 6px; margin-top: 2px; min-width: 0; }\n.chip { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 1px; background: var(--ow-chip); border-radius: 7px; padding: 4px 2px; box-shadow: 0 1px 4px rgba(120,90,20,.10); }\n.chip-label { font-size: 10px; color: var(--ow-sub); white-space: nowrap; }\n.chip-value { font-size: 13px; font-weight: 700; color: var(--ow-text); font-variant-numeric: tabular-nums; white-space: nowrap; }\n.chip-value i { font-style: normal; font-size: 9.5px; font-weight: 500; color: var(--ow-sub); margin-left: 1px; }\n.chip.money { flex: 1.35; }\n.chip.money .chip-value { font-size: 11.5px; letter-spacing: 0; }\nsvg { width: 74px; flex: none; align-self: flex-end; margin-right: 2px; }\n.widget[data-compact='true'] .label { font-size: 10.5px; }\n.widget[data-compact='true'] .clock { font-size: 24px; letter-spacing: .5px; }\n.widget[data-compact='true'] .stats { gap: 4px; margin-top: 1px; }\n.widget[data-compact='true'] .chip { padding: 2px 1px; border-radius: 6px; }\n.widget[data-compact='true'] .chip-label { font-size: 9px; }\n.widget[data-compact='true'] .chip-value { font-size: 11.5px; }\n.widget[data-compact='true'] .chip-value i { font-size: 8.5px; }\n.widget[data-compact='true'] svg { width: 52px; margin-right: 0; }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.offwork","name":"下班倒计时","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"offwork.widget","tag":"also-offwork","description":"距下班 HH:MM:SS，附周末/节日/年进度","defaultSize":"large","permissions":[],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-offwork",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "offwork.widget",
})

export default __Widget