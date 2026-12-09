import { useEffect, useRef, useState } from 'react'
import { CheckRounded, KeyboardArrowDownRounded, SearchRounded } from '@mui/icons-material'
import type { SearchEngineId } from './types'

export const SEARCH_ENGINES: Array<{ id: SearchEngineId; name: string; placeholder: string; url: string; color: string; letter: string }> = [
  { id: 'baidu', name: '百度', placeholder: '百度一下，你就知道', url: 'https://www.baidu.com/s?wd=', color: '#2932e1', letter: '百' },
  { id: 'google', name: 'Google', placeholder: 'Google 搜索', url: 'https://www.google.com/search?q=', color: '#4285f4', letter: 'G' },
  { id: 'bing', name: '必应', placeholder: '必应搜索', url: 'https://www.bing.com/search?q=', color: '#008373', letter: '必' },
  { id: 'sogou', name: '搜狗', placeholder: '搜狗搜索', url: 'https://www.sogou.com/web?query=', color: '#fb6022', letter: '搜' },
]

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
      <span className="wt-search__engine" style={{ width: 30, height: 30, borderRadius: 9, display: 'grid', placeItems: 'center', background: active.color, color: '#fff', fontWeight: 700, fontSize: 14 }}>{active.letter}</span>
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
                <span style={{ width: 22, height: 22, borderRadius: 7, display: 'grid', placeItems: 'center', background: eng.color, color: '#fff', fontSize: 11, fontWeight: 700 }}>{eng.letter}</span>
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
