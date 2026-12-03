/**
 * 农历/干支纯函数（无框架、无浏览器全局依赖）。
 *
 * 放在 shared 而不是 navigation 下，是为了让 Lit 小组件可以独立打包：
 * 第三方开发者复制 widget 目录时，不需要连带引入 Vue 导航应用里的任何模块。
 */

const DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']

/** 把 1~30 转成「初一 / 十五 / 廿三 / 三十」。 */
export function chineseDay(day: number): string {
  if (day <= 0 || day > 30) return ''
  if (day === 10) return '初十'
  if (day === 20) return '二十'
  if (day === 30) return '三十'
  if (day < 10) return `初${DIGITS[day]}`
  if (day < 20) return `十${DIGITS[day - 10]}`
  return `廿${DIGITS[day - 20]}`
}

/** 返回「农历十月廿二」形式的文本；格式化失败返回空串。 */
export function lunarText(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      month: 'long', day: 'numeric',
    }).formatToParts(date)
    const month = parts.find((p) => p.type === 'month')?.value ?? ''
    const day = Number(parts.find((p) => p.type === 'day')?.value ?? 0)
    if (!month || !day) return ''
    return `农历${month}${chineseDay(day)}`
  } catch {
    return ''
  }
}

const GAN = '甲乙丙丁戊己庚辛壬癸'
const ZHI = '子丑寅卯辰巳午未申酉戌亥'
const ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪']

/**
 * 干支纪年 + 生肖（如「乙巳年·蛇」）。
 * 说明：按公历年偏移推算（公元 4 年为甲子年），对展示场景足够；
 * 严格按农历年立春切换的版本需要完整农历表，暂不引入。
 */
export function ganzhiText(date: Date = new Date()): string {
  const y = date.getFullYear()
  const idx = ((y - 4) % 60 + 60) % 60
  return `${GAN[idx % 10]}${ZHI[idx % 12]}年·${ZODIAC[idx % 12]}`
}
