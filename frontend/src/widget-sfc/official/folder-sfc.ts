/* Generated from folder.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"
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
    cell: compact ? 20 : tall ? 38 : 28,
  }
}

const __script = ({
  name: 'also-folder',
  state() {
    return {
      failed: {},
    }
  },
  computed: {
    editing() {
      return Boolean(this.config?.editing)
    },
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
    openFolder() {
      // 桌面编辑态下点击/拖拽图标属于管理操作，不弹查看层。
      if (this.editing) return
      const cardId = this.config?.cardId
      if (!cardId) return
      window.dispatchEvent(new CustomEvent('also-folder-open', {
        detail: { cardId },
      }))
    },
    onFolderItemDragStart(event, link) {
      if (!this.editing) return
      event.stopPropagation()
      const folderId = this.config?.cardId
      if (!folderId || !event.dataTransfer) return
      event.dataTransfer.setData('application/x-nav-folder-item', JSON.stringify({
        folderId,
        url: link.url,
        title: link.title,
        favicon: link.favicon,
      }))
      event.dataTransfer.effectAllowed = 'copyMove'
    },
    onFolderItemDragEnd(event) {
      event.stopPropagation()
    },
    onIconLoad(event, link) {
      if (event.target?.naturalWidth === 0) this.state.failed[link.url] = true
    },
    onIconError(link) { this.state.failed[link.url] = true },
  },
})
const __template = "with (__ctx) {\n    return __html`<div @click=${(__event) => { const $event = __event;  const __value = (openFolder); if (typeof __value === 'function') __value(__event); }} class=\"widget ${__class(({ 'widget--editing': editing }))}\"><div class=\"folder-grid ${__class((''))}\" style=\"${__style((gridStyle))}\">${(shown).map((link) => __html`<button type=\"button\" draggable=\"${(editing ? 'true' : 'false')}\" data-url=\"${(link.url)}\" data-title=\"${(link.title)}\" data-favicon=\"${(link.favicon ?? '')}\" title=\"${(editing ? `${link.title}（拖到桌面空白处可移出）` : link.title)}\" @dragstart=${(__event) => { const $event = __event;  const __value = (onFolderItemDragStart($event, link)); if (typeof __value === 'function') __value(__event); }} @dragend=${(__event) => { const $event = __event;  const __value = (onFolderItemDragEnd); if (typeof __value === 'function') __value(__event); }} class=\"folder-cell ${__class((''))}\">${(failed[link.url]) ? __html`<span class=\"letter ${__class((''))}\">${__interp((initial(link)))}</span>` : __html`<img src=\"${(iconSrc(link))}\" alt=\"\" loading=\"lazy\" @load=${(__event) => { const $event = __event;  const __value = (onIconLoad($event, link)); if (typeof __value === 'function') __value(__event); }} @error=${(__event) => { const $event = __event;  const __value = (onIconError(link)); if (typeof __value === 'function') __value(__event); }} class=\"icon ${__class((''))}\" />`}</button>`)}${(overflow) ? __html`<span class=\"folder-cell folder-cell--more ${__class((''))}\">+${__interp((overflow))}</span>` : nothing}${(links.length === 0) ? __html`<span class=\"empty ${__class((''))}\">空文件夹<br />拖图标进来</span>` : nothing}</div></div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; padding: 8px 6px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); cursor: pointer; }\n.widget--editing { cursor: grab; }\n.widget--editing:active { cursor: grabbing; }\n.folder-grid { flex: 1; min-height: 0; width: 100%; display: grid; gap: 2px; place-items: center; align-content: center; }\n.folder-cell { width: var(--folder-cell, 21px); height: var(--folder-cell, 21px); padding: 0; border: 0; border-radius: 26%; background: rgba(255,255,255,.85); box-shadow: 0 1px 4px rgba(15,23,42,.14); display: flex; align-items: center; justify-content: center; overflow: hidden; cursor: pointer; transition: transform .15s ease; }\n.folder-cell:hover { transform: scale(1.08); }\n.widget--editing .folder-cell { cursor: grab; }\n.widget--editing .folder-cell:active { cursor: grabbing; }\n.icon { width: 100%; height: 100%; object-fit: cover; }\n.letter { font-size: calc(var(--folder-cell, 21px) * .5); font-weight: 700; color: #027aff; line-height: 1; }\n.folder-cell--more { background: rgba(255,255,255,.32); color: #fff; font-size: 10px; font-weight: 700; text-shadow: 0 1px 3px rgba(0,0,0,.35); }\n.empty { grid-column: 1 / -1; font-size: 10.5px; line-height: 1.5; text-align: center; color: var(--widget-muted, var(--nav-text-3, rgba(255,255,255,.72))); }\n"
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