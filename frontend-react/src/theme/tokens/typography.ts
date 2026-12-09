/** 字体角色：优先沿用站点既有 Source Han Sans 栈，不引入新字体文件。 */
export const fontFamily = [
  'Source Han Sans SC VF',
  'PingFang SC',
  'Microsoft YaHei',
  'system-ui',
  '-apple-system',
  'Segoe UI',
  'sans-serif',
].join(', ')

export const fontMono = [
  'JetBrains Mono',
  'SFMono-Regular',
  'Consolas',
  'monospace',
].join(', ')

export const typography = {
  fontFamily,
  h1: { fontSize: '2rem', lineHeight: 1.25, fontWeight: 650, letterSpacing: '-0.02em' },
  h2: { fontSize: '1.5rem', lineHeight: 1.3, fontWeight: 650, letterSpacing: '-0.01em' },
  h3: { fontSize: '1.25rem', lineHeight: 1.35, fontWeight: 600 },
  h4: { fontSize: '1.125rem', lineHeight: 1.4, fontWeight: 600 },
  h5: { fontSize: '1rem', lineHeight: 1.4, fontWeight: 600 },
  h6: { fontSize: '0.9375rem', lineHeight: 1.45, fontWeight: 600 },
  subtitle1: { fontSize: '0.9375rem', lineHeight: 1.5, fontWeight: 500 },
  subtitle2: { fontSize: '0.875rem', lineHeight: 1.5, fontWeight: 500 },
  body1: { fontSize: '0.9375rem', lineHeight: 1.6 },
  body2: { fontSize: '0.875rem', lineHeight: 1.6 },
  caption: { fontSize: '0.75rem', lineHeight: 1.5 },
  button: { fontSize: '0.875rem', fontWeight: 600, textTransform: 'none', letterSpacing: 0 },
  overline: { fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.08em' },
}
