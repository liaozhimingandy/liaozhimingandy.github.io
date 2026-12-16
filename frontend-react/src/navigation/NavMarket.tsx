import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AddRounded,
  CheckCircleRounded,
  ErrorOutlineRounded,
  LinkRounded,
  SearchRounded,
  UploadRounded,
} from '@mui/icons-material'
import { fetchLinkStore, STORE_CATEGORIES, type StoreCategoryId, type StoreLink } from './linkStore'
import { withSourceTag } from '@/core/services/portal/sourceTag'
import { LitWidgetHost } from './LitWidgetHost'
import { DESK_CELL_MAX, DESK_GAP, DESK_ROW_HEIGHT } from './layout'
import type { LinkCardData } from './types'
import {
  SIZE_TO_GRID,
  WIDGET_DESCRIPTORS,
  WIDGET_GROUPS,
  initialWidgetData,
  type NavCard,
  type WidgetKind,
} from './types'

const TABS: Array<{ id: 'online' | 'manual' | 'widgets'; label: string }> = [
  { id: 'online', label: '在线添加' },
  { id: 'manual', label: '手动添加' },
  { id: 'widgets', label: '添加小组件' },
]

const BG_COLORS = ['', '#ffffff', '#2f7bff', '#f5c542', '#f04a44', '#6b6f76', '#3aa257', '#2ab6c9', '#a98457', '#33363d', '#0066d6']

const PREVIEW_BG: Record<WidgetKind, string> = {
  clock: 'linear-gradient(135deg, #1e293b, #0f172a)',
  bigclock: 'linear-gradient(135deg, #26272c, #17181c)',
  numcn: 'linear-gradient(135deg, #23242a, #1b1c21)',
  weather: 'linear-gradient(135deg, #dbeafe, #ede9fe)',
  hotsearch: 'linear-gradient(135deg, #0f172a, #1e3a8a)',
  note: 'linear-gradient(135deg, #3f3a25, #1f1c12)',
  todo: 'linear-gradient(135deg, #1d3a2a, #12231a)',
  ai: 'linear-gradient(135deg, #27264a, #17162f)',
  folder: 'linear-gradient(135deg, #273244, #18202c)',
  anniversary: 'linear-gradient(135deg, #3d2330, #24141c)',
  quote: 'linear-gradient(135deg, #302547, #1c1730)',
  offwork: 'linear-gradient(135deg, #40331b, #241c0f)',
}

interface ManualForm {
  url: string
  name: string
  desc: string
  textIcon: string
  picIcon: string
  tag: string
  iconBg: string
}

const EMPTY_FORM: ManualForm = { url: '', name: '', desc: '', textIcon: '', picIcon: '', tag: '', iconBg: '' }

interface Props {
  open: boolean
  onClose: () => void
  onMinimize?: () => void
  addLink: (url: string, title: string, favicon?: string, meta?: Partial<LinkCardData>) => void
  addWidget: (kind: WidgetKind) => void
  addDock: (url: string, title: string) => void
  existingUrls?: string[]
  tags?: string[]
}

