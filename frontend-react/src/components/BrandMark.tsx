const LETTERS = ['a', 'l', 's', 'o', 'a', 'p', 'p']
const COLORS = ['#4285F4', '#EA4335', '#FBBC05', '#4285F4', '#34A853', '#EA4335', '#FBBC05']

/** 对齐原站字标：alsoapp 逐字母分色，不使用图形 Logo。 */
export function BrandWordmark({ fontSize = 19 }: { fontSize?: number }) {
  return (
    <span aria-label="alsoapp" style={{
      display: 'inline-flex', alignItems: 'center',
      fontFamily: "'Google Sans','Product Sans',system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif",
      fontWeight: 500, lineHeight: 1, letterSpacing: '0.01em', fontSize, userSelect: 'none',
    }}>
      {LETTERS.map((ch, i) => <span key={i} style={{ color: COLORS[i] }}>{ch}</span>)}
    </span>
  )
}

export function BrandMark() {
  return <BrandWordmark />
}

export function BrandLockup() {
  return <BrandWordmark />
}
