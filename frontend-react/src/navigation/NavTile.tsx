import React, { useEffect, useRef, useState } from 'react'
import { AddRounded, DeleteRounded, EditRounded, FolderRounded } from '@mui/icons-material'
import type { LinkCardData, NavCard } from './types'
import { LitWidgetHost } from './LitWidgetHost'

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}

function initialOf(text: string): string {
  const clean = text.trim()
  if (!clean) return '?'
  if (/^[\u4e00-\u9fa5]/.test(clean)) return clean.slice(0, 1)
  return clean.slice(0, 1).toUpperCase()
}

/**
 * 裁掉图标自带的透明/留白边距，让图案真正占满格子。
 * 只处理同源图（后端 /v1/favicon 固化）——跨域图会污染 canvas，getImageData 抛错时回退原图。
 * 返回裁剪后的 data URL；图案本就占满（>92%）或全透明时返回 null，避免无谓替换。
 */
function trimTransparent(img: HTMLImageElement): string | null {
  try {
    const w = img.naturalWidth
    const h = img.naturalHeight
    if (!w || !h) return null
    const scale = Math.min(1, 128 / Math.max(w, h)) // 限额，避免超大图 OOM
    const cw = Math.max(1, Math.round(w * scale))
    const ch = Math.max(1, Math.round(h * scale))
    const c = document.createElement('canvas')
    c.width = cw; c.height = ch
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, cw, ch)
    const data = ctx.getImageData(0, 0, cw, ch).data
    let minX = cw, minY = ch, maxX = -1, maxY = -1
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (data[(y * cw + x) * 4 + 3] > 16) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    if (maxX < 0) return null // 全透明，保留原图交给兜底文字
    const tw = maxX - minX + 1
    const th = maxY - minY + 1
    if (tw / cw > 0.92 && th / ch > 0.92) return null // 已占满，无需裁剪
    const out = document.createElement('canvas')
    out.width = tw; out.height = th
    out.getContext('2d')?.drawImage(c, minX, minY, tw, th, 0, 0, tw, th)
    return out.toDataURL('image/png')
  } catch {
    return null
  }
}

export function Favicon({ url, title, textIcon, size = 26, fit = 'auto' }: {
  url: string; title: string; textIcon?: string; size?: number; fit?: 'auto' | 'cover' | 'contain'
}) {
  const host = hostOf(url)
  const [step, setStep] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [src, setSrc] = useState('')
  const [imgFit, setImgFit] = useState<'cover' | 'contain'>(fit === 'contain' ? 'contain' : 'cover')
  const trimmed = useRef(false)

  const sources = host ? [`/v1/favicon?host=${encodeURIComponent(host)}`, `https://${host}/favicon.ico`] : []
  const base = sources[step] ?? ''

  // 源切换（换 host / 换候选源 / 改 fit）时重置加载态与裁剪标记
  useEffect(() => {
    setLoaded(false)
    trimmed.current = false
    setSrc(base)
    setImgFit(fit === 'contain' ? 'contain' : 'cover')
  }, [base, fit])

  if (!host) return <span style={{ fontSize: Math.max(12, size * 0.6), fontWeight: 700 }}>{textIcon || initialOf(title)}</span>

  const onLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    if (img.naturalWidth <= 0) return
    // 同源固化图标：裁掉透明边距后再填满（仅一次，避免 data URL 回环）
    if (!trimmed.current && fit === 'auto' && img.src.startsWith('/v1/favicon')) {
      trimmed.current = true
      const compact = trimTransparent(img)
      if (compact) { setSrc(compact); return }
    }
    // 自适应填充：近正方形用 cover 填满并让容器圆角裁切；长条 logo 用 contain 保持完整
    if (fit === 'auto') {
      const ratio = img.naturalWidth / img.naturalHeight
      setImgFit(ratio >= 0.72 && ratio <= 1.38 ? 'cover' : 'contain')
    }
    setLoaded(true)
  }

  return (
    <span style={{ position: 'relative', display: 'grid', placeItems: 'center', width: '100%', height: '100%' }}>
      <span style={{ fontSize: Math.max(11, size * 0.55), fontWeight: 700, color: '#fff', opacity: loaded ? 0 : 1 }}>{textIcon || initialOf(title)}</span>
      {src && <img key={src} src={src} alt={title} loading="eager" referrerPolicy="no-referrer" draggable={false}
        onLoad={onLoad}
        onError={() => setStep(step + 1)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: imgFit, opacity: loaded ? 1 : 0 }} />}
    </span>
  )
}

const BRAND_COLORS: Array<[RegExp, string]> = [
  [/douyin/, '#111'], [/taobao/, '#ff5000'], [/jd\.com/, '#e1251b'], [/qq\.com/, '#12b7f5'],
  [/iqiyi/, '#00be06'], [/12306/, '#2f6fed'], [/github/, '#24292f'], [/deepseek/, '#4d6bfe'],
  [/doubao/, '#3b82f6'], [/bilibili/, '#fb7299'], [/music\.163/, '#d33a31'], [/youku/, '#1296db'],
  [/feishu/, '#3370ff'], [/dingtalk/, '#1677ff'], [/wps/, '#e60012'], [/meeting\.tencent/, '#12b7f5'],
  [/docs\.qq/, '#12b7f5'], [/gitee/, '#c71d23'], [/zhihu/, '#056de8'], [/weibo/, '#e6162d'],
]

