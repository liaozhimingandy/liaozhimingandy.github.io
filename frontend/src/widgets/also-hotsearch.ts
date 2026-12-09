/** also-hotsearch：多平台热搜（Lit），HTTP / 缓存 / 跳转全部走 WidgetContext。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { emitWidgetUpdate, widgetData, defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'

export type HotPlatform = 'weibo' | 'zhihu' | 'bilibili' | 'baidu'
export interface HotItem { title: string; url?: string; hot?: string }
export interface HotData {
  platform?: HotPlatform
  cached?: { items: HotItem[]; fetchedAt: number }
}
type Config = WidgetCardConfig<HotData>

const PLATFORMS: Array<{ id: HotPlatform; label: string }> = [
  { id: 'weibo', label: '微博' },
  { id: 'zhihu', label: '知乎' },
  { id: 'bilibili', label: 'B站' },
  { id: 'baidu', label: '百度' },
]
const TYPE: Record<HotPlatform, string> = { weibo: 'wbHot', zhihu: 'zhihuHot', bilibili: 'bili', baidu: 'baiduHot' }

async function fetchHot(context: WidgetContext, platform: HotPlatform): Promise<HotItem[]> {
  const endpoints = [
    `https://api.vvhan.com/api/hotlist?type=${TYPE[platform]}`,
    'https://api.vvhan.com/api/hotlist/all',
  ]
  for (const url of endpoints) {
    try {
      const res = await context.http.get<{ success?: boolean; data?: Array<{ title?: string; name?: string; url?: string; hot?: string | number; hotValue?: string | number }> }>(url)
      if (!res.success || !Array.isArray(res.data)) continue
      const items = res.data.map((d) => ({
        title: (d.title || d.name || '').trim(),
        url: d.url || '',
        hot: d.hot != null ? String(d.hot) : d.hotValue != null ? String(d.hotValue) : '',
      })).filter((d) => d.title).slice(0, 20)
      if (items.length) return items
    } catch { /* 下一个端点 */ }
  }
  return []
}

export class AlsoHotSearch extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: Config
  private platform: HotPlatform = 'weibo'
  private items: HotItem[] = []
  private loading = false
  private error = ''
  private signature = ''

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; padding: 10px 14px; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }
    .head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); margin-bottom: 4px; }
    button { font: inherit; cursor: pointer; }
    .refresh { border: 0; background: none; color: inherit; display: flex; padding: 2px; }
    .platforms { display: flex; gap: 4px; margin-bottom: 5px; flex-wrap: wrap; }
    .platforms button { border: 1px solid var(--widget-border, rgba(255,255,255,.4)); background: var(--widget-button-bg, rgba(255,255,255,.14)); border-radius: 999px; padding: 2px 8px; font-size: 10.5px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }
    .platforms button.active { background: var(--widget-accent, var(--md-sys-color-primary, #0061a4)); color: #fff; border-color: transparent; }
    .list { flex: 1; overflow: auto; }
    .row { display: flex; align-items: center; gap: 8px; padding: 3px 0; font-size: 12px; }
    .row.link { cursor: pointer; }
    .row.link:hover .title { text-decoration: underline; }
    .rank { width: 16px; flex: none; text-align: center; font-weight: 700; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); font-variant-numeric: tabular-nums; }
    .rank.top { color: #e34d59; }
    .title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .value { font-size: 10px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); flex: none; }
    .empty { padding: 16px 0; text-align: center; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }
  `

  protected override updated(): void {
    const data = widgetData(this.config)
    const sig = `${this.config?.cardId ?? ''}|${data.platform ?? 'weibo'}|${data.cached?.fetchedAt ?? 0}`
    if (sig === this.signature) return
    this.signature = sig
    this.platform = data.platform ?? 'weibo'
    if (data.cached?.items?.length) this.items = data.cached.items.map((i) => ({ ...i }))
    this.requestUpdate()
    if (!this.items.length) void this.refresh()
  }

  private async refresh(): Promise<void> {
    const context = this.context
    if (!context || this.loading) return
    this.loading = true
    this.error = ''
    this.requestUpdate()
    try {
      const items = await fetchHot(context, this.platform)
      if (!items.length) throw new Error('热榜数据源暂不可用')
      this.items = items
      await context.storage.set(`cache:${this.platform}`, { items, fetchedAt: Date.now() })
      emitWidgetUpdate<HotData>(this, this.config, {
        platform: this.platform,
        cached: { items, fetchedAt: Date.now() },
      })
    } catch (error) {
      this.error = error instanceof Error ? error.message : '获取失败'
    } finally {
      this.loading = false
      this.requestUpdate()
    }
  }

  private async switchPlatform(platform: HotPlatform): Promise<void> {
    if (platform === this.platform) return
    this.platform = platform
    this.items = []
    emitWidgetUpdate<HotData>(this, this.config, { platform })
    await this.refresh()
  }

  private open(item: HotItem): void {
    if (item.url) void this.context?.router.open(item.url)
  }

  protected override render() {
    const label = PLATFORMS.find((p) => p.id === this.platform)?.label ?? '微博'
    return html`
      <div class="widget">
        <div class="head"><span>🔥 ${label}热搜</span><button class="refresh" type="button" title="刷新" ?disabled=${this.loading} @click=${this.refresh}>↻</button></div>
        <div class="platforms">
          ${PLATFORMS.map((p) => html`
            <button type="button" class=${this.platform === p.id ? 'active' : ''} @click=${() => this.switchPlatform(p.id)}>${p.label}</button>
          `)}
        </div>
        <div class="list">
          ${this.items.slice(0, 8).map((item, i) => html`
            <div class=${item.url ? 'row link' : 'row'} @click=${() => this.open(item)}>
              <span class=${i < 3 ? 'rank top' : 'rank'}>${i + 1}</span>
              <span class="title">${item.title}</span>
              ${item.hot ? html`<span class="value">${item.hot}</span>` : ''}
            </div>
          `)}
          ${!this.items.length && !this.loading ? html`<div class="empty">${this.error || '暂无热搜数据'}</div>` : ''}
          ${this.loading ? html`<div class="empty">加载中…</div>` : ''}
        </div>
      </div>
    `
  }
}

defineWidget('also-hotsearch', AlsoHotSearch, officialWidgetManifest('hotsearch'))
declare global { interface HTMLElementTagNameMap { 'also-hotsearch': AlsoHotSearch } }
