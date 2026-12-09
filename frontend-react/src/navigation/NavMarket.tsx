import { useEffect, useMemo, useState } from 'react'
import { AddRounded, CloseRounded, SearchRounded, LaunchRounded, RefreshRounded } from '@mui/icons-material'
import { fetchLinkStore, STORE_CATEGORIES, type StoreCategoryId, type StoreLink } from './linkStore'
import type { WidgetKind } from './types'

const BUILTIN: Array<{ kind: WidgetKind; label: string; desc: string; size: 'small' | 'medium' | 'large' }> = [
  { kind: 'weather', label: '天气', desc: '实时天气与预报', size: 'large' },
  { kind: 'offwork', label: '下班倒计时', desc: '距离下班还有多久', size: 'medium' },
  { kind: 'clock', label: '时钟', desc: '数字时钟', size: 'medium' },
  { kind: 'bigclock', label: '大时钟', desc: '翻页时钟', size: 'large' },
  { kind: 'note', label: '备忘录', desc: '快速记录', size: 'medium' },
  { kind: 'todo', label: '待办', desc: '任务清单', size: 'medium' },
  { kind: 'quote', label: '每日一言', desc: '一句好话', size: 'medium' },
  { kind: 'anniversary', label: '纪念日', desc: '重要日子倒数', size: 'medium' },
  { kind: 'hotsearch', label: '热搜', desc: '热门资讯', size: 'medium' },
  { kind: 'folder', label: '文件夹', desc: '把图标收纳起来', size: 'large' },
  { kind: 'numcn', label: '数字转中文', desc: '大写金额', size: 'medium' },
  { kind: 'ai', label: 'AI 助手', desc: '快捷 AI 入口', size: 'medium' },
]

interface Props {
  open: boolean
  onClose: () => void
  addLink: (url: string, title: string) => void
  addWidget: (kind: WidgetKind) => void
  addDock: (url: string, title: string) => void
  boardName: string
}

