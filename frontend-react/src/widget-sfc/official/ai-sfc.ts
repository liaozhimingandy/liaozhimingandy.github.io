/* Generated from ai.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"


const __script = ({
  name: 'also-ai',
  state() {
    return {
      tools: [
        { label: 'AI 写作', icon: '✍️', url: 'https://www.wps.cn/ai', color: '#e8484d' },
        { label: 'PPT 模板', icon: '📊', url: 'https://www.canva.cn/', color: '#00c4cc' },
        { label: '思维导图', icon: '🧠', url: 'https://naotu.baidu.com/', color: '#4e6ef2' },
        { label: 'PDF 工具', icon: '📄', url: 'https://smallpdf.com/cn', color: '#e34d59' },
      ],
    }
  },
  methods: {
    open(url) {
      void this.context?.router.open(url)
    },
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"widget ${__class((''))}\"><div class=\"head ${__class((''))}\">🤖 AI 工具箱</div><div class=\"grid ${__class((''))}\">${(tools).map((tool) => __html`<button type=\"button\" title=\"${(tool.label)}\" @click=${(__event) => { const $event = __event;  const __value = (open(tool.url)); if (typeof __value === 'function') __value(__event); }}><span class=\"icon ${__class((''))}\" style=\"${__style(({ background: tool.color }))}\">${__interp((tool.icon))}</span><span class=\"label ${__class((''))}\">${__interp((tool.label))}</span></button>`)}</div></div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }\n.head { font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }\n.grid { flex: 1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px; }\nbutton { display: flex; align-items: center; justify-content: center; gap: 5px; border: 1px solid var(--widget-border, rgba(255,255,255,.4)); border-radius: 10px; background: var(--widget-button-bg, rgba(255,255,255,.22)); cursor: pointer; font: inherit; font-size: 11px; color: inherit; }\nbutton:hover { background: var(--widget-button-hover, rgba(255,255,255,.42)); }\n.icon { width: 22px; height: 22px; border-radius: 7px; display: flex; align-items: center; justify-content: center; font-size: 12px; }\n.label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.ai","name":"AI 工具箱","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"ai.widget","tag":"also-ai","description":"写作/PPT/思维导图/PDF 快捷入口","defaultSize":"medium","permissions":["router"],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-ai",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "ai.widget",
})

export default __Widget