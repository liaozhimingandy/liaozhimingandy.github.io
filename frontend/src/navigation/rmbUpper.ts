/**
 * 人民币金额 → 中文大写（对标「数字大写转换」工具：12 → 壹拾贰圆整）。
 * 规则（央行惯例）：数字 零壹贰叁肆伍陆柒捌玖；位 拾佰仟；组 万/亿；
 * 角分位：角后无分写「整」，角为零分有值时补「零」衔接；负数前缀「负」。
 * 纯字符串实现（不走 Number），超大金额不丢精度；整数上限 12 位（千亿级）。
 */
const DIGITS = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
const IN_UNITS = ['', '拾', '佰', '仟']
const GROUP_UNITS = ['', '万', '亿']

/** 整数加一（字符串进位，用于角分四舍五入进位到元）。 */
function addOne(s: string): string {
  const arr = s.split('')
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i] < '9') { arr[i] = String(+arr[i] + 1); return arr.join('') }
    arr[i] = '0'
  }
  return '1' + arr.join('')
}

/**
 * 四位一组转中文：组内零合并、组尾零舍弃；前导零不进 text，
 * 用 leadingZero 标记返回，由组间统一合并成一个「零」（跨组衔接）。
 */
function fourToCn(group: string): { text: string; allZero: boolean; leadingZero: boolean } {
  const trimmed = group.replace(/^0+/, '')
  const leadingZero = trimmed.length !== group.length
  if (!trimmed) return { text: '', allZero: true, leadingZero: false }
  let out = ''
  let zeroPending = false
  for (let i = 0; i < trimmed.length; i++) {
    const d = +trimmed[i]
    const unit = IN_UNITS[trimmed.length - 1 - i]
    if (d === 0) {
      zeroPending = true
    } else {
      if (zeroPending) { out += '零'; zeroPending = false }
      out += DIGITS[d] + unit
    }
  }
  return { text: out, allZero: false, leadingZero }
}

/** 整数部分（去前导零）转中文，四位分组 + 万/亿组单位，组间零合并。 */
function intToCn(intStr: string): string {
  const s = intStr.replace(/^0+/, '') || '0'
  if (s === '0') return '零'
  const groups: string[] = []
  for (let i = s.length; i > 0; i -= 4) groups.unshift(s.slice(Math.max(0, i - 4), i))
  let out = ''
  let needZero = false
  groups.forEach((g, gi) => {
    const gu = GROUP_UNITS[groups.length - 1 - gi] ?? ''
    const { text, allZero, leadingZero } = fourToCn(g)
    if (allZero) { if (out) needZero = true; return }
    if (out && (needZero || leadingZero)) out += '零'
    needZero = false
    out += text + gu
  })
  return out
}

/** 小数位四舍五入到两位（角分）：返回 [整数串, 两位小数串]，进位可能波及整数。 */
function roundTo2(intStr: string, decRaw: string): [string, string] {
  if (decRaw.length <= 2) return [intStr, decRaw.padEnd(2, '0')]
  const d = decRaw.slice(0, 2).split('').map(Number)
  let carry = +(decRaw[2] || 0) >= 5 ? 1 : 0
  for (let i = 1; i >= 0 && carry; i--) {
    const v = d[i] + carry
    if (v >= 10) { d[i] = 0; carry = 1 } else { d[i] = v; carry = 0 }
  }
  return [carry ? addOne(intStr) : intStr, d.join('')]
}

/**
 * 金额转中文大写。非法输入返回空串（组件侧显示占位）。
 * 例：12 → 壹拾贰圆整；12.5 → 壹拾贰圆伍角整；12.34 → 壹拾贰圆叁角肆分；
 *     0.03 → 零圆零叁分；1050 → 壹仟零伍拾圆整；-3.2 → 负叁圆贰角整。
 */
export function rmbUpper(raw: string | number): string {
  const str = String(raw).trim().replace(/[,，\s]/g, '')
  if (!str || str === '-' || str === '.') return ''
  const neg = str.startsWith('-')
  const body = neg ? str.slice(1) : str
  if (!/^\d{1,12}(\.\d+)?$/.test(body)) return ''
  const [intRaw, decRaw = ''] = body.split('.')
  const [intPart, dec] = roundTo2(intRaw, decRaw)
  const jiao = +dec[0]
  const fen = +dec[1]
  let out = intToCn(intPart) + '圆'
  if (jiao === 0 && fen === 0) {
    out += '整'
  } else if (jiao > 0) {
    out += DIGITS[jiao] + '角'
    out += fen > 0 ? DIGITS[fen] + '分' : '整'
  } else {
    out += '零' + DIGITS[fen] + '分'
  }
  return (neg ? '负' : '') + out
}
