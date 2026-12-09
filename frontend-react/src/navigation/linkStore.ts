/** 在线标签仓库（组件市场「在线添加」）：后端端点优先，TabPlus 回退。 */
import { cloudConfig } from '@/core/config'

const STORE_BASE = 'https://web.tabplus.cn'

export interface StoreLink {
  id: number
  name: string
  desc: string
  url: string
  icon: string
  hot: boolean
  installNum: number
  category: StoreCategoryId
}

export type StoreCategoryId =
  | 'all' | 'system' | 'ai' | 'social' | 'ent' | 'shop'
  | 'office' | 'design' | 'tool' | 'game' | 'other'

export const STORE_CATEGORIES: Array<{ id: StoreCategoryId; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'system', label: '系统' },
  { id: 'ai', label: '智能AI' },
  { id: 'social', label: '社交资讯' },
  { id: 'ent', label: '娱乐' },
  { id: 'shop', label: '购物' },
  { id: 'office', label: '办公' },
  { id: 'design', label: '设计' },
  { id: 'tool', label: '工具' },
  { id: 'game', label: '游戏' },
  { id: 'other', label: '其他' },
]

const RULES: Array<[Exclude<StoreCategoryId, 'all'>, RegExp]> = [
  ['ai', /ai|gpt|chat|bot|翻译|智能|写作|绘图|绘画|语音|机器|copilot|文心|通义|kimi|豆包|gemini|claude|prompt|diffusion/i],
  ['game', /game|游戏|steam|epic|switch|playstation|xbox|原神|宝可梦|poke|minecraft|roblox/i],
  ['social', /微博|知乎|豆瓣|头条|微信|公众号|社区|论坛|twitter|x\.com|facebook|instagram|reddit|telegram|资讯|新闻|报纸|radio/i],
  ['ent', /音乐|视频|影视|追剧|直播|动漫|漫画|娱乐|追番|spotify|youtube|bilibili|netflix|抖音|tiktok|iqiyi|youku|movie|tv/i],
  ['shop', /淘宝|京东|天猫|拼多多|闲鱼|商城|购物|优惠|亚马逊|amazon|taobao|jd\.com|电商/i],
  ['design', /设计|figma|photo|图片|图库|icon|图标|sketch|dribbble|配色|壁纸|ps |canva|素材|字体/i],
  ['office', /文档|协作|表格|笔记|邮件|钉钉|飞书|办公|notion|语雀|trello|slack|日历|日程|todo|待办|会议|word|excel|wps/i],
  ['tool', /工具|网盘|云盘|转换|下载|压缩|浏览器|邮箱|云|时间|计时|天气|搜索|导航|speed|测速|解析|whois|ip/i],
  ['system', /记事本|计算器|时钟|便签|系统|设置|文件|清理/i],
]

interface RawItem {
  id?: number
  name?: string
  src?: string
  url?: string
  tips?: string
  hot?: number
  install_num?: number
  app?: number
}

function categorize(raw: RawItem): StoreCategoryId {
  const text = `${raw.name ?? ''} ${raw.tips ?? ''} ${raw.url ?? ''}`
  if (raw.app === 1) return 'system'
  for (const [id, re] of RULES) if (re.test(text)) return id
  return 'other'
}

function mapItem(raw: RawItem): StoreLink | null {
  if (typeof raw.url !== 'string' || !/^https?:\/\//i.test(raw.url)) return null
  const src = typeof raw.src === 'string' ? raw.src : ''
  return {
    id: typeof raw.id === 'number' ? raw.id : 0,
    name: raw.name ?? raw.url,
    desc: raw.tips ?? '',
    url: raw.url,
    icon: src ? `${STORE_BASE}${src.startsWith('/') ? '' : '/'}${src}` : '',
    hot: raw.hot === 1,
    installNum: typeof raw.install_num === 'number' ? raw.install_num : 0,
    category: categorize(raw),
  }
}

async function fetchPage(page: number): Promise<{ items: StoreLink[]; lastPage: number }> {
  const res = await fetch(`${STORE_BASE}/LinkStore/list?page=${page}&timestamp=${Date.now()}`)
  if (!res.ok) throw new Error(`在线标签加载失败（HTTP ${res.status}）`)
  const json = await res.json() as { data?: { data?: RawItem[]; last_page?: number } }
  const list = json.data?.data
  if (!Array.isArray(list)) throw new Error('在线标签数据格式异常')
  return {
    items: list.map(mapItem).filter((x): x is StoreLink => !!x),
    lastPage: Number(json.data?.last_page) || 1,
  }
}

let cache: StoreLink[] | null = null

function asStoreLinks(value: unknown): StoreLink[] | null {
  if (!Array.isArray(value)) return null
  const items = value.filter((x): x is StoreLink => !!x && typeof x === 'object' && typeof (x as StoreLink).url === 'string' && /^https?:\/\//i.test((x as StoreLink).url))
  return items.length ? items : null
}

export async function fetchLinkStore(force = false): Promise<StoreLink[]> {
  if (cache && !force) return cache
  try {
    const base = cloudConfig().apiBase.replace(/\/+$/, '')
    const res = await fetch(`${base}/v1/nav-home/link-store`, { signal: AbortSignal.timeout(15000) })
    if (res.ok) {
      const json = await res.json() as { value?: { items?: unknown } }
      const fromBackend = asStoreLinks(json.value?.items)
      if (fromBackend) {
        cache = fromBackend
        return fromBackend
      }
    }
  } catch { /* 回落 TabPlus */ }
  const first = await fetchPage(1)
  const pages = first.lastPage > 1
    ? await Promise.all(Array.from({ length: first.lastPage - 1 }, (_, i) => fetchPage(i + 2)))
    : []
  const all = [...first.items, ...pages.flatMap((p) => p.items)]
  if (!all.length) throw new Error('在线标签仓库为空')
  cache = all
  return all
}
