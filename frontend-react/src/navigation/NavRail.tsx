import { useEffect, useRef, useState } from 'react'
import { AddRounded, CloseRounded, DeleteRounded, EditRounded, SettingsRounded } from '@mui/icons-material'
import type { Navigation } from './useNavigation'
import { BOARD_ICON_KEYS, boardIcon } from './icons'

interface Props {
  nav: Navigation
  accountName?: string
  onAccount: () => void
  onSettings: () => void
}

export function NavRail({ nav, accountName, onAccount, onSettings }: Props) {
  const [panelOpen, setPanelOpen] = useState(false)
  const [mode, setMode] = useState<'create' | 'edit'>('create')
  const [targetId, setTargetId] = useState<string | null>(null)
  const [icon, setIcon] = useState('')
  const [name, setName] = useState('')
  const [ctx, setCtx] = useState<{ x: number; y: number; id: string } | null>(null)
  const longPress = useRef<{ timer: number; fired: boolean; x: number; y: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDoc = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (ctx && !t.closest('.rail-ctx')) setCtx(null)
      if (panelOpen && !t.closest('.rail-board-panel') && !t.closest('.rail-item--add')) setPanelOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setCtx(null); setPanelOpen(false) } }
    window.addEventListener('pointerdown', onDoc, true)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('pointerdown', onDoc, true); window.removeEventListener('keydown', onKey) }
  }, [ctx, panelOpen])

  const openCreate = () => {
    setMode('create'); setTargetId(null); setIcon(''); setName(''); setPanelOpen(true)
  }
  const openEdit = (id: string) => {
    const b = nav.state.boards.find((x) => x.id === id)
    if (!b) return
    setMode('edit'); setTargetId(id); setIcon(b.icon ?? ''); setName(b.name); setPanelOpen(true); setCtx(null)
  }
  const submit = () => {
    const clean = name.trim()
    if (mode === 'create') nav.addBoard(clean, icon || undefined)
    else if (targetId) nav.renameBoard(targetId, clean || '未命名', icon || undefined)
    setPanelOpen(false)
  }
  const startLong = (e: React.PointerEvent, id: string) => {
    longPress.current = { timer: window.setTimeout(() => {
      if (longPress.current) longPress.current.fired = true
      setCtx({ x: Math.min(e.clientX, window.innerWidth - 150), y: Math.min(e.clientY, window.innerHeight - 110), id })
    }, 480), fired: false, x: e.clientX, y: e.clientY }
  }
  const moveLong = (e: React.PointerEvent) => {
    if (!longPress.current) return
    if (Math.abs(e.clientX - longPress.current.x) > 8 || Math.abs(e.clientY - longPress.current.y) > 8) cancelLong()
  }
  const cancelLong = () => { if (longPress.current) { clearTimeout(longPress.current.timer); longPress.current = null } }
  const clickBoard = (id: string) => {
    if (longPress.current?.fired) { cancelLong(); return }
    cancelLong(); nav.setActiveBoard(id); setPanelOpen(false)
  }

  return (
    <>
      <aside className="wt-rail" ref={rootRef} aria-label="导航分类栏">
        <button className="rail-brand" type="button" title={accountName ? `${accountName}（账号）` : '登录账号'} onClick={onAccount}>
          {accountName ? accountName.trim().charAt(0).toUpperCase() : 'A'}
        </button>
        <nav className="rail-menu">
          {nav.state.boards.map((b) => {
            const Icon = boardIcon(b.icon)
            return (
              <button
                key={b.id}
                className={`rail-item${b.id === nav.state.activeBoardId ? ' rail-item--active' : ''}`}
                type="button"
                title={`${b.name}（长按编辑/删除）`}
                onClick={() => clickBoard(b.id)}
                onPointerDown={(e) => startLong(e, b.id)}
                onPointerMove={moveLong}
                onPointerUp={cancelLong}
                onPointerLeave={cancelLong}
                onPointerCancel={cancelLong}
                onContextMenu={(e) => { e.preventDefault(); setCtx({ x: Math.min(e.clientX, window.innerWidth - 150), y: Math.min(e.clientY, window.innerHeight - 110), id: b.id }) }}
              >
                <Icon sx={{ fontSize: 20 }} />
                <span className="rail-item__label">{b.name}</span>
              </button>
            )
          })}
          <button className={`rail-item rail-item--add${panelOpen && mode === 'create' ? ' rail-item--active' : ''}`} type="button" onClick={openCreate} title="新建分类">
            {panelOpen && mode === 'create' ? <CloseRounded sx={{ fontSize: 20 }} /> : <AddRounded sx={{ fontSize: 20 }} />}
            <span className="rail-item__label">添加</span>
          </button>
        </nav>
        <div className="rail-foot">
          <button className="rail-item" type="button" aria-label="打开设置" title="设置" onClick={onSettings}>
            <SettingsRounded sx={{ fontSize: 20 }} />
          </button>
        </div>
      </aside>

      {ctx && (
        <div className="rail-ctx" role="menu" style={{ left: ctx.x, top: ctx.y }} onContextMenu={(e) => e.preventDefault()}>
          <button className="rail-ctx__item" type="button" onClick={() => openEdit(ctx.id)}><EditRounded sx={{ fontSize: 13 }} /> 编辑分类</button>
          <button className="rail-ctx__item rail-ctx__item--danger" type="button" disabled={nav.state.boards.length <= 1}
            onClick={() => { if (nav.state.boards.length > 1) { nav.removeBoard(ctx.id); setCtx(null) } }}>
            <DeleteRounded sx={{ fontSize: 13 }} /> 删除分类
          </button>
        </div>
      )}

      {panelOpen && (
        <section className="rail-board-panel" aria-label="分类设置" onContextMenu={(e) => e.preventDefault()}>
          <div className="panel-title">分类图标</div>
          <div className="panel-icons">
            {BOARD_ICON_KEYS.map((key) => {
              const Icon = boardIcon(key)
              return (
                <button key={key} className={`panel-icon${icon === key ? ' panel-icon--active' : ''}`} title={key} type="button" onClick={() => setIcon(icon === key ? '' : key)}>
                  <Icon sx={{ fontSize: 19 }} />
                </button>
              )
            })}
          </div>
          <div className="panel-title">分类名称</div>
          <input className="panel-input" value={name} placeholder={mode === 'create' ? '请填写分类名称' : '修改分类名称'} maxLength={12}
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit() }} autoFocus />
          <button className="panel-save" type="button" onClick={submit}>保存</button>
        </section>
      )}
    </>
  )
}
