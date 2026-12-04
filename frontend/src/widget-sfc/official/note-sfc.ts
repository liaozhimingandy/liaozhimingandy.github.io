/* Generated from note.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"
import { createWidgetItemId } from '../../widgets/sdk.ts'

const __script = ({
  name: 'also-note',
  state() {
    return {
      notes: [],
      signature: '',
    }
  },
  onWidgetMount() {
    this.syncFromData()
  },
  onWidgetUpdate() {
    this.syncFromData()
  },
  methods: {
    syncFromData() {
      const sig = `${this.config?.cardId ?? ''}|${this.data?.updatedAt ?? ''}|${this.data?.notes?.length ?? 0}`
      if (sig === this.state.signature) return
      this.state.signature = sig
      this.state.notes = (this.data.notes ?? []).map((note) => ({ ...note }))
    },
    save() {
      this.emitUpdate({
        notes: this.state.notes.map((note) => ({ ...note })),
        updatedAt: Date.now(),
      })
    },
    addNote() {
      this.state.notes = [...this.state.notes, { id: createWidgetItemId('note'), text: '', createdAt: Date.now() }]
      this.save()
    },
    removeNote(id) {
      this.state.notes = this.state.notes.filter((note) => note.id !== id)
      this.save()
    },
    onInput(id, value) {
      const target = this.state.notes.find((note) => note.id === id)
      if (target) target.text = value
    },
    stopEvent(event) {
      event.stopPropagation()
    },
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"widget ${__class((''))}\"><div class=\"head ${__class((''))}\"><span>📝 备忘录</span><button type=\"button\" title=\"新增笔记\" @click=${(__event) => { const $event = __event;  const __value = (addNote); if (typeof __value === 'function') __value(__event); }} class=\"add ${__class((''))}\">＋</button></div><div class=\"list ${__class((''))}\">${(notes).map((note) => __html`<div class=\"row ${__class((''))}\"><textarea .value=${(note.text)} placeholder=\"写点什么…（失焦自动保存）\" @input=${(__event) => { const $event = __event;  const __value = (onInput(note.id, $event.target.value)); if (typeof __value === 'function') __value(__event); }} @blur=${(__event) => { const $event = __event;  const __value = (save); if (typeof __value === 'function') __value(__event); }} @pointerdown=${(__event) => { const $event = __event;  const __value = (stopEvent); if (typeof __value === 'function') __value(__event); }}></textarea><button type=\"button\" title=\"删除这条\" @click=${(__event) => { const $event = __event;  const __value = (removeNote(note.id)); if (typeof __value === 'function') __value(__event); }} class=\"del ${__class((''))}\">×</button></div>`)}${(notes.length === 0) ? __html`<div class=\"empty ${__class((''))}\">还没有笔记，点右上角 ＋ 添加</div>` : nothing}</div></div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }\n.head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }\nbutton { font: inherit; cursor: pointer; }\n.add { border: 0; background: var(--widget-button-bg, rgba(255,255,255,.3)); color: inherit; border-radius: 6px; width: 20px; height: 20px; line-height: 1; }\n.list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }\n.row { display: flex; align-items: flex-start; gap: 4px; border-bottom: 1px dashed rgba(120,130,145,.24); padding-bottom: 4px; }\ntextarea { flex: 1; min-height: 34px; resize: none; border: 0; outline: none; background: transparent; color: inherit; font: inherit; font-size: 12.5px; line-height: 1.5; }\ntextarea::placeholder { color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }\n.del { border: 0; background: transparent; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); font-size: 14px; padding: 0 2px; }\n.empty { font-size: 11px; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); padding: 12px 0; text-align: center; }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.note","name":"备忘录","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"note.widget","tag":"also-note","description":"多条笔记，本地保存","defaultSize":"medium","permissions":[],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-note",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "note.widget",
})

export default __Widget