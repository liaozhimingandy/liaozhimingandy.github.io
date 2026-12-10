import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { LitWidgetHost } from './LitWidgetHost'
import { clampSpan } from './layout'
import { DEFAULT_WORK_DAYS, normalizeWorkDays, parseClock } from './offwork'
import type { LinkCardData, NavCard } from './types'

const WORK_DAY_OPTIONS = [
  { value: 1, label: '周一' }, { value: 2, label: '周二' }, { value: 3, label: '周三' },
  { value: 4, label: '周四' }, { value: 5, label: '周五' }, { value: 6, label: '周六' }, { value: 0, label: '周日' },
] as const

const BG_COLORS = ['#ffffff', '#fff6e3', '#ffe6a7', '#ffd6d6', '#e4f0d8', '#dce9ff', '#e9e0ff', '#d5f5ee', '#f4efe4', '#2b2317']
const TEXT_COLORS = ['#2b2317', '#0a8756', '#e34d59', '#006ae0', '#8a5a00', '#7a4bd6', '#ffffff']
const FONT_OPTIONS = [
  { label: '系统默认', value: '' },
  { label: 'HarmonyOS Sans', value: '"HarmonyOS Sans SC", "HarmonyOS Sans", system-ui, sans-serif' },
  { label: '苹方 / 微软雅黑', value: '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif' },
  { label: '思源黑体', value: '"Source Han Sans SC", "Noto Sans SC", system-ui, sans-serif' },
  { label: '宋体', value: '"Songti SC", "SimSun", serif' },
  { label: '圆体', value: '"Yuanti SC", "YouYuan", system-ui, sans-serif' },
]
const SPAN_PRESETS = [{ w: 1, h: 1 }, { w: 2, h: 1 }, { w: 1, h: 2 }, { w: 2, h: 2 }]

interface FolderLink { title: string; url: string; favicon?: string }

interface EditorForm {
  title: string
  w: number
  h: number
  url: string
  siteTitle: string
  favicon: string
  group: string
  date: string
  repeatYearly: boolean
  city: string
  workStartTime: string
  offworkTime: string
  workDays: number[]
  payday: string
  monthlySalary: string
  dailyIncome: string
  bgMode: 'color' | 'image'
  bgColor: string
  bgImage: string
  textColor: string
  fontFamily: string
  showPayday: boolean
  showFriday: boolean
  showFestival: boolean
  showTodayIncome: boolean
  showYearProgress: boolean
  links: FolderLink[]
}

const EMPTY_FORM: EditorForm = {
  title: '', w: 1, h: 1, url: '', siteTitle: '', favicon: '', group: '',
  date: '', repeatYearly: true, city: '', workStartTime: '09:00', offworkTime: '18:00',
  workDays: [...DEFAULT_WORK_DAYS], payday: '', monthlySalary: '', dailyIncome: '',
  bgMode: 'color', bgColor: '', bgImage: '', textColor: '', fontFamily: '',
  showPayday: true, showFriday: true, showFestival: true, showTodayIncome: true, showYearProgress: true,
  links: [],
}

function initialForm(card: NavCard): EditorForm {
  const form: EditorForm = {
    ...EMPTY_FORM,
    title: card.title,
    w: card.w,
    h: card.h,
    workDays: [...DEFAULT_WORK_DAYS],
    links: [],
  }
  const data = (card.data ?? {}) as Record<string, unknown>
  if (card.kind === 'link') {
    const link = data as unknown as LinkCardData
    form.url = link.url ?? ''
    form.siteTitle = link.siteTitle ?? ''
    form.favicon = link.favicon ?? ''
    form.group = link.group ?? ''
  } else if (card.widget === 'anniversary') {
    form.date = String(data.date ?? '')
    form.repeatYearly = data.repeatYearly !== false
  } else if (card.widget === 'weather') {
    form.city = String(data.city ?? '')
  } else if (card.widget === 'offwork') {
    form.workStartTime = String(data.workStartTime ?? '09:00')
    form.offworkTime = String(data.offworkTime ?? '18:00')
    form.workDays = normalizeWorkDays(data.workDays)
    form.payday = data.payday ? String(data.payday) : ''
    form.monthlySalary = data.monthlySalary ? String(data.monthlySalary) : ''
    form.dailyIncome = data.dailyIncome ? String(data.dailyIncome) : ''
    form.bgColor = String(data.bgColor ?? '')
    form.bgImage = String(data.bgImage ?? '')
    form.bgMode = data.bgImage ? 'image' : 'color'
    form.textColor = String(data.textColor ?? '')
    form.fontFamily = String(data.fontFamily ?? '')
    form.showPayday = data.showPayday !== false
    form.showFriday = data.showFriday !== false
    form.showFestival = data.showFestival !== false
    form.showTodayIncome = data.showTodayIncome !== false
    form.showYearProgress = data.showYearProgress !== false
  } else if (card.widget === 'folder') {
    const links = Array.isArray(data.links) ? data.links as FolderLink[] : []
    form.links = links.map((link) => ({ ...link }))
  }
  return form
}

