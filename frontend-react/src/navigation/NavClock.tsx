import { useEffect, useMemo, useState } from 'react'

const WEEK = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

interface Props {
  showSeconds: boolean
  offsetTop: number
  size?: number
  use24h: boolean
  showDate: boolean
  showWeek: boolean
  showLunar: boolean
  bold: boolean
  dateColor?: string
  simple?: boolean
}

export function NavClock({ showSeconds, offsetTop, size = 56, use24h, showDate, showWeek, showLunar, bold, dateColor, simple }: Props) {
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  const time = useMemo(() => {
    const d = now
    const suffix = use24h ? '' : d.getHours() < 12 ? '上午 ' : '下午 '
    const h = use24h ? d.getHours() : (d.getHours() % 12 || 12)
    const hm = `${String(h).padStart(use24h ? 2 : 1, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    return showSeconds ? `${suffix}${hm}:${String(d.getSeconds()).padStart(2, '0')}` : `${suffix}${hm}`
  }, [now, use24h, showSeconds])
  const date = [showDate ? `${now.getMonth() + 1}月${now.getDate()}日` : '', showWeek ? WEEK[now.getDay()] : '', showLunar ? `农历${['正','二','三','四','五','六','七','八','九','十','冬','腊'][now.getMonth()]}月` : '']
    .filter(Boolean).join(' ')
  const mq = typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)').matches : false
  return (
    <div className={`page-clock${simple ? ' page-clock--simple' : ''}`} style={{ marginTop: offsetTop }}>
      <div className="clock-time" style={{ fontSize: mq ? Math.round(size * 0.72) : size, fontWeight: bold ? 800 : 650 }}>{time}</div>
      {!!date && <div className="clock-date" style={dateColor ? { color: dateColor } : undefined}>{date}</div>}
    </div>
  )
}