function normalizeUrl(value: string): string | null {
  const text = value.trim()
  if (!/^https?:\/\//i.test(text)) return null
  try {
    const url = new URL(text)
    return url.toString()
  } catch {
    return null
  }
}

function hostnameOf(value: string): string {
  try { return new URL(value).hostname } catch { return '' }
}

function previewCard(kind: WidgetKind, label: string): NavCard {
  const descriptor = WIDGET_DESCRIPTORS.find((d) => d.kind === kind)
  const size = descriptor?.defaultSize ?? 'medium'
  const grid = SIZE_TO_GRID[size]
  return {
    id: `__market_preview__${kind}`,
    kind: 'widget',
    widget: kind,
    title: label,
    w: grid.w,
    h: grid.h,
    size,
    data: initialWidgetData(kind),
  }
}

function previewBoxStyle(kind: WidgetKind): React.CSSProperties {
  const size = WIDGET_DESCRIPTORS.find((d) => d.kind === kind)?.defaultSize ?? 'medium'
  const grid = SIZE_TO_GRID[size]
  const width = grid.w * DESK_CELL_MAX + (grid.w - 1) * DESK_GAP
  const height = grid.h * DESK_ROW_HEIGHT + (grid.h - 1) * DESK_GAP
  const scale = Math.min(0.92, 122 / height, 380 / width)
  return { width, height, transform: `scale(${scale})` }
}

export function NavMarket({ open, onClose, onMinimize, addLink, addWidget, addDock, existingUrls = [], tags = [] }: Props) {
  const [tab, setTab] = useState<'online' | 'manual' | 'widgets'>('online')
  const [zoomed, setZoomed] = useState(false)
  const [links, setLinks] = useState<StoreLink[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<StoreCategoryId>('all')
  const [justAdded, setJustAdded] = useState<Set<string>>(new Set())
  const [form, setForm] = useState<ManualForm>(EMPTY_FORM)
  const [moreOpen, setMoreOpen] = useState(false)
  const [probing, setProbing] = useState(false)
  const [hint, setHint] = useState('')
  const [widgetQuery, setWidgetQuery] = useState('')
  const iconInput = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!open || tab !== 'online' || links.length) return
    setLoading(true)
    setError('')
    fetchLinkStore().then(setLinks).catch((e) => setError(e instanceof Error ? e.message : '在线标签加载失败')).finally(() => setLoading(false))
  }, [open, tab, links.length])

  useEffect(() => {
    if (!open) return
    setHint('')
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const existing = useMemo(() => new Set(existingUrls), [existingUrls])
  const isAdded = (url: string) => existing.has(url) || justAdded.has(url)
  const filtered = useMemo(() => links.filter((l) => {
    if (category !== 'all' && l.category !== category) return false
    const text = query.trim().toLowerCase()
    return !text || `${l.name} ${l.desc} ${l.url}`.toLowerCase().includes(text)
  }), [links, query, category])

  const groups = useMemo(() => {
    const q = widgetQuery.trim().toLowerCase()
    return WIDGET_GROUPS.map((group) => ({
      ...group,
      items: WIDGET_DESCRIPTORS.filter((w) => w.group === group.id && (!q || `${w.label} ${w.description}`.toLowerCase().includes(q))),
    })).filter((group) => group.items.length > 0)
  }, [widgetQuery])

  if (!open) return null

  const addOnline = (link: StoreLink) => {
    if (isAdded(link.url)) return
    addLink(link.url, link.name, link.icon || undefined)
    setJustAdded((prev) => new Set(prev).add(link.url))
  }

  const retryStore = () => { setLinks([]); setError('') }
  const update = (patch: Partial<ManualForm>) => setForm((prev) => ({ ...prev, ...patch }))

  const probeIcon = () => {
    const normalized = normalizeUrl(form.url)
    if (!normalized) { setHint('请先输入有效网址（需含 http 开头）'); return }
    setProbing(true)
    setHint('')
    const host = hostnameOf(normalized)
    window.setTimeout(() => {
      update({ picIcon: `/v1/favicon?host=${encodeURIComponent(host)}` })
      setHint('已获取图标；如未显示可手动上传')
      setProbing(false)
    }, 120)
  }

  const onIconFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = 128
        canvas.height = 128
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const side = Math.min(img.width, img.height)
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128)
        update({ picIcon: canvas.toDataURL('image/png') })
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  const saveManual = (continueAdding: boolean) => {
    const normalized = normalizeUrl(form.url)
    if (!normalized) { setHint('请输入以 http 开头的网址'); return }
    const title = form.name.trim() || hostnameOf(normalized)
    addLink(normalized, title, form.picIcon.trim() || undefined, {
      ...(form.desc.trim() ? { desc: form.desc.trim() } : {}),
      ...(form.textIcon.trim() ? { textIcon: form.textIcon.trim() } : {}),
      ...(form.iconBg ? { iconBg: form.iconBg } : {}),
      ...(form.tag ? { group: form.tag } : {}),
    })
    if (continueAdding) {
      setForm({ ...EMPTY_FORM, tag: form.tag, iconBg: form.iconBg })
      setHint('已添加，可继续录入')
    } else {
      setForm({ ...EMPTY_FORM, tag: form.tag, iconBg: form.iconBg })
      setHint('已添加到画布')
      onClose()
    }
  }

  // mac 红绿灯：红=关闭，黄=最小化，绿=放大/还原
  return (
    <div className="market-root" role="dialog" aria-modal="true" aria-label="组件市场">
      <div className="market-mask" onClick={onClose} />
      <aside className={`market-panel${zoomed ? ' market-panel--zoom' : ''}`}>
        <div className="market-head">
          <div className="market-tabs">
            {TABS.map((item) => (
              <button key={item.id} className={`market-tab${tab === item.id ? ' market-tab--active' : ''}`}
                type="button" onClick={() => setTab(item.id)}>{item.label}</button>
            ))}
          </div>
          <div className="mac-lights">
            <button className="mac-light mac-light--min" type="button" title="最小化" onClick={() => (onMinimize ? onMinimize() : onClose())}><span>—</span></button>
            <button className="mac-light mac-light--zoom" type="button" title={zoomed ? '还原' : '放大'} onClick={() => setZoomed(!zoomed)}><span>{zoomed ? '−' : '⤢'}</span></button>
            <button className="mac-light mac-light--close" type="button" title="关闭" onClick={onClose}><span>✕</span></button>
          </div>
        </div>

        {tab === 'online' && (
          <div className="market-pane">
            <div className="store-search">
              <SearchRounded className="store-search__icon" sx={{ fontSize: 16 }} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="快捷搜索标签" autoFocus />
            </div>
            <div className="store-chips">
              {STORE_CATEGORIES.map((c) => (
                <button key={c.id} className={`store-chip${category === c.id ? ' store-chip--active' : ''}`}
                  type="button" onClick={() => setCategory(c.id)}>{c.label}</button>
              ))}
            </div>
            <div className="market-scroll">
              {loading && <div className="store-state">正在加载在线标签…</div>}
              {!!error && (
                <div className="store-state store-state--error">
                  <ErrorOutlineRounded sx={{ fontSize: 16 }} />{error}
                  <button className="store-retry" type="button" onClick={retryStore}>重试</button>
                </div>
              )}
              {!loading && !error && (
                <>
                  <div className="store-grid">
                    {filtered.map((link) => (
                      <div key={`${link.id}-${link.url}`} className="store-card">
                        <span className="store-card__icon">
                          {link.icon ? <img src={link.icon} alt="" loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden' }} /> : link.name.slice(0, 1)}
                        </span>
                        <span className="store-card__meta">
                          <span className="store-card__name" title={link.name}>{link.name}</span>
                          <span className="store-card__desc" title={link.desc}>{link.desc || hostnameOf(link.url)}</span>
                        </span>
                        <span className="store-card__ops">
                          {isAdded(link.url) && <span className="store-card__added"><CheckCircleRounded sx={{ fontSize: 13 }} /> 已添加</span>}
                          <button className="store-card__open" type="button" title={`打开 ${link.name}`}
                            onClick={() => window.open(withSourceTag(link.url), '_blank', 'noopener,noreferrer')}><LinkRounded sx={{ fontSize: 13 }} /></button>
                          <button className="store-card__add" type="button" title="加入 Dock"
                            onClick={() => addDock(link.url, link.name)}><AddRounded sx={{ fontSize: 13 }} /></button>
                          <button className="store-card__add" type="button" disabled={isAdded(link.url)} onClick={() => addOnline(link)}>
                            {isAdded(link.url) ? '已添加' : '添加'}
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                  {!filtered.length && <div className="store-state">没有匹配的标签，换个关键词或分类试试</div>}
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'manual' && (
          <div className="market-scroll">
            <div className="manual-form">
              <div className="manual-field">
                <label>网络地址</label>
                <div className="manual-input-wrap">
                  <input value={form.url} maxLength={1000} placeholder="请输入含http开头的网址" onChange={(e) => update({ url: e.target.value })} autoFocus />
                  <em className="manual-count">{form.url.length} / 1000</em>
                </div>
                <button className="manual-side-btn" type="button" disabled={probing} onClick={probeIcon}>{probing ? '获取中…' : '获取图标'}</button>
              </div>

              <div className="manual-field">
                <label>链接名称</label>
                <div className="manual-input-wrap">
                  <input value={form.name} maxLength={100} placeholder="标签名称" onChange={(e) => update({ name: e.target.value })} />
                  <em className="manual-count">{form.name.length} / 100</em>
                </div>
              </div>

              <div className="manual-field">
                <label>网址简介</label>
                <div className="manual-input-wrap">
                  <input value={form.desc} maxLength={200} placeholder="简单介绍标签（非必填）" onChange={(e) => update({ desc: e.target.value })} />
                  <em className="manual-count">{form.desc.length} / 200</em>
                </div>
              </div>

              <div className="manual-field">
                <label>文字图标</label>
                <div className="manual-input-wrap">
                  <input value={form.textIcon} maxLength={5} placeholder="请输入1-5个字符的图标内容（可选，当标题图标获取不到时用文字代替）" onChange={(e) => update({ textIcon: e.target.value })} />
                  <em className="manual-count">{form.textIcon.length} / 5</em>
                </div>
              </div>

              <div className="manual-field">
                <label>图片图标</label>
                <div className="manual-input-wrap">
                  <input value={form.picIcon} placeholder="请上传或粘贴图标地址，支持 png、jpg、webp、ico、svg" onChange={(e) => update({ picIcon: e.target.value })} />
                </div>
                <button className="manual-side-btn" type="button" onClick={() => iconInput.current?.click()}>
                  <UploadRounded sx={{ fontSize: 13 }} /> 手动上传
                </button>
                <input ref={iconInput} type="file" accept="image/*" hidden onChange={onIconFile} />
                {form.picIcon && <img src={form.picIcon} className="manual-icon-preview" alt="图标预览" />}
              </div>

              <div className="manual-field">
                <label>选择标签</label>
                <div className="manual-input-wrap">
                  <select value={form.tag} onChange={(e) => update({ tag: e.target.value })}>
                    <option value="">不选择</option>
                    {tags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                  </select>
                </div>
              </div>

              <div className="manual-field">
                <label>背景颜色</label>
                <div className="manual-colors">
                  {BG_COLORS.map((color) => (
                    <button key={color || 'none'} type="button" title={color || '默认'}
                      className={`manual-color${form.iconBg === color ? ' manual-color--active' : ''}`}
                      style={color ? { background: color } : undefined}
                      onClick={() => update({ iconBg: color })} />
                  ))}
                </div>
              </div>

              <button className="manual-more" type="button" onClick={() => setMoreOpen(!moreOpen)}>
                更多设置 <span className={moreOpen ? 'manual-more--open' : ''}>⌄</span>
              </button>
              {moreOpen && (
                <div className="manual-more-body">
                  <div className="manual-hint-line">打开方式：新标签页（默认）。</div>
                  <div className="manual-hint-line">未填图片图标时按「直连 → 国内源 → 镜像 → Google」自动探测，仍失败则使用文字图标。</div>
                </div>
              )}

              <div className="manual-actions">
                <button className="manual-save" type="button" onClick={() => saveManual(false)}>保存</button>
                <button className="manual-save manual-save--ghost" type="button" onClick={() => saveManual(true)}>保存并继续</button>
              </div>
              {!!hint && <div className="manual-hint">{hint}</div>}
            </div>
          </div>
        )}

        {tab === 'widgets' && (
          <div className="market-pane">
            <div className="store-search widget-search">
              <SearchRounded className="store-search__icon" sx={{ fontSize: 16 }} />
              <input value={widgetQuery} onChange={(e) => setWidgetQuery(e.target.value)} placeholder="搜索内置组件名称 / 简介" autoFocus />
            </div>
            <div className="market-scroll">
              {groups.map((group) => (
                <div key={group.id} className="widget-section">
                  <div className="market-label">{group.label}</div>
                  <div className="widget-grid">
                    {group.items.map((widget) => (
                      <div key={widget.kind} className="widget-card">
                        <div className="widget-card__title">{widget.label}</div>
                        <div className="widget-card__desc">{widget.description}</div>
                        <div className="widget-card__preview" style={{ background: PREVIEW_BG[widget.kind] }}>
                          <div className="widget-live widget-live--market" style={previewBoxStyle(widget.kind)}>
                            <LitWidgetHost card={previewCard(widget.kind, widget.label)} editing={false} onUpdateData={() => {}} />
                          </div>
                        </div>
                        <div className="widget-card__foot">
                          <span className="widget-card__heat">🔥 {widget.heat}</span>
                          <button className="widget-card__add" type="button" onClick={() => { addWidget(widget.kind); onClose() }}>添加</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {!groups.length && <div className="store-state">没有匹配的小组件，换个关键词试试</div>}
            </div>
          </div>
        )}
      </aside>
    </div>
  )
}
