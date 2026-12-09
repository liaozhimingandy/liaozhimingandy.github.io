import { useEffect, useRef, useState } from 'react'
import { CheckRounded, KeyboardArrowDownRounded, SearchRounded } from '@mui/icons-material'
import type { SearchEngineId } from './types'

interface EngineDef {
  id: SearchEngineId
  name: string
  placeholder: string
  url: string
  color: string
  mark: string
  home: string
}

export const SEARCH_ENGINES: EngineDef[] = [
  { id: 'baidu', name: '百度', placeholder: '百度一下，你就知道', url: 'https://www.baidu.com/s?wd=', color: '#2932e1', mark: '百', home: 'https://www.baidu.com/' },
  { id: 'google', name: 'Google', placeholder: 'Google 搜索', url: 'https://www.google.com/search?q=', color: '#4285f4', mark: 'G', home: 'https://www.google.com/' },
  { id: 'bing', name: '必应', placeholder: '必应搜索', url: 'https://www.bing.com/search?q=', color: '#00809d', mark: '必', home: 'https://www.bing.com/' },
  { id: 'sogou', name: '搜狗', placeholder: '搜狗搜索', url: 'https://www.sogou.com/web?query=', color: '#ff7a00', mark: '搜', home: 'https://www.sogou.com/' },
]

/** 品牌真图标：优先服务端 favicon 固化源，失败后换多源，全部失败才退回品牌色短字。 */
function EngineLogo({ engine, size }: { engine: EngineDef; size: number }) {
  const [step, setStep] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const lastHome = useRef(engine.home)
  const host = new URL(engine.home).hostname
  const sources = [`/v1/favicon?host=${encodeURIComponent(host)}`, `https://favicon.im/${host}?larger=true`, `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`]
  useEffect(() => {
    if (lastHome.current === engine.home) return
    lastHome.current = engine.home
    setStep(0)
    setLoaded(false)
  }, [engine.home])
  return (
    <span
      className="wt-search__engine"
      title={engine.name}
      style={{
        width: size,
        height: size,
        flex: 'none',
        position: 'relative',
        display: 'grid',
        placeItems: 'center',
        boxSizing: 'border-box',
        padding: Math.max(2, Math.round(size * 0.1)),
        borderRadius: Math.max(6, Math.round(size * 0.3)),
        overflow: 'hidden',
        background: '#fff',
        border: '1px solid rgba(15,23,42,.08)',
        boxShadow: '0 1px 3px rgba(15,23,42,.1)',
      }}
    >
      <span style={{ fontSize: Math.max(10, Math.round(size * 0.46)), fontWeight: 700, lineHeight: 1, color: engine.color }}>{engine.mark}</span>
      {step < sources.length && (
        <img
          src={sources[step]}
          alt={engine.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={(e) => { if ((e.target as HTMLImageElement).naturalWidth > 0) setLoaded(true) }}
          onError={() => setStep((v) => v + 1)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', opacity: loaded ? 1 : 0, background: '#fff' }}
        />
      )}
    </span>
  )
}

interface Props {
  engine: SearchEngineId
  onEngine: (v: SearchEngineId) => void
  onSearch: (q: string) => void
}

export function NavSearch({ engine, onEngine, onSearch }: Props) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLFormElement>(null)
  const active = SEARCH_ENGINES.find((e) => e.id === engine) ?? SEARCH_ENGINES[0]
  useEffect(() => {
    const click = (e: MouseEvent) => { if (open && root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('click', click)
    return () => document.removeEventListener('click', click)
  }, [open])
  return (
    <form ref={root} className="wt-search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) onSearch(q.trim()) }}>
      <EngineLogo engine={active} size={30} />
      <input className="wt-search__input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={active.placeholder} autoComplete="off" aria-label="搜索" />
      <div className="wt-search__switch">
        <button className="wt-search__submit" type="button" aria-label="切换搜索引擎" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open) }}>
          {!q && <SearchRounded sx={{ fontSize: 18 }} />}
          <KeyboardArrowDownRounded sx={{ fontSize: 16, transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
        </button>
        {open && (
          <div className="wt-search__menu" role="listbox">
            {SEARCH_ENGINES.map((eng) => (
              <button key={eng.id} type="button" role="option" className={`wt-search__option${eng.id === engine ? ' wt-search__option--active' : ''}`} onClick={(e) => { e.stopPropagation(); setOpen(false); onEngine(eng.id) }}>
                <EngineLogo engine={eng} size={22} />
                <span>{eng.name}</span>
                {eng.id === engine && <CheckRounded className="wt-search__check" sx={{ fontSize: 16, marginLeft: 'auto' }} />}
              </button>
            ))}
          </div>
        )}
      </div>
    </form>
  )
}
