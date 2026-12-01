/**
 * TabPlus 在线标签仓库数据源（组件市场「在线添加」）：
 *  - 首选后端：GET {api}/v1/nav-home/link-store（tool_configs: nav_home/link-store 种子行，
 *    数据入库后前端自动加载，不再每次直连 tabplus；公开只读端点，无需登录）；
 *  - 回退源：GET https://web.tabplus.cn/LinkStore/list?page=N（CORS 全开放，逐页拉全）；
 *  - 分类：数据自带的 category 字段（后端种子已按关键词规则归类），回退源本地重新归类；
 *  - 仅保留 http(s) 网址（TabPlus 内部应用路由如 /noteApp 无法直接添加，过滤掉）。
 */
import { cloudConfig } from '@/config.ts'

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

/** 分类 chips（顺序对齐 TabPlus 市场页）。 */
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

/** 关键词分类规则：按顺序命中即归类（放在前面的优先级高）。 */
const CATEGORY_RULES: Array<[Exclude<StoreCategoryId, 'all'>, RegExp]> = [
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

function categorize(raw: { name?: string; tips?: string; url?: string; app?: number }): StoreCategoryId {
  const text = `${raw.name ?? ''} ${raw.tips ?? ''} ${raw.url ?? ''}`
  if (raw.app === 1) return 'system'
  for (const [id, re] of CATEGORY_RULES) {
    if (re.test(text)) return id
  }
  return 'other'
}

interface RawStoreItem {
  id?: number
  name?: string
  src?: string
  url?: string
  tips?: string
  hot?: number
  install_num?: number
}

function mapItem(raw: RawStoreItem): StoreLink | null {
  const url = typeof raw.url === 'string' ? raw.url : ''
  if (!/^https?:\/\//i.test(url)) return null // TabPlus 内部路由应用，无法直接打开
  const src = typeof raw.src === 'string' && raw.src ? raw.src : ''
  return {
    id: typeof raw.id === 'number' ? raw.id : 0,
    name: raw.name ?? url,
    desc: raw.tips ?? '',
    url,
    icon: src ? `${STORE_BASE}${src.startsWith('/') ? '' : '/'}${src}` : '',
    hot: raw.hot === 1,
    installNum: typeof raw.install_num === 'number' ? raw.install_num : 0,
    category: categorize(raw),
  }
}

async function fetchPage(page: number): Promise<{ items: StoreLink[]; lastPage: number }> {
  const res = await fetch(`${STORE_BASE}/LinkStore/list?page=${page}&timestamp=${Date.now()}`)
  if (!res.ok) throw new Error(`加载失败（HTTP ${res.status}）`)
  const json = (await res.json()) as {
    code?: number
    data?: { data?: RawStoreItem[]; last_page?: number }
  }
  const list = json?.data?.data
  if (!Array.isArray(list)) throw new Error('数据格式异常')
  return {
    items: list.map(mapItem).filter((x): x is StoreLink => x !== null),
    lastPage: Number(json?.data?.last_page) || 1,
  }
}

let cache: StoreLink[] | null = null

/** 值形状守卫：后端 value.items 必须是合法 StoreLink 数组才算加载成功。 */
function asStoreLinks(value: unknown): StoreLink[] | null {
  if (!Array.isArray(value)) return null
  const items: StoreLink[] = []
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) continue
    const r = raw as Partial<StoreLink>
    if (typeof r.url !== 'string' || !/^https?:\/\//i.test(r.url)) continue
    if (typeof r.name !== 'string' || typeof r.category !== 'string') continue
    items.push({
      id: typeof r.id === 'number' ? r.id : 0,
      name: r.name,
      desc: typeof r.desc === 'string' ? r.desc : '',
      url: r.url,
      icon: typeof r.icon === 'string' ? r.icon : '',
      hot: r.hot === true,
      installNum: typeof r.installNum === 'number' ? r.installNum : 0,
      category: r.category as StoreLink['category'],
    })
  }
  return items.length ? items : null
}

/** 首选后端公开端点（tool_configs 入库数据）；任何失败返回 null 交回退源。 */
async function fetchFromBackend(): Promise<StoreLink[] | null> {
  try {
    const base = cloudConfig().apiBase.replace(/\/+$/, '')
    const res = await fetch(`${base}/v1/nav-home/link-store`)
    if (!res.ok) return null
    const json = (await res.json()) as { value?: { items?: unknown } }
    return asStoreLinks(json?.value?.items) ?? null
  } catch {
    return null
  }
}

/** 拉取全量在线标签（后端优先 → tabplus 回退；模块级缓存，重试可强制刷新）。 */
export async function fetchLinkStore(force = false): Promise<StoreLink[]> {
  if (cache && !force) return cache
  const fromBackend = await fetchFromBackend()
  if (fromBackend) {
    cache = fromBackend
    return fromBackend
  }
  const first = await fetchPage(1)
  const rest = first.lastPage > 1
    ? await Promise.all(
      Array.from({ length: first.lastPage - 1 }, (_, i) => fetchPage(i + 2)),
    )
    : []
  const all = [...first.items, ...rest.flatMap((r) => r.items)]
  if (!all.length) throw new Error('在线标签仓库为空')
  cache = all
  return all
}
