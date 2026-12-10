import { useEffect, useRef, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { AddRounded, DeleteRounded, EditRounded, SettingsRounded, StorefrontRounded } from '@mui/icons-material'
import type { DockLink, MinimizedDialog, NavSettings } from './types'

const MINIMIZED_META: Record<MinimizedDialog, { label: string; Icon: typeof SettingsRounded }> = {
  settings: { label: '设置', Icon: SettingsRounded },
  editor: { label: '编辑卡片', Icon: EditRounded },
  market: { label: '组件市场', Icon: StorefrontRounded },
}

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}

function DockIcon({ link }: { link: DockLink }) {
  const [step, setStep] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const host = hostOf(link.url)
  const saved = link.favicon?.trim()
  const safeSaved = saved && !/favicon\.im/i.test(saved) ? saved : ''
  const sources = [
    host ? `/v1/favicon?host=${encodeURIComponent(host)}` : '',
    safeSaved,
    host ? `https://${host}/favicon.ico` : '',
  ].filter(Boolean) as string[]
  const src = sources[step]
  const first = link.title.slice(0, 1).toUpperCase()

  useEffect(() => {
    setStep(0)
    setLoaded(false)
  }, [link.url, link.favicon])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const img = imgRef.current
      if (img?.complete && img.naturalWidth > 0) setLoaded(true)
    }, 80)
    return () => window.clearTimeout(timer)
  }, [src])

  return (
    <span className="wt-dock__icon">
      <span className="wt-dock__letter" aria-hidden="true">{first}</span>
      {src && (
        <img
          key={src}
          ref={imgRef}
          src={src}
          alt={link.title}
          loading="eager"
          referrerPolicy="no-referrer"
          draggable={false}
          style={{ opacity: loaded ? 1 : 0 }}
          onLoad={(e) => { if ((e.target as HTMLImageElement).naturalWidth > 0) setLoaded(true); else setStep((v) => v + 1) }}
          onError={() => setStep((v) => v + 1)}
        />
      )}
    </span>
  )
}

export function NavDock({ settings, editing, minimized, onOpen, onMarket, onRemoveDock, onRemoveCard, onReorder, onRestoreMinimized }: {
  settings: NavSettings
  editing: boolean
  minimized?: MinimizedDialog | null
  onOpen: (url: string) => void
  onMarket: () => void
  onRemoveDock: (url: string) => void
  onRemoveCard: (id: string) => void
  onReorder: (from: number, to: number) => void
  onRestoreMinimized: () => void
}) {
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const dockDrop = useDroppable({ id: 'nav-dock' })
  const trashDrop = useDroppable({ id: 'nav-dock-trash' })
  if (!settings.bottomDockEnabled || settings.dockMode === 'off') return null
  const minimizedMeta = minimized ? MINIMIZED_META[minimized] : null
  const MinimizedIcon = minimizedMeta?.Icon
  return (
    <div className="wt-dock-group" ref={dockDrop.setNodeRef}>
      <nav className={`wt-dock${editing ? ' wt-dock--editing' : ''}${dockDrop.isOver ? ' wt-dock--drop' : ''}`} aria-label="常用应用 Dock">
        <div className="wt-dock__inner">
          {settings.dockLinks.map((link, i) => (
            <button
              key={link.url}
              className="wt-dock__item"
              type="button"
              title={link.title}
              draggable
              onDragStart={(e) => { setDragFrom(i); e.dataTransfer.setData('application/x-nav-dock', JSON.stringify(link)); e.dataTransfer.effectAllowed = 'copyMove' }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (dragFrom !== null && dragFrom !== i) onReorder(dragFrom, i); setDragFrom(null) }}
              onDragEnd={() => setDragFrom(null)}
              onClick={() => { if (!editing) onOpen(link.url) }}
            >
              <DockIcon link={link} />
            </button>
          ))}
          {!settings.dockLinks.length && <span className="wt-dock__empty">{editing ? '把网址卡片拖到这里常驻' : '拖入卡片常驻，或点 + 添加'}</span>}
          <span className="wt-dock__divider" />
          <button ref={trashDrop.setNodeRef} className="wt-dock__trash" type="button" aria-label="移除 Dock 图标" title="把图标拖到这里移除"
            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }}
            onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const card = e.dataTransfer.getData('application/x-nav-card'); if (card) onRemoveCard(card); else if (dragFrom !== null) { const l = settings.dockLinks[dragFrom]; if (l) onRemoveDock(l.url) } setDragFrom(null) }}>
            <DeleteRounded sx={{ fontSize: 17 }} />
          </button>
          <button className="wt-dock__trash" type="button" aria-label="添加常驻图标" title="添加常驻图标" onClick={onMarket}>
            <AddRounded sx={{ fontSize: 17 }} />
          </button>
        </div>
      </nav>

      {minimizedMeta && (
        <nav className="wt-dock wt-dock--solo" aria-label="最小化菜单 Dock">
          <button
            className="wt-dock__minimized"
            type="button"
            aria-label={`恢复${minimizedMeta.label}`}
            title={`恢复${minimizedMeta.label}`}
            onClick={onRestoreMinimized}
          >
            {MinimizedIcon && <MinimizedIcon sx={{ fontSize: 18 }} />}
            <span className="wt-dock__minimized-dot" />
          </button>
        </nav>
      )}
    </div>
  )
}