function brandColor(host: string): string {
  for (const [re, color] of BRAND_COLORS) if (re.test(host)) return color
  let hash = 0
  for (let i = 0; i < host.length; i++) hash = (hash * 31 + host.charCodeAt(i)) % 360
  return `hsl(${hash} 62% 42%)`
}

export function NavTile({ card, editing, selected, onOpen, onEdit, onRemove, onAddDock, onMenu, onResizeStart, onUpdateData }: {
  card: NavCard
  editing: boolean
  selected?: boolean
  onOpen: () => void
  onEdit: () => void
  onRemove: () => void
  onAddDock?: () => void
  onMenu?: (x: number, y: number) => void
  onResizeStart?: (e: React.PointerEvent) => void
  onUpdateData?: (data: Record<string, unknown>) => void
}) {
  const link = (card.data ?? {}) as unknown as LinkCardData
  const app = card.kind === 'link' && card.w <= 1 && card.h <= 1
  const widget = card.kind === 'widget'
  const timer = useRef(0)
  const start = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return
    const x = e.clientX; const y = e.clientY
    timer.current = window.setTimeout(() => onMenu?.(x, y), 520)
  }
  const clear = () => { window.clearTimeout(timer.current) }
  return (
    <div
      className={`nav-card${editing ? ' nav-card--editing' : ''}${selected && editing ? ' nav-card--selected' : ''}${card.kind === 'link' ? ' nav-card--link' : ''}${app ? ' nav-card--app' : ''}${widget ? ' nav-card--widget' : ''}`}
      style={{ width: '100%', height: '100%' }}
      role={!editing && card.kind === 'link' ? 'link' : undefined}
      tabIndex={!editing && card.kind === 'link' ? 0 : undefined}
      onClick={() => { if (!editing) onOpen() }}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onMenu?.(e.clientX, e.clientY) }}
      onPointerDown={start}
      onPointerUp={clear}
      onPointerMove={clear}
      onPointerCancel={clear}
      onKeyDown={(e) => { if (!editing && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}
      onDoubleClick={(e) => { e.stopPropagation(); if (editing) onEdit() }}
    >
      {card.kind === 'link' ? (
        <div className={`link-inner${app ? ' link-inner--app' : ''}`}>
          <div className="link-icon" style={link.iconBg ? { background: link.iconBg } : link.url ? { background: brandColor(hostOf(link.url)) } : undefined}>
            {link.url ? <Favicon url={link.url} title={card.title} textIcon={link.textIcon} /> : <span className="link-icon__text">{link.textIcon || initialOf(card.title)}</span>}
          </div>
          <div className="link-text">
            <div className="link-title">{card.title || link.siteTitle || hostOf(link.url ?? '')}</div>
            {!app && <div className="link-url">{hostOf(link.url ?? '')}</div>}
          </div>
        </div>
      ) : card.widget === 'folder' ? (
        <FolderPreview card={card} />
      ) : (
        <LitWidgetHost card={card} editing={editing} onUpdateData={(data) => onUpdateData?.(data)} />
      )}
      {widget && <div className="widget-label">{card.title}</div>}
      {editing && (
        <>
          <div className="card-tools" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <button className="card-tool" type="button" title="编辑内容" onClick={onEdit}><EditRounded sx={{ fontSize: 14 }} /></button>
            <button className="card-tool card-tool--danger" type="button" title="删除卡片" onClick={onRemove}><DeleteRounded sx={{ fontSize: 14 }} /></button>
            {onAddDock && <button className="card-tool" type="button" title="加入 Dock" onClick={onAddDock}><AddRounded sx={{ fontSize: 14 }} /></button>}
          </div>
          <div className="card-resize-handle" title="拖动调整大小" onPointerDown={(e) => { e.stopPropagation(); onResizeStart?.(e) }} />
        </>
      )}
    </div>
  )
}

function FolderPreview({ card }: { card: NavCard }) {
  const links = Array.isArray((card.data as { links?: unknown })?.links) ? (card.data as { links: Array<{ title: string; url: string; favicon?: string }> }).links : []
  return (
    <div style={{ width: '100%', height: '100%', borderRadius: 'inherit', overflow: 'hidden', padding: 10, display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--nav-card-bg)', backdropFilter: 'blur(18px)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--nav-text)' }}><FolderRounded sx={{ fontSize: 15 }} />{card.title}</div>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, alignContent: 'start' }}>
        {links.slice(0, 8).map((l) => (
          <div key={l.url} style={{ display: 'grid', placeItems: 'center', width: 34, height: 34, borderRadius: 9, background: 'var(--nav-surface-highest)', overflow: 'hidden' }}>
            <Favicon url={l.url} title={l.title} size={22} />
          </div>
        ))}
        {!links.length && <span style={{ color: 'var(--nav-text-2)', fontSize: 12 }}>拖入图标收纳</span>}
      </div>
    </div>
  )
}