export function NavMarket({ open, onClose, addLink, addWidget, addDock, boardName }: Props) {
  const [tab, setTab] = useState<'online' | 'manual' | 'widget'>('online')
  const [links, setLinks] = useState<StoreLink[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<StoreCategoryId>('all')
  const [added, setAdded] = useState<Set<string>>(new Set())
  const [form, setForm] = useState({ url: '', name: '' })

  useEffect(() => {
    if (!open || tab !== 'online' || links.length) return
    setLoading(true); setError('')
    fetchLinkStore().then((items) => setLinks(items)).catch((e) => setError(e instanceof Error ? e.message : '加载失败')).finally(() => setLoading(false))
  }, [open, tab, links.length])

  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, onClose])

  const filtered = useMemo(() => links.filter((l) => {
    if (cat !== 'all' && l.category !== cat) return false
    const text = q.trim().toLowerCase()
    return !text || `${l.name} ${l.desc} ${l.url}`.toLowerCase().includes(text)
  }).slice(0, 90), [links, q, cat])

  if (!open) return null

  const addOnline = (l: StoreLink) => { addLink(l.url, l.name); setAdded(new Set(added).add(l.url)) }
  const submitManual = () => {
    const url = form.url.trim()
    if (!/^https?:\/\//i.test(url)) return
    addLink(url, form.name.trim() || new URL(url).hostname)
    setForm({ url: '', name: '' })
  }
  return (
    <div className="market-root" role="dialog" aria-modal="true" aria-label="组件市场">
      <div className="market-mask" onClick={onClose} />
      <aside className="market-panel" style={{ background: 'var(--nav-surface-high)', border: '1px solid var(--nav-outline)', color: 'var(--nav-text)' }}>
        <header className="market-head" style={{ paddingRight: 96 }}>
          <div className="market-tabs">
            {([['online', '在线添加'], ['manual', '手动添加'], ['widget', '添加组件']] as const).map(([id, label]) => (
              <button key={id} className={`market-tab${tab === id ? ' market-tab--active' : ''}`} type="button" onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, color: 'var(--nav-text-2)' }}>添加到「{boardName}」</span>
            <button className="market-tab" type="button" aria-label="关闭" onClick={onClose} style={{ width: 32, height: 32, padding: 0, display: 'grid', placeItems: 'center' }}><CloseRounded sx={{ fontSize: 18 }} /></button>
          </div>
        </header>
        <div className="market-pane">
          {tab === 'online' && (
            <>
              <div className="store-search" style={{ background: 'var(--nav-surface)', borderColor: 'var(--nav-outline)' }}>
                <SearchRounded sx={{ fontSize: 17, color: 'var(--nav-text-3)' }} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索网址、应用、工具" style={{ color: 'var(--nav-text)' }} autoFocus />
              </div>
              <div className="store-chips">
                {STORE_CATEGORIES.map((c) => (
                  <button key={c.id} className={`store-chip${cat === c.id ? ' store-chip--active' : ''}`} type="button" onClick={() => setCat(c.id)}>{c.label}</button>
                ))}
              </div>
              <div className="market-scroll">
                {loading && <div className="store-state">正在加载在线标签…</div>}
                {!!error && <div className="store-state store-state--error">{error}<button className="store-retry" type="button" onClick={() => { setLinks([]); setError('') }}><RefreshRounded sx={{ fontSize: 13 }} /> 重试</button></div>}
                {!loading && !error && (
                  <div className="store-grid">
                    {filtered.map((l) => (
                      <div key={`${l.id}-${l.url}`} className="store-card" style={{ background: 'var(--nav-surface)', borderColor: 'var(--nav-outline)' }}>
                        <div className="store-card__icon" style={{ background: 'var(--nav-surface-highest)' }}>{l.icon ? <img src={l.icon} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} /> : l.name.slice(0, 1)}</div>
                        <div className="store-card__meta">
                          <div className="store-card__name" style={{ color: 'var(--nav-text)' }}>{l.name}</div>
                          <div className="store-card__desc" style={{ color: 'var(--nav-text-3)' }}>{l.desc || l.url}</div>
                        </div>
                        <div className="store-card__ops">
                          <button className="store-card__open" type="button" title="打开" onClick={() => window.open(l.url, '_blank', 'noopener')}><LaunchRounded sx={{ fontSize: 13 }} /></button>
                          <button className="store-card__add" type="button" disabled={added.has(l.url)} onClick={() => addOnline(l)}>{added.has(l.url) ? '已添加' : '添加'}</button>
                          <button className="store-card__open" type="button" title="加入 Dock" onClick={() => addDock(l.url, l.name)}><AddRounded sx={{ fontSize: 13 }} /></button>
                        </div>
                      </div>
                    ))}
                    {!filtered.length && <div className="store-state" style={{ gridColumn: '1/-1' }}>没有匹配的在线标签</div>}
                  </div>
                )}
              </div>
            </>
          )}
          {tab === 'manual' && (
            <div className="manual-form">
              <div className="manual-field"><label>网址</label><div className="manual-input-wrap"><input value={form.url} placeholder="https://example.com" onChange={(e) => setForm({ ...form, url: e.target.value })} autoFocus /></div></div>
              <div className="manual-field"><label>名称</label><div className="manual-input-wrap"><input value={form.name} placeholder="显示名称（留空取域名）" onChange={(e) => setForm({ ...form, name: e.target.value })} /></div></div>
              <div className="manual-hint-line">图标会由服务端自动抓取；添加后仍可拖动排序、放入文件夹或常驻 Dock。</div>
              <div className="manual-actions">
                <button className="manual-save" type="button" onClick={submitManual}>添加到画布</button>
                <button className="manual-save manual-save--ghost" type="button" onClick={() => { if (/^https?:\/\//i.test(form.url)) { addLink(form.url, form.name || new URL(form.url).hostname); setForm({ url: '', name: '' }) } }}>保存并继续</button>
              </div>
            </div>
          )}
          {tab === 'widget' && (
            <div className="market-scroll">
              <div className="widget-grid">
                {BUILTIN.map((w) => (
                  <div key={w.kind} className="widget-card" style={{ background: 'var(--nav-surface)', borderColor: 'var(--nav-outline)' }}>
                    <div style={{ height: 110, borderRadius: 12, background: 'linear-gradient(135deg, rgba(2,122,255,.14), rgba(2,122,255,.03))', display: 'grid', placeItems: 'center', fontSize: 34, color: 'var(--nav-primary)' }}>{w.kind === 'weather' ? '☀' : w.kind === 'note' ? '✎' : w.kind === 'todo' ? '☑' : '✦'}</div>
                    <div className="widget-card__title" style={{ color: 'var(--nav-text)' }}>{w.label}</div>
                    <div className="widget-card__desc" style={{ color: 'var(--nav-text-3)' }}>{w.desc}</div>
                    <div className="widget-card__foot">
                      <span style={{ fontSize: 11, color: 'var(--nav-text-3)' }}>{w.size} · 内置</span>
                      <button className="widget-card__add" type="button" onClick={() => { addWidget(w.kind); onClose() }}>添加</button>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 14, padding: 14, borderRadius: 14, background: 'var(--nav-surface)', fontSize: 12, color: 'var(--nav-text-2)' }}>
                更多社区小组件可在 <a href="/widget-studio/" style={{ color: 'var(--nav-primary)' }}>Widget Studio</a> 中浏览和管理。React 端已内置天气、时钟、待办、备忘录、文件夹等组件。
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
