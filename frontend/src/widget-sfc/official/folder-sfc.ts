/* Generated from folder.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"
import { withUtmSource } from '../../navigation/metadata.ts'

function hostnameOf(url) {
  try { return new URL(url).hostname } catch { return url }
}

function initialOf(link) {
  const text = (link.title || hostnameOf(link.url)).trim()
  return /^\d/.test(text) ? text.slice(0, 2) : (text.match(/[\u4e00-\u9fa5]/)?.[0] ?? text.slice(0, 1).toUpperCase())
}

function folderLayout(w = 1, h = 1) {
  const compact = w <= 1 && h <= 1
  const tall = h >= 2
  return {
    cols: compact ? 2 : tall ? 3 : Math.max(2, Math.min(4, w * 2)),
    rows: compact ? 2 : tall ? 3 : 2,
    cell: compact ? 17 : tall ? 34 : 21,
  }
}

const __script = ({
  name: 'also-folder',
  state() {
    return {
      dragging: '',
      failed: {},
    }
  },
  computed: {
    links() {
      return this.data.links ?? []
    },
    gridStyle() {
      const layout = folderLayout(this.layout?.columns ?? 1, this.layout?.rows ?? 1)
      return `grid-template-columns:repeat(${layout.cols},1fr);--folder-cell:${layout.cell}px`
    },
    capacity() {
      const layout = folderLayout(this.layout?.columns ?? 1, this.layout?.rows ?? 1)
      return layout.cols * layout.rows
    },
    shown() {
      const links = this.data.links ?? []
      return links.slice(0, this.capacity)
    },
    overflow() {
      const links = this.data.links ?? []
      return Math.max(0, links.length - this.capacity)
    },
  },
  methods: {
    initial(link) { return initialOf(link) },
    iconSrc(link) {
      if (link.favicon) return link.favicon
      return `https://icons.duckduckgo.com/ip3/${encodeURIComponent(hostnameOf(link.url))}.ico`
    },
    onDragStart(event, link) {
      event.stopPropagation()
      this.state.dragging = link.url
      event.dataTransfer?.setData('application/x-nav-folder-item', JSON.stringify({
        folderId: this.config?.cardId,
        url: link.url,
        title: link.title,
        favicon: link.favicon,
      }))
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy'
    },
    onDragEnd() { this.state.dragging = '' },
    onIconLoad(event, link) {
      if (event.target?.naturalWidth === 0) this.state.failed[link.url] = true
    },
    onIconError(link) { this.state.failed[link.url] = true },
    open(link) { void this.context?.router.open(withUtmSource(link.url)) },
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"widget ${__class((''))}\"><div class=\"folder-grid ${__class((''))}\" style=\"${__style((gridStyle))}\">${(shown).map((link) => __html`<button type=\"button\" title=\"${(editing ? '拖拽可放回画布；点击打开' : link.title + '（拖拽可放回画布）')}\" draggable=\"true\" @dragstart=${(__event) => { const $event = __event;  const __value = (onDragStart($event, link)); if (typeof __value === 'function') __value(__event); }} @dragend=${(__event) => { const $event = __event;  const __value = (onDragEnd); if (typeof __value === 'function') __value(__event); }} @click=${(__event) => { const $event = __event;  const __value = (open(link)); if (typeof __value === 'function') __value(__event); }} class=\"folder-cell ${__class(({ dragging: dragging === link.url }))}\">${(failed[link.url]) ? __html`<span class=\"letter ${__class((''))}\">${__interp((initial(link)))}</span>` : __html`<img src=\"${(iconSrc(link))}\" alt=\"\" loading=\"lazy\" @load=${(__event) => { const $event = __event;  const __value = (onIconLoad($event, link)); if (typeof __value === 'function') __value(__event); }} @error=${(__event) => { const $event = __event;  const __value = (onIconError(link)); if (typeof __value === 'function') __value(__event); }} class=\"icon ${__class((''))}\" />`}</button>`)}${(overflow) ? __html`<span class=\"folder-cell folder-cell--more ${__class((''))}\">+${__interp((overflow))}</span>` : nothing}${(links.length === 0) ? __html`<span class=\"empty ${__class((''))}\">空文件夹<br />拖图标进来</span>` : nothing}</div><div class=\"folder-name ${__class((''))}\">${__interp((title || '文件夹'))}</div></div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 12px 10px 8px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }\n.folder-grid { flex: 1; min-height: 0; width: 100%; display: grid; gap: 4px; place-items: center; align-content: center; }\n.folder-cell { width: var(--folder-cell, 21px); height: var(--folder-cell, 21px); padding: 0; border: 0; border-radius: 26%; background: rgba(255,255,255,.85); box-shadow: 0 1px 4px rgba(15,23,42,.14); display: flex; align-items: center; justify-content: center; overflow: hidden; cursor: pointer; transition: transform .15s ease; }\n.folder-cell:hover { transform: scale(1.08); }\n.folder-cell.dragging { opacity: .35; }\n.icon { width: 100%; height: 100%; object-fit: cover; }\n.letter { font-size: calc(var(--folder-cell, 21px) * .5); font-weight: 700; color: #027aff; line-height: 1; }\n.folder-cell--more { background: rgba(255,255,255,.32); color: #fff; font-size: 10px; font-weight: 700; text-shadow: 0 1px 3px rgba(0,0,0,.35); }\n.empty { grid-column: 1 / -1; font-size: 10.5px; line-height: 1.5; text-align: center; color: var(--widget-muted, var(--nav-text-3, rgba(255,255,255,.72))); }\n.folder-name { flex: none; max-width: 100%; font-size: 11.5px; font-weight: 600; line-height: 1.2; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: 0 1px 4px rgba(0,0,0,.45); }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.folder","name":"文件夹","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"folder.widget","tag":"also-folder","description":"收纳多个网址","defaultSize":"medium","permissions":["router"],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-folder",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "folder.widget",
})

export default __Widget