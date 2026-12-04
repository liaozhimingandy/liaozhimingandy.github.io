/** also-folder：文件夹图标方阵（Lit）。图标拖出仍使用既有 application/x-nav-folder-item 协议。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { widgetData, defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'
import { withUtmSource } from '../navigation/metadata.ts'

export interface FolderLink { title: string; url: string; favicon?: string }
export interface FolderData { links?: FolderLink[] }
type Config = WidgetCardConfig<FolderData>

function hostnameOf(url: string): string {
  try { return new URL(url).hostname } catch { return url }
}

function initialOf(link: FolderLink): string {
  const text = (link.title || hostnameOf(link.url)).trim()
  return /^\d/.test(text) ? text.slice(0, 2) : (text.match(/[\u4e00-\u9fa5]/)?.[0] ?? text.slice(0, 1).toUpperCase())
}

export class AlsoFolder extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: Config
  private failures = new Set<string>()

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 12px 10px 8px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }
    .folder-grid { flex: 1; min-height: 0; width: 100%; display: grid; gap: 4px; place-items: center; align-content: center; }
    .folder-cell { width: var(--folder-cell, 21px); height: var(--folder-cell, 21px); padding: 0; border: 0; border-radius: 26%; background: rgba(255,255,255,.85); box-shadow: 0 1px 4px rgba(15,23,42,.14); display: flex; align-items: center; justify-content: center; overflow: hidden; cursor: pointer; transition: transform .15s ease; }
    .folder-cell:hover { transform: scale(1.08); }
    .folder-cell.dragging { opacity: .35; }
    .icon { width: 100%; height: 100%; object-fit: cover; }
    .letter { font-size: calc(var(--folder-cell, 21px) * .5); font-weight: 700; color: #027aff; line-height: 1; }
    .folder-cell--more { background: rgba(255,255,255,.32); color: #fff; font-size: 10px; font-weight: 700; text-shadow: 0 1px 3px rgba(0,0,0,.35); }
    .empty { grid-column: 1 / -1; font-size: 10.5px; line-height: 1.5; text-align: center; color: var(--widget-muted, var(--nav-text-3, rgba(255,255,255,.72))); }
    .folder-name { flex: none; max-width: 100%; font-size: 11.5px; font-weight: 600; line-height: 1.2; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: 0 1px 4px rgba(0,0,0,.45); }
  `

  private layout(): { cols: number; rows: number; cell: number } {
    const w = this.config?.w ?? 1
    const h = this.config?.h ?? 1
    const compact = w <= 1 && h <= 1
    const tall = h >= 2
    return {
      cols: compact ? 2 : tall ? 3 : Math.max(2, Math.min(4, w * 2)),
      rows: compact ? 2 : tall ? 3 : 2,
      cell: compact ? 17 : tall ? 34 : 21,
    }
  }

  private iconSrc(link: FolderLink): string {
    if (link.favicon) return link.favicon
    return `https://icons.duckduckgo.com/ip3/${encodeURIComponent(hostnameOf(link.url))}.ico`
  }

  private onDragStart(e: DragEvent, link: FolderLink): void {
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement | null)?.classList.add('dragging')
    e.dataTransfer?.setData('application/x-nav-folder-item', JSON.stringify({
      folderId: this.config?.cardId,
      url: link.url,
      title: link.title,
      favicon: link.favicon,
    }))
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
  }

  private open(link: FolderLink): void {
    void this.context?.router.open(withUtmSource(link.url))
  }

  protected override render() {
    const data = widgetData(this.config)
    const links = data.links ?? []
    const { cols, rows, cell } = this.layout()
    const capacity = cols * rows
    const shown = links.slice(0, capacity)
    const overflow = Math.max(0, links.length - capacity)
    return html`
      <div class="widget">
        <div class="folder-grid" style="grid-template-columns:repeat(${cols},1fr);--folder-cell:${cell}px">
          ${shown.map((link) => html`
            <button
              class="folder-cell"
              type="button"
              title=${this.config?.editing ? '拖拽可放回画布；点击打开' : `${link.title}（拖拽可放回画布）`}
              draggable="true"
              @dragstart=${(e: DragEvent) => this.onDragStart(e, link)}
              @dragend=${(e: DragEvent) => (e.currentTarget as HTMLElement | null)?.classList.remove('dragging')}
              @click=${() => this.open(link)}
            >
              ${this.failures.has(link.url)
                ? html`<span class="letter">${initialOf(link)}</span>`
                : html`<img class="icon" src=${this.iconSrc(link)} alt="" loading="lazy" @load=${(e: Event) => { if ((e.target as HTMLImageElement).naturalWidth === 0) this.failures.add(link.url) }} @error=${() => { this.failures.add(link.url); this.requestUpdate() }} />`}
            </button>
          `)}
          ${overflow ? html`<span class="folder-cell folder-cell--more">+${overflow}</span>` : ''}
          ${links.length === 0 ? html`<span class="empty">空文件夹<br />拖图标进来</span>` : ''}
        </div>
        <div class="folder-name">${this.config?.title || '文件夹'}</div>
      </div>
    `
  }
}

defineWidget('also-folder', AlsoFolder, officialWidgetManifest('folder'))
declare global { interface HTMLElementTagNameMap { 'also-folder': AlsoFolder } }
