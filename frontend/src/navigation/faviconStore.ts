/**
 * favicon 成功结果本地固化存储（IndexedDB）—— 无服务端版 of itab 的「图标固化 OSS」。
 *
 * itab 为什么图标秒开：添加网站时由服务端一次性抓取图标转存到自家图床
 * （files.itab.link / OSS），前端 img 直连自家 CDN + 实时缩放 webp，永远稳定。
 * 我们无服务端，等价方案 = 浏览器本地固化：某候选首次加载成功后异步 fetch
 * （favicon.im / cccyun 等聚合源均允许 CORS）转成 dataURL 存 IndexedDB，
 * 之后每次渲染直接命中本地热缓存，零网络请求、离线可用 —— 等效于把图标
 * 「固化」到设备上。
 *
 * 设计：
 *  - 内存 Map（url → dataURL）做同步热缓存：模块加载即异步全量预热，
 *    预热完成前渲染自然走网络链（首批用户感知不到），成功即双写内存 + IDB；
 *  - TTL 7 天：图标可能更换，超龄条目自动失效重新走链刷新；
 *  - fetch 失败（无 CORS / 404 / 网络错）静默放弃 —— img 本身不受 CORS 限制
 *    已能显示，仅不固化，下次仍走原链；
 *  - 直连站点 /favicon.ico 多数无 CORS 头，自然只固化聚合源候选（图更全质量更高）。
 */

const DB_NAME = 'nav-favicon'
const STORE = 'icons'
/** 固化有效期：7 天后自动过期重新走链（图标可能换版）。 */
export const ICON_TTL = 7 * 24 * 60 * 60 * 1000

export interface CachedIcon {
  /** 链接 url（键）。 */
  url: string
  /** 固化的 dataURL（img 直接可用）。 */
  data: string
  /** 写入时刻。 */
  ts: number
}

/** 同步热缓存：预热完成/写入成功后命中，渲染层零异步成本。 */
const hot = new Map<string, string>()

function decodeSvgDataUrl(data: string): string {
  try {
    if (data.startsWith('data:image/svg+xml;base64,')) {
      return typeof atob === 'function' ? atob(data.slice('data:image/svg+xml;base64,'.length)) : ''
    }
    if (data.startsWith('data:image/svg+xml')) {
      return decodeURIComponent(data.slice(data.indexOf(',') + 1))
    }
  } catch { /* 解码失败：按非 SVG 处理 */ }
  return ''
}

/** 识别 favicon.im 的「灰圈 + 斜体 f」占位 SVG（HTTP 200 假图，曾被固化后一直显示 f）。 */
export function isPlaceholderIconData(data: string): boolean {
  const svg = decodeSvgDataUrl(data).toLowerCase()
  if (!svg.includes('<svg')) return false
  return (
    svg.includes('<circle') && svg.includes('<text') && /<text[^>]*>\s*f\s*<\/text>/.test(svg)
  ) || (svg.includes('viewbox="0 0 100 100"') && svg.includes('#808080'))
}

let opening: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (opening) return opening
  opening = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'url' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return opening
}

/** 模块加载即预热：全量读入内存 Map，过期条目顺带删除。 */
function warm(): void {
  void openDb().then((db) => {
    if (!db) return
    try {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const req = store.openCursor()
      const now = Date.now()
      req.onsuccess = () => {
        const cur = req.result
        if (!cur) return
        const rec = cur.value as CachedIcon
        if (rec?.url && rec?.data && typeof rec.ts === 'number') {
          if (isPlaceholderIconData(rec.data)) cur.delete()
          else if (now - rec.ts < ICON_TTL) hot.set(rec.url, rec.data)
          else cur.delete()
        }
        cur.continue()
      }
    } catch { /* IDB 异常：预热失败仅退回网络链 */ }
  })
}
warm()

/** 命中本地固化的图标（url → dataURL），无则 null。 */
export function getCachedIcon(url: string): string | null {
  const data = hot.get(url)
  if (!data || isPlaceholderIconData(data)) return null
  return data
}

/** 异步 fetch 候选图并固化（onLoad 成功后调用；任何失败静默放弃）。 */
export function cacheIcon(url: string, src: string): void {
  if (!url || !src) return
  void (async () => {
    try {
      const res = await fetch(src, { mode: 'cors', credentials: 'omit' })
      if (!res.ok) return
      const blob = await res.blob()
      if (!blob.type.startsWith('image/') || blob.size > 512 * 1024) return
      const data = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader()
        fr.onload = () => resolve(String(fr.result))
        fr.onerror = () => reject(fr.error)
        fr.readAsDataURL(blob)
      })
      if (isPlaceholderIconData(data)) return
      hot.set(url, data)
      const db = await openDb()
      if (!db) return
      const rec: CachedIcon = { url, data, ts: Date.now() }
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(rec)
    } catch { /* 无 CORS / 网络错：img 已能显示，仅不固化 */ }
  })()
}

/** 供测试重置内存态。 */
export function resetIconCache(): void {
  hot.clear()
}
