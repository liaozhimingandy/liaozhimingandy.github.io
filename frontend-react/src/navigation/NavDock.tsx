import { useState } from 'react'
import { AddRounded, DeleteRounded } from '@mui/icons-material'
import type { DockLink, NavSettings } from './types'

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}

function DockIcon({ link }: { link: DockLink }) {
  const [step, setStep] = useState(0)
  const host = hostOf(link.url)
  const sources = host ? [`https://${host}/favicon.ico`, `https://favicon.im/${host}?larger=true`, `/v1/favicon?host=${encodeURIComponent(host)}`] : []
  if (!host || step >= sources.length) return <span>{link.title.slice(0, 1).toUpperCase()}</span>
  return <img src={sources[step]} alt={link.title} loading="lazy" referrerPolicy="no-referrer" onError={() => setStep(step + 1)} />
}

export function NavDock({ settings, editing, onOpen, onMarket, onRemoveDock, onRemoveCard, onReorder }: {
  settings: NavSettings
  editing: boolean
  onOpen: (url: string) => void
  onMarket: () => void
  onRemoveDock: (url: string) => void
  onRemoveCard: (id: string) => void
  onReorder: (from: number, to: number) => void
}) {
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  if (!settings.bottomDockEnabled || settings.dockMode === 'off') return null
  return (
    <div className="wt-dock-group">
      <nav className={`wt-dock${editing ? ' wt-dock--editing' : ''}`} aria-label="常用应用 Dock">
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
              onDrop={(e) => { e.preventDefault(); if (dragFrom !== null && dragFrom !== i) onReorder(dragFrom, i); setDragFrom(null) }}
              onDragEnd={() => setDragFrom(null)}
              onClick={() => { if (!editing) onOpen(link.url) }}
            >
              <DockIcon link={link} />
            </button>
          ))}
          {!settings.dockLinks.length && <span className="wt-dock__empty">{editing ? '把网址卡片拖到这里常驻' : 'Dock 还是空的，点 + 添加'}</span>}
          <span className="wt-dock__divider" />
          <button className="wt-dock__trash" type="button" aria-label="移除 Dock 图标" title="把图标拖到这里移除"
            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }}
            onDrop={(e) => { e.preventDefault(); const card = e.dataTransfer.getData('application/x-nav-card'); if (card) onRemoveCard(card); else if (dragFrom !== null) { const l = settings.dockLinks[dragFrom]; if (l) onRemoveDock(l.url) } setDragFrom(null) }}>
            <DeleteRounded sx={{ fontSize: 17 }} />
          </button>
          <button className="wt-dock__trash" type="button" aria-label="添加常驻图标" title="添加常驻图标" onClick={onMarket}>
            <AddRounded sx={{ fontSize: 17 }} />
          </button>
        </div>
      </nav>
    </div>
  )
}