function sizeOf(w: number, h: number): 'small' | 'medium' | 'large' {
  if (w >= 2 && h >= 2) return 'large'
  if (w <= 1 && h <= 1) return 'small'
  return 'medium'
}

function clockText(raw: string, fallback: { h: number; m: number }): string {
  const { h, m } = parseClock(raw, fallback)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function buildOffworkData(form: EditorForm): Record<string, unknown> {
  const payday = Number(form.payday)
  const salary = Number(form.monthlySalary)
  const daily = Number(form.dailyIncome)
  return {
    workStartTime: clockText(form.workStartTime, { h: 9, m: 0 }),
    offworkTime: clockText(form.offworkTime, { h: 18, m: 0 }),
    workDays: normalizeWorkDays(form.workDays),
    payday: Number.isInteger(payday) && payday >= 1 && payday <= 31 ? payday : undefined,
    monthlySalary: Number.isFinite(salary) && salary > 0 ? Math.round(salary * 100) / 100 : undefined,
    dailyIncome: Number.isFinite(daily) && daily > 0 ? Math.round(daily * 100) / 100 : undefined,
    bgColor: form.bgMode === 'color' ? (form.bgColor.trim() || undefined) : undefined,
    bgImage: form.bgMode === 'image' ? (form.bgImage.trim() || undefined) : undefined,
    textColor: form.textColor.trim() || undefined,
    fontFamily: form.fontFamily.trim() || undefined,
    showPayday: form.showPayday,
    showFriday: form.showFriday,
    showFestival: form.showFestival,
    showTodayIncome: form.showTodayIncome,
    showYearProgress: form.showYearProgress,
  }
}

interface Props {
  open: boolean
  card: NavCard | null
  onClose: () => void
  onMinimize?: () => void
  onSave: (cardId: string, patch: Partial<NavCard>) => void
}

export function CardEditorDialog({ open, card, onClose, onMinimize, onSave }: Props) {
  const [form, setForm] = useState<EditorForm>(EMPTY_FORM)
  const [zoomed, setZoomed] = useState(false)
  const [resolvingIcon, setResolvingIcon] = useState(false)

  useEffect(() => {
    if (!card) return
    setForm(initialForm(card))
    setZoomed(false)
  }, [card])

  useEffect(() => {
    if (!open) return
    const closeOnEsc = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEsc)
    return () => window.removeEventListener('keydown', closeOnEsc)
  }, [open, onClose])

  const patch = (value: Partial<EditorForm>) => setForm((prev) => ({ ...prev, ...value }))
  const isOffwork = card?.widget === 'offwork'

  const previewCard = useMemo<NavCard>(() => ({
    id: '__editor_offwork_preview',
    kind: 'widget',
    widget: 'offwork',
    title: form.title || '下班倒计时',
    w: 2,
    h: 2,
    size: 'large',
    data: buildOffworkData(form),
  }), [form])
  const previewKey = useMemo(() => JSON.stringify(previewCard.data ?? {}), [previewCard])

  if (!open || !card) return null

  const stepSpan = (axis: 'w' | 'h', delta: number) => {
    const span = clampSpan(axis === 'w' ? form.w + delta : form.w, axis === 'h' ? form.h + delta : form.h)
    patch({ w: span.w, h: span.h })
  }

  const toggleWorkDay = (day: number) => {
    const current = form.workDays
    if (current.includes(day)) {
      if (current.length === 1) return
      patch({ workDays: current.filter((d) => d !== day) })
    } else {
      patch({ workDays: [...current, day].sort((a, b) => a - b) })
    }
  }

  const autoFetchFavicon = () => {
    if (!form.url.trim() || resolvingIcon) return
    setResolvingIcon(true)
    try {
      const host = new URL(form.url.trim()).hostname
      patch({ favicon: `/v1/favicon?host=${encodeURIComponent(host)}` })
    } catch {
      // URL 不完整时留给保存校验提示
    } finally {
      setResolvingIcon(false)
    }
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
        patch({ favicon: canvas.toDataURL('image/png') })
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  const save = () => {
    const span = clampSpan(form.w, form.h)
    const next: Partial<NavCard> = {
      title: form.title.trim() || card.title,
      w: span.w,
      h: span.h,
      size: sizeOf(span.w, span.h),
    }
    if (card.kind === 'link') {
      next.data = {
        ...(card.data ?? {}),
        url: form.url.trim(),
        siteTitle: form.siteTitle.trim() || undefined,
        favicon: form.favicon.trim() || undefined,
        group: form.group.trim() || undefined,
      } satisfies LinkCardData
    } else if (card.widget === 'anniversary') {
      next.data = { ...(card.data ?? {}), title: form.title.trim() || '重要日子', date: form.date, repeatYearly: form.repeatYearly }
    } else if (card.widget === 'weather') {
      next.data = { ...(card.data ?? {}), city: form.city.trim() || undefined }
    } else if (card.widget === 'offwork') {
      next.data = buildOffworkData(form)
    } else if (card.widget === 'folder') {
      next.data = { links: form.links.filter((link) => link.url.trim()) }
    }
    onSave(card.id, next)
    onClose()
  }

  const width = zoomed ? '92vw' : isOffwork ? 900 : 520

  return createPortal(
    <div className="card-editor-root" role="dialog" aria-modal="true" aria-label="编辑卡片">
      <div className="card-editor-mask" onClick={onClose} />
      <aside className={`card-editor-panel${zoomed ? ' card-editor-panel--zoom' : ''}`} style={{ width }}>
        <header className="card-editor-head">
          <span className="card-editor-title">编辑卡片</span>
          <div className="mac-lights">
            <button className="mac-light mac-light--min" type="button" title="最小化" onClick={() => (onMinimize ? onMinimize() : onClose())}><span>—</span></button>
            <button className="mac-light mac-light--zoom" type="button" title={zoomed ? '还原' : '放大'} onClick={() => setZoomed(!zoomed)}><span>{zoomed ? '−' : '⤢'}</span></button>
            <button className="mac-light mac-light--close" type="button" title="关闭" onClick={onClose}><span>✕</span></button>
          </div>
        </header>

        <div className={`card-editor-body${isOffwork ? ' card-editor-body--offwork' : ''}`}>
          {isOffwork && (
            <aside className="offwork-preview-pane">
              <div className="preview-label">实时预览</div>
              <div className="preview-frame preview-frame--lit">
                <LitWidgetHost key={previewKey} card={previewCard} editing onUpdateData={() => {}} />
              </div>
              <div className="preview-hint">预览随下方配置实时更新；实际卡片尺寸会按占格自动铺满。</div>
            </aside>
          )}

          <div className="card-editor-main">
            <div className="field">
              <label>卡片标题</label>
              <input className="field-input" value={form.title} placeholder="标题" onChange={(e) => patch({ title: e.target.value })} />
            </div>

            <div className="field">
              <label>占格大小（宽 × 高）</label>
              <div className="size-row">
                <div className="span-stepper">
                  <button type="button" title="宽度减一格" onClick={() => stepSpan('w', -1)}>−</button>
                  <span className="span-value">{form.w}</span>
                  <button type="button" title="宽度加一格" onClick={() => stepSpan('w', 1)}>＋</button>
                </div>
                <span className="span-x">×</span>
                <div className="span-stepper">
                  <button type="button" title="高度减一格" onClick={() => stepSpan('h', -1)}>−</button>
                  <span className="span-value">{form.h}</span>
                  <button type="button" title="高度加一格" onClick={() => stepSpan('h', 1)}>＋</button>
                </div>
                <span className="span-preview">占 {form.w}×{form.h} 格</span>
              </div>
              <div className="span-presets">
                {SPAN_PRESETS.map((preset) => (
                  <button key={`${preset.w}x${preset.h}`} type="button"
                    className={`size-btn${form.w === preset.w && form.h === preset.h ? ' size-btn--active' : ''}`}
                    onClick={() => patch(preset)}>{preset.w}×{preset.h}</button>
                ))}
              </div>
            </div>

            {card.kind === 'link' && (
              <>
                <div className="field"><label>网址 URL</label><input className="field-input" value={form.url} placeholder="https://..." onChange={(e) => patch({ url: e.target.value })} /></div>
                <div className="field"><label>网站标题</label><input className="field-input" value={form.siteTitle} onChange={(e) => patch({ siteTitle: e.target.value })} /></div>
                <div className="field">
                  <label>favicon 地址 / 自定义图标</label>
                  <div className="icon-row">
                    <input className="field-input" value={form.favicon} placeholder="留空则自动获取" onChange={(e) => patch({ favicon: e.target.value })} />
                    <button className="icon-upload" type="button" disabled={resolvingIcon} onClick={autoFetchFavicon}>{resolvingIcon ? '获取中…' : '自动获取'}</button>
                    <label className="icon-upload">上传
                      <input type="file" accept="image/*" hidden onChange={onIconFile} />
                    </label>
                  </div>
                  {form.favicon && <img className="icon-preview" src={form.favicon} alt="图标预览" />}
                </div>
                <div className="field"><label>分组（可选）</label><input className="field-input" value={form.group} onChange={(e) => patch({ group: e.target.value })} /></div>
              </>
            )}

            {card.widget === 'note' && (
              <div className="editor-hint">便签内容请直接在卡片上新增 / 编辑 / 删除，失焦即自动保存。</div>
            )}

            {card.widget === 'anniversary' && (
              <>
                <div className="field"><label>日期（YYYY-MM-DD）</label><input className="field-input" value={form.date} placeholder="2026-01-01" onChange={(e) => patch({ date: e.target.value })} /></div>
                <div className="field"><label className="check-label"><input type="checkbox" checked={form.repeatYearly} onChange={(e) => patch({ repeatYearly: e.target.checked })} /> 每年重复</label></div>
              </>
            )}

            {card.widget === 'weather' && (
              <div className="field"><label>城市（留空自动定位）</label><input className="field-input" value={form.city} placeholder="如：深圳" onChange={(e) => patch({ city: e.target.value })} /></div>
            )}

            {card.widget === 'offwork' && (
              <>
                <div className="ow-section">
                  <div className="ow-section__title">工作日</div>
                  <div className="ow-day-row">
                    {WORK_DAY_OPTIONS.map((day) => (
                      <button key={day.value} type="button" className={`ow-day${form.workDays.includes(day.value) ? ' ow-day--active' : ''}`}
                        onClick={() => toggleWorkDay(day.value)}>{day.label}</button>
                    ))}
                  </div>
                </div>

                <div className="ow-section">
                  <div className="ow-section__title">工作时间</div>
                  <div className="ow-time-row">
                    <input className="field-input ow-time" type="time" value={form.workStartTime} onChange={(e) => patch({ workStartTime: e.target.value })} />
                    <span className="ow-time-sep">至</span>
                    <input className="field-input ow-time" type="time" value={form.offworkTime} onChange={(e) => patch({ offworkTime: e.target.value })} />
                  </div>
                </div>

                <div className="ow-section">
                  <div className="ow-section__head">
                    <span className="ow-section__title">背景</span>
                    <div className="ow-tabs">
                      <button type="button" className={form.bgMode === 'color' ? 'ow-tab--active' : ''} onClick={() => patch({ bgMode: 'color' })}>颜色</button>
                      <button type="button" className={form.bgMode === 'image' ? 'ow-tab--active' : ''} onClick={() => patch({ bgMode: 'image' })}>图片</button>
                    </div>
                  </div>
                  {form.bgMode === 'color' ? (
                    <div className="ow-swatches">
                      {BG_COLORS.map((color) => (
                        <button key={color} type="button" title={color} className={`ow-swatch${form.bgColor === color ? ' ow-swatch--active' : ''}`}
                          style={{ background: color }} onClick={() => patch({ bgColor: color, bgImage: '' })} />
                      ))}
                      <label className="ow-swatch ow-swatch--custom" title="自定义颜色">
                        <input type="color" value={form.bgColor || '#fff6e3'} onChange={(e) => patch({ bgColor: e.target.value, bgImage: '' })} />
                      </label>
                    </div>
                  ) : (
                    <input className="field-input" value={form.bgImage} placeholder="背景图片 URL，如 https://.../bg.jpg" onChange={(e) => patch({ bgImage: e.target.value })} />
                  )}
                </div>

                <div className="ow-section">
                  <div className="ow-section__title">字体颜色</div>
                  <div className="ow-swatches">
                    {TEXT_COLORS.map((color) => (
                      <button key={color} type="button" title={color} className={`ow-swatch${form.textColor === color ? ' ow-swatch--active' : ''}`}
                        style={{ background: color }} onClick={() => patch({ textColor: color })} />
                    ))}
                    <label className="ow-swatch ow-swatch--custom" title="自定义颜色">
                      <input type="color" value={form.textColor || '#2b2317'} onChange={(e) => patch({ textColor: e.target.value })} />
                    </label>
                  </div>
                </div>

                <div className="ow-section">
                  <div className="ow-section__title">字体</div>
                  <select className="field-input" value={form.fontFamily} onChange={(e) => patch({ fontFamily: e.target.value })}>
                    {FONT_OPTIONS.map((font) => <option key={font.label} value={font.value}>{font.label}</option>)}
                  </select>
                </div>

                <div className="ow-section">
                  <div className="ow-section__head">
                    <span className="ow-section__title">显示更多</span>
                    <span className="ow-section__hint">勾选底部统计块</span>
                  </div>
                  <div className="ow-check-row">
                    <label className="ow-check"><input type="checkbox" checked={form.showPayday} onChange={(e) => patch({ showPayday: e.target.checked })} /> 发薪日</label>
                    <label className="ow-check"><input type="checkbox" checked={form.showFriday} onChange={(e) => patch({ showFriday: e.target.checked })} /> 距离周五</label>
                    <label className="ow-check"><input type="checkbox" checked={form.showFestival} onChange={(e) => patch({ showFestival: e.target.checked })} /> 下一个节日</label>
                    <label className="ow-check"><input type="checkbox" checked={form.showTodayIncome} onChange={(e) => patch({ showTodayIncome: e.target.checked })} /> 今天收入</label>
                    <label className="ow-check"><input type="checkbox" checked={form.showYearProgress} onChange={(e) => patch({ showYearProgress: e.target.checked })} /> 今年已过</label>
                  </div>
                </div>

                <div className="ow-grid2">
                  <div className="field">
                    <label>发薪日</label>
                    <select className="field-input" value={form.payday} onChange={(e) => patch({ payday: e.target.value })}>
                      <option value="">不显示</option>
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>每月 {n} 日</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>每天收入（元）</label>
                    <div className="ow-stepper">
                      <button type="button" onClick={() => patch({ dailyIncome: String(Math.max(0, (Number(form.dailyIncome) || 0) - 100)) })}>−</button>
                      <input type="number" min={0} step={100} value={form.dailyIncome} placeholder="如：1000" onChange={(e) => patch({ dailyIncome: e.target.value })} />
                      <button type="button" onClick={() => patch({ dailyIncome: String((Number(form.dailyIncome) || 0) + 100) })}>＋</button>
                    </div>
                  </div>
                </div>

                <div className="field">
                  <label>月薪（可选，未填每天收入时按 21.75 天折算）</label>
                  <input className="field-input" type="number" min={0} step={100} value={form.monthlySalary} placeholder="如：20000" onChange={(e) => patch({ monthlySalary: e.target.value })} />
                </div>
              </>
            )}

            {card.widget === 'folder' && (
              <div className="field">
                <label>文件夹内的网址</label>
                {form.links.map((link, index) => (
                  <div key={index} className="folder-edit-row">
                    <input className="field-input" value={link.title} placeholder="名称"
                      onChange={(e) => patch({ links: form.links.map((item, i) => i === index ? { ...item, title: e.target.value } : item) })} />
                    <input className="field-input" value={link.url} placeholder="https://..."
                      onChange={(e) => patch({ links: form.links.map((item, i) => i === index ? { ...item, url: e.target.value } : item) })} />
                    <button className="mini-btn" type="button" title="移除"
                      onClick={() => patch({ links: form.links.filter((_, i) => i !== index) })}>×</button>
                  </div>
                ))}
                <button className="add-link-btn" type="button" onClick={() => patch({ links: [...form.links, { title: '', url: '' }] })}>＋ 添加网址</button>
              </div>
            )}

            <div className="editor-actions">
              <button className="cancel-btn" type="button" onClick={onClose}>取消</button>
              <button className="save-btn" type="button" onClick={save}>保存</button>
            </div>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  )
}
