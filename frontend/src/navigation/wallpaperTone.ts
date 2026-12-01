/**
 * 壁纸明暗检测（时钟等壁纸上的文字自适应颜色）：
 *  - 内置渐变壁纸：解析 CSS linear-gradient 色标，按色标均值估亮度；
 *  - 图片壁纸（自定义 dataURL / Bing / 远程图）：缩绘到小 canvas 采样平均亮度；
 *  - 叠加页面暗色蒙层（overlay）后的有效亮度 > 0.62 视为「亮壁纸」→ 用深色文字，
 *    否则保持白色文字；任何一步失败回退深色（白字），维持历史观感。
 * 结果按壁纸样式值缓存，切换壁纸时才重新检测。
 */

export type WallpaperTone = 'light' | 'dark'

/** 亮壁纸判定阈值：有效亮度（WCAG 线性 0~1）高于该值时壁纸偏亮，文字应改用深色。
 *  校准：晚霞 0.556 / 素纸 0.905 / 薄荷 0.872 → light；雾粉 0.379 / 极光等 → dark。 */
const BRIGHT_THRESHOLD = 0.47

/** sRGB 通道 → 线性亮度（WCAG 相对亮度，输入 0~1）。 */
function channelLum(c: number): number {
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function rgbLuminance(r: number, g: number, b: number): number {
  return 0.2126 * channelLum(r) + 0.7152 * channelLum(g) + 0.0722 * channelLum(b)
}

/** 解析 `#rgb/#rrggbb/rgb()/rgba()` 颜色字符串为 [r,g,b]（0~255）。 */
function parseColor(input: string): [number, number, number] | null {
  const value = input.trim()
  let m = value.match(/^#([0-9a-fA-F]{3})$/)
  if (m) {
    const [r, g, b] = m[1]!.split('').map((ch) => parseInt(ch + ch, 16) / 255)
    return [r!, g!, b!]
  }
  m = value.match(/^#([0-9a-fA-F]{6})/)
  if (m) {
    const n = parseInt(m[1]!, 16)
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
  }
  m = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/)
  if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255]
  return null
}

/** 内置渐变壁纸：色标均值估亮度。 */
function gradientLuminance(css: string): number | null {
  const stops: Array<[number, number, number]> = []
  const re = /(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(css)) !== null) {
    const rgb = parseColor(m[1])
    if (rgb) stops.push(rgb)
  }
  if (!stops.length) return null
  const avg = stops
    .reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]], [0, 0, 0])
    .map((v) => v / stops.length)
  return rgbLuminance(avg[0]!, avg[1]!, avg[2]!)
}

/** 图片壁纸：缩绘采样平均亮度；跨域污染 / 加载失败抛错由调用方兜底。 */
function imageLuminance(src: string): Promise<number> {
  return new Promise((resolve, reject) => {
    if (typeof Image !== 'function' || typeof document === 'undefined') {
      reject(new Error('当前环境不支持采样'))
      return
    }
    const img = new Image()
    if (/^https?:\/\//i.test(src)) img.crossOrigin = 'anonymous' // Bing 源 CORS 全开；失败走 reject 兜底
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 32
        canvas.height = 32
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('no 2d context')
        // cover 语义：取中部区域缩绘，避免边缘留白干扰
        ctx.drawImage(img, 0, 0, 32, 32)
        const { data } = ctx.getImageData(0, 0, 32, 32)
        let r = 0, g = 0, b = 0, n = 0
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3]! < 16) continue
          r += data[i]! / 255; g += data[i + 1]! / 255; b += data[i + 2]! / 255; n++
        }
        if (!n) throw new Error('empty pixels')
        resolve(rgbLuminance(r / n, g / n, b / n))
      } catch (e) {
        reject(e instanceof Error ? e : new Error('canvas 采样失败'))
      }
    }
    img.onerror = () => reject(new Error('壁纸加载失败'))
    img.src = src
  })
}

const cache = new Map<string, Promise<WallpaperTone>>()

/**
 * 检测壁纸明暗（含暗色蒙层补偿）。backgroundCss 是 backgroundStyle 的样式值；
 * overlayAlpha 是页面暗色蒙层透明度（黑蒙层按 (1-a) 压低亮度）。
 */
export function detectWallpaperTone(backgroundCss: string, overlayAlpha = 0): Promise<WallpaperTone> {
  const key = `${backgroundCss}|${overlayAlpha}`
  const hit = cache.get(key)
  if (hit) return hit
  const task = (async (): Promise<WallpaperTone> => {
    try {
      let luminance: number | null
      const urlMatch = backgroundCss.match(/url\(["']?(.*?)["']?\)/)
      if (urlMatch) {
        luminance = await imageLuminance(urlMatch[1]!)
      } else if (/gradient/i.test(backgroundCss)) {
        luminance = gradientLuminance(backgroundCss)
      } else {
        luminance = null
      }
      if (luminance === null) return 'dark'
      const effective = luminance * (1 - Math.min(1, Math.max(0, overlayAlpha)))
      return effective > BRIGHT_THRESHOLD ? 'light' : 'dark'
    } catch {
      return 'dark' // 检测失败保持白字（历史默认观感）
    }
  })()
  cache.set(key, task)
  if (cache.size > 24) {
    const first = cache.keys().next().value
    if (first !== undefined && first !== key) cache.delete(first)
  }
  return task
}

/** 供测试重置缓存。 */
export function resetToneCache(): void {
  cache.clear()
}
