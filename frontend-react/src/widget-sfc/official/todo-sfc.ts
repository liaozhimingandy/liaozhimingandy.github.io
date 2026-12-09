/* Generated from todo.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"


const __script = ({
  name: 'todo-sfc',
  state() {
    return {
      items: [],
      draft: '',
      nextId: 1,
    }
  },
  computed: {
    remaining() {
      return this.state.items.filter((item) => !item.done).length
    },
    doneCount() {
      return this.state.items.filter((item) => item.done).length
    },
    visibleItems() {
      return this.state.items.filter((item) => !(this.props.hideCompleted && item.done))
    },
  },
  methods: {
    normalizeItems(items) {
      const source = Array.isArray(items) ? items : []
      return source
        .filter((item) => item && typeof item.text === 'string')
        .map((item, index) => ({
          id: typeof item.id === 'string' && item.id ? item.id : `todo-${index + 1}`,
          text: item.text,
          done: Boolean(item.done),
        }))
    },
    syncFromData() {
      this.state.items = this.normalizeItems(this.data.items)
      const maxId = this.state.items.reduce((max, item) => {
        const numeric = Number(String(item.id).replace(/^todo-/, ''))
        return Number.isFinite(numeric) ? Math.max(max, numeric) : max
      }, 0)
      this.state.nextId = maxId + 1
    },
    commit() {
      this.emitUpdate({ items: this.state.items.map((item) => ({ ...item })) })
    },
    add() {
      const text = String(this.state.draft || '').trim()
      if (!text) return
      this.state.items.push({
        id: `todo-${this.state.nextId}`,
        text,
        done: false,
      })
      this.state.nextId += 1
      this.state.draft = ''
      this.commit()
    },
    onInputKeydown(event) {
      if (event.key !== 'Enter') return
      event.preventDefault()
      this.add()
    },
    stopPointer(event) {
      event.stopPropagation()
    },
    toggle(id) {
      const target = this.state.items.find((item) => item.id === id)
      if (!target) return
      target.done = !target.done
      this.commit()
    },
    remove(id) {
      this.state.items = this.state.items.filter((item) => item.id !== id)
      this.commit()
    },
    clearDone() {
      this.state.items = this.state.items.filter((item) => !item.done)
      this.commit()
    },
  },
  onWidgetCreate() {
    this.syncFromData()
  },
  onWidgetUpdate(changes) {
    if (changes && changes.reason === 'data') this.syncFromData()
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"todo ${__class((''))}\"><div class=\"head ${__class((''))}\"><span class=\"summary ${__class((''))}\">${__interp((remaining))} 项待办</span>${(doneCount > 0) ? __html`<button @click=${(__event) => { const $event = __event;  const __value = (clearDone); if (typeof __value === 'function') __value(__event); }} class=\"clear ${__class((''))}\">清除完成</button>` : nothing}</div><div class=\"add ${__class((''))}\"><input type=\"text\" placeholder=\"添加待办事项\" .value=${(draft)} @input=${(__event) => { const $event = __event;  const __value = (draft = $event.target.value); if (typeof __value === 'function') __value(__event); }} @keydown=${(__event) => { const $event = __event;  const __value = (onInputKeydown($event)); if (typeof __value === 'function') __value(__event); }} @pointerdown=${(__event) => { const $event = __event;  const __value = (stopPointer($event)); if (typeof __value === 'function') __value(__event); }} class=\"input ${__class((''))}\" /><button @click=${(__event) => { const $event = __event;  const __value = (add); if (typeof __value === 'function') __value(__event); }} class=\"add-button ${__class((''))}\">添加</button></div>${(visibleItems.length > 0) ? __html`<ul class=\"list ${__class((''))}\">${(visibleItems).map((item) => __html`<li class=\"item ${__class(({ done: item.done }))}\"><input type=\"checkbox\" .checked=${(item.done)} @change=${(__event) => { const $event = __event;  const __value = (toggle(item.id)); if (typeof __value === 'function') __value(__event); }} @pointerdown=${(__event) => { const $event = __event;  const __value = (stopPointer($event)); if (typeof __value === 'function') __value(__event); }} class=\"check ${__class((''))}\" /><span class=\"text ${__class((''))}\">${__interp((item.text))}</span><button @click=${(__event) => { const $event = __event;  const __value = (remove(item.id)); if (typeof __value === 'function') __value(__event); }} title=\"删除\" class=\"remove ${__class((''))}\">×</button></li>`)}</ul>` : __html`<p class=\"empty ${__class((''))}\">暂无待办，先添加一条吧</p>`}</div>\n    `;\n}"
const __style = "\n:host {\n  display: block;\n  width: 100%;\n  height: 100%;\n  min-width: 0;\n  min-height: 0;\n  color: var(--widget-fg, var(--widget-text, #1f2937));\n  font-family: var(--widget-font, system-ui, -apple-system, \"Segoe UI\", sans-serif);\n  container-type: size;\n}\n\n.todo {\n  box-sizing: border-box;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  width: 100%;\n  height: 100%;\n  padding: 12px;\n  overflow: hidden;\n  background: var(--widget-bg, var(--widget-background, transparent));\n  border-radius: var(--widget-radius, 12px);\n}\n\n.head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  color: var(--widget-muted, #6b7280);\n  font-size: 12px;\n}\n\n.clear {\n  padding: 3px 7px;\n  color: var(--widget-muted, #6b7280);\n  font: inherit;\n  background: transparent;\n  border: 1px solid var(--widget-border, #e5e7eb);\n  border-radius: 6px;\n  cursor: pointer;\n}\n\n.add {\n  display: flex;\n  gap: 6px;\n}\n\n.input {\n  box-sizing: border-box;\n  min-width: 0;\n  flex: 1;\n  padding: 6px 8px;\n  color: inherit;\n  font: inherit;\n  font-size: 13px;\n  background: var(--widget-input-bg, var(--widget-surface, #fff));\n  border: 1px solid var(--widget-input-border, var(--widget-border, #e5e7eb));\n  border-radius: 7px;\n  outline: none;\n}\n\n.input:focus {\n  border-color: var(--widget-accent, #2563eb);\n}\n\n.add-button {\n  padding: 6px 10px;\n  color: #fff;\n  font: inherit;\n  font-size: 13px;\n  background: var(--widget-accent, #2563eb);\n  border: 0;\n  border-radius: 7px;\n  cursor: pointer;\n}\n\n.list {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-height: 0;\n  margin: 0;\n  padding: 0;\n  overflow: auto;\n  list-style: none;\n}\n\n.item {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  padding: 5px 6px;\n  border-radius: 6px;\n}\n\n.item:hover {\n  background: var(--widget-surface, rgba(0, 0, 0, 0.04));\n}\n\n.check {\n  flex: none;\n  accent-color: var(--widget-accent, #2563eb);\n}\n\n.text {\n  min-width: 0;\n  flex: 1;\n  overflow: hidden;\n  font-size: 13px;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.item.done .text {\n  color: var(--widget-muted, #9ca3af);\n  text-decoration: line-through;\n}\n\n.remove {\n  flex: none;\n  padding: 0 4px;\n  color: var(--widget-muted, #9ca3af);\n  font: inherit;\n  font-size: 16px;\n  line-height: 1;\n  background: transparent;\n  border: 0;\n  cursor: pointer;\n}\n\n.empty {\n  margin: 0;\n  color: var(--widget-muted, #9ca3af);\n  font-size: 12px;\n  text-align: center;\n}\n\n@container (max-width: 220px) {\n  .head,\n  .add-button {\n    display: none;\n  }\n}\n"
const __configDefaults = {"hideCompleted":false}
const __configSchema = {"hideCompleted":{"type":"boolean","label":"隐藏已完成","default":false}}
const __manifest = {"id":"also.todo","name":"待办清单","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"todo.widget","tag":"also-todo","description":"新增、勾选、删除任务","defaultSize":"medium","permissions":[],"configSchema":{"hideCompleted":{"type":"boolean","label":"隐藏已完成","default":false}},"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-todo",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "todo.widget",
})

export default __Widget