export function WidgetPreview({ card }: { card: NavCard }) {
  const data = card.data ?? {}
  const t = card.widget
  const base: React.CSSProperties = { width: '100%', height: '100%', borderRadius: 'inherit', padding: 14, background: 'var(--nav-card-bg)', backdropFilter: 'blur(18px) saturate(150%)', color: 'var(--nav-text)', display: 'flex', flexDirection: 'column', gap: 6, overflow: 'hidden' }
  if (t === 'weather') {
    return (
      <div style={base}>
        <div style={{ fontSize: 13, opacity: .75 }}>深圳 · 多云</div>
        <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.1 }}>24°</div>
        <div style={{ fontSize: 12, opacity: .7 }}>今天 24° / 明天 26°</div>
        <div style={{ marginTop: 'auto', fontSize: 11, opacity: .65 }}>湿度 68% · 东南风 2 级</div>
      </div>
    )
  }
  if (t === 'offwork') {
    const now = new Date(); const off = String(data.offworkTime ?? '18:00')
    const [oh, om] = off.split(':').map(Number)
    const mins = Math.max(0, oh * 60 + om - (now.getHours() * 60 + now.getMinutes()))
    return <div style={base}><div style={{ fontSize: 13, opacity: .75 }}>距离下班</div><div style={{ fontSize: 30, fontWeight: 700 }}>{Math.floor(mins / 60)}<span style={{ fontSize: 16 }}> 小时 </span>{mins % 60}<span style={{ fontSize: 16 }}> 分</span></div><div style={{ fontSize: 12, opacity: .65 }}>下班时间 {off}</div></div>
  }
  if (t === 'bigclock' || t === 'clock') {
    const d = new Date()
    return <div style={{ ...base, alignItems: 'center', justifyContent: 'center' }}><div style={{ fontSize: 30, fontWeight: 700 }}>{String(d.getHours()).padStart(2, '0')}:{String(d.getMinutes()).padStart(2, '0')}</div><div style={{ fontSize: 12, opacity: .7 }}>{d.getMonth() + 1}月{d.getDate()}日</div></div>
  }
  if (t === 'note') {
    const notes = Array.isArray(data.notes) ? data.notes as Array<{ text?: string }> : []
    return <div style={base}><div style={{ fontWeight: 600, fontSize: 13 }}>备忘录</div><div style={{ fontSize: 12, opacity: .75, whiteSpace: 'pre-wrap' }}>{notes[0]?.text || '点击编辑写下备忘…'}</div></div>
  }
  if (t === 'todo') {
    const items = Array.isArray(data.items) ? data.items as Array<{ text?: string; done?: boolean }> : []
    return <div style={base}><div style={{ fontWeight: 600, fontSize: 13 }}>待办</div>{items.slice(0, 4).map((it, i) => <div key={i} style={{ fontSize: 12, opacity: it.done ? .45 : .8, textDecoration: it.done ? 'line-through' : undefined }}>{it.text || '待办事项'}</div>)}{!items.length && <div style={{ fontSize: 12, opacity: .65 }}>还没有待办</div>}</div>
  }
  if (t === 'quote') {
    return <div style={{ ...base, justifyContent: 'center' }}><div style={{ fontSize: 16, lineHeight: 1.5 }}>“把每一天过成喜欢的样子。”</div><div style={{ fontSize: 11, opacity: .6, textAlign: 'right' }}>每日一句</div></div>
  }
  if (t === 'anniversary') {
    const date = String(data.date ?? '')
    const days = date ? Math.max(0, Math.ceil((Date.now() - new Date(date).getTime()) / 86400000)) : 0
    return <div style={{ ...base, justifyContent: 'center' }}><div style={{ fontSize: 12, opacity: .7 }}>{String(data.title ?? '重要日子')}</div><div style={{ fontSize: 32, fontWeight: 700 }}>{days}<span style={{ fontSize: 14 }}> 天</span></div></div>
  }
  if (t === 'hotsearch') {
    return <div style={base}><div style={{ fontWeight: 600, fontSize: 13 }}>热搜</div>{['今日头条', '科技前沿', '城市生活'].map((x, i) => <div key={x} style={{ fontSize: 12, opacity: .8 }}>{i + 1}. {x}</div>)}</div>
  }
  if (t === 'numcn') {
    return <div style={{ ...base, justifyContent: 'center', alignItems: 'center' }}><div style={{ fontSize: 24 }}>壹贰叁</div><div style={{ fontSize: 11, opacity: .6 }}>数字转中文</div></div>
  }
  return <div style={{ ...base, justifyContent: 'center', alignItems: 'center', gap: 8 }}><div style={{ fontSize: 24 }}>✦</div><div style={{ fontSize: 12, opacity: .7 }}>{card.title}</div></div>
}
