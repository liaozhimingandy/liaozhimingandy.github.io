/* Generated from hotsearch.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"


const __script = ({
  name: 'also-hotsearch',
  state() {
    return {
      platform: 'weibo',
      items: [],
      loading: false,
      error: '',
      signature: '',
      platforms: [
        { id: 'weibo', label: '微博' },
        { id: 'zhihu', label: '知乎' },
        { id: 'bilibili', label: 'B站' },
        { id: 'baidu', label: '百度' },
      ],
    }
  },
  computed: {
    platformLabel() {
      return this.state.platforms.find((p) => p.id === this.state.platform)?.label ?? '微博'
    },
  },
  onWidgetMount() { this.syncFromData() },
  onWidgetUpdate() { this.syncFromData() },
  methods: {
    syncFromData() {
      const sig = `${this.config?.cardId ?? ''}|${this.data?.platform ?? 'weibo'}|${this.data?.cached?.fetchedAt ?? 0}`
      if (sig === this.state.signature) return
      this.state.signature = sig
      this.state.platform = this.data.platform ?? 'weibo'
      if (this.data?.cached?.items?.length) this.state.items = this.data.cached.items.map((item) => ({ ...item }))
      if (!this.state.items.length) void this.refresh()
    },
    async fetchHot(platform) {
      const context = this.context
      if (!context) return []
      const TYPE = { weibo: 'wbHot', zhihu: 'zhihuHot', bilibili: 'bili', baidu: 'baiduHot' }
      const endpoints = [
        `https://api.vvhan.com/api/hotlist?type=${TYPE[platform]}`,
        'https://api.vvhan.com/api/hotlist/all',
      ]
      for (const url of endpoints) {
        try {
          const res = await context.http.get(url)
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
    },
    async refresh() {
      const context = this.context
      if (!context || this.state.loading) return
      this.state.loading = true
      this.state.error = ''
      try {
        const items = await this.fetchHot(this.state.platform)
        if (!items.length) throw new Error('热榜数据源暂不可用')
        this.state.items = items
        await context.storage.set(`cache:${this.state.platform}`, { items, fetchedAt: Date.now() })
        this.emitUpdate({
          platform: this.state.platform,
          cached: { items, fetchedAt: Date.now() },
        })
      } catch (error) {
        this.state.error = error instanceof Error ? error.message : '获取失败'
      } finally {
        this.state.loading = false
      }
    },
    async switchPlatform(platform) {
      if (platform === this.state.platform) return
      this.state.platform = platform
      this.state.items = []
      this.emitUpdate({ platform })
      await this.refresh()
    },
    open(item) {
      if (item.url) void this.context?.router.open(item.url)
    },
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"widget ${__class((''))}\"><div class=\"head ${__class((''))}\"><span>🔥 ${__interp((platformLabel))}热搜</span><button type=\"button\" title=\"刷新\" .disabled=${(loading)} @click=${(__event) => { const $event = __event;  const __value = (refresh); if (typeof __value === 'function') __value(__event); }} class=\"refresh ${__class((''))}\">↻</button></div><div class=\"platforms ${__class((''))}\">${(platforms).map((item) => __html`<button type=\"button\" @click=${(__event) => { const $event = __event;  const __value = (switchPlatform(item.id)); if (typeof __value === 'function') __value(__event); }} class=\"${__class(({ active: platform === item.id }))}\">${__interp((item.label))}</button>`)}</div><div class=\"list ${__class((''))}\">${(items.slice(0, 8)).map((item, index) => __html`<div @click=${(__event) => { const $event = __event;  const __value = (open(item)); if (typeof __value === 'function') __value(__event); }} class=\"${__class((item.url ? 'row link' : 'row'))}\"><span class=\"${__class((index < 3 ? 'rank top' : 'rank'))}\">${__interp((index + 1))}</span><span class=\"title ${__class((''))}\">${__interp((item.title))}</span>${(item.hot) ? __html`<span class=\"value ${__class((''))}\">${__interp((item.hot))}</span>` : nothing}</div>`)}${(!items.length && !loading) ? __html`<div class=\"empty ${__class((''))}\">${__interp((error || '暂无热搜数据'))}</div>` : nothing}${(loading) ? __html`<div class=\"empty ${__class((''))}\">加载中…</div>` : nothing}</div></div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; padding: 10px 14px; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }\n.head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); margin-bottom: 4px; }\nbutton { font: inherit; cursor: pointer; }\n.refresh { border: 0; background: none; color: inherit; display: flex; padding: 2px; }\n.platforms { display: flex; gap: 4px; margin-bottom: 5px; flex-wrap: wrap; }\n.platforms button { border: 1px solid var(--widget-border, rgba(255,255,255,.4)); background: var(--widget-button-bg, rgba(255,255,255,.14)); border-radius: 999px; padding: 2px 8px; font-size: 10.5px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }\n.platforms button.active { background: var(--widget-accent, var(--md-sys-color-primary, #0061a4)); color: #fff; border-color: transparent; }\n.list { flex: 1; overflow: auto; }\n.row { display: flex; align-items: center; gap: 8px; padding: 3px 0; font-size: 12px; }\n.row.link { cursor: pointer; }\n.row.link:hover .title { text-decoration: underline; }\n.rank { width: 16px; flex: none; text-align: center; font-weight: 700; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); font-variant-numeric: tabular-nums; }\n.rank.top { color: #e34d59; }\n.title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.value { font-size: 10px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); flex: none; }\n.empty { padding: 16px 0; text-align: center; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.hotsearch","name":"热搜榜","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"hotsearch.widget","tag":"also-hotsearch","description":"微博/知乎/B站/百度多平台","defaultSize":"large","permissions":["http","storage"],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-hotsearch",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "hotsearch.widget",
})

export default __Widget