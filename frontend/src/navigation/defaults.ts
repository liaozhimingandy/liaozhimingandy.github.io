/**
 * 内置壁纸与默认导航数据。
 * 壁纸用 CSS 渐变实现：零外链、离线可用、切换即时生效；用户上传的壁纸走 storage 的 dataURL。
 */
import type {
  AnniversaryCardData, CardData, DockLink, FolderCardData, HotSearchCardData,
  NavBoard, NavCard, NavSettings, NavState, NoteCardData, OffworkCardData,
  TodoCardData, WeatherCardData, WidgetKind,
} from './types.ts'
import { SIZE_TO_GRID } from './types.ts'

export const STATE_VERSION = 3

/** 新添加组件卡片的初始 data：与「真实添加」完全一致，市场实时预览复用同一份（所见即所得）。 */
export function initialWidgetData(kind: WidgetKind): CardData | undefined {
  switch (kind) {
    case 'note': return { notes: [], updatedAt: Date.now() } satisfies NoteCardData
    case 'todo': return { items: [] } satisfies TodoCardData
    case 'quote': return {}
    case 'anniversary': return {
      title: '重要日子',
      date: new Date().toISOString().slice(0, 10),
      repeatYearly: true,
    } satisfies AnniversaryCardData
    case 'folder': return { links: [] } satisfies FolderCardData
    case 'offwork': return { offworkTime: '18:00' } satisfies OffworkCardData
    case 'weather': return {} satisfies WeatherCardData
    case 'hotsearch': return {} satisfies HotSearchCardData
    default: return undefined
  }
}

/** 生成稳定唯一 id（浏览器与 Node 均可）。 */
export function uid(prefix = 'c'): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return `${prefix}-${c.randomUUID().slice(0, 8)}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export interface BuiltinWallpaper {
  id: string
  name: string
  /** 直接作为 background 样式值 */
  css: string
  /** 缩略图复用同一渐变 */
  thumb: string
}

export const BUILTIN_WALLPAPERS: BuiltinWallpaper[] = [
  {
    id: 'mist',
    name: '雾粉',
    css: 'linear-gradient(135deg,#7e8d9e 0%,#a89a9e 48%,#dfbfc2 100%)',
    thumb: 'linear-gradient(135deg,#7e8d9e,#dfbfc2)',
  },
  {
    id: 'lake',
    name: '湖光',
    css: 'linear-gradient(150deg,#0f3443 0%,#34e89e 100%)',
    thumb: 'linear-gradient(150deg,#0f3443,#34e89e)',
  },
  {
    id: 'aurora',
    name: '极光',
    css: 'linear-gradient(135deg,#0f2027 0%,#203a43 45%,#2c5364 100%)',
    thumb: 'linear-gradient(135deg,#0f2027,#2c5364)',
  },
  {
    id: 'sunset',
    name: '晚霞',
    css: 'linear-gradient(135deg,#ff9a9e 0%,#fecfef 45%,#f6d365 100%)',
    thumb: 'linear-gradient(135deg,#ff9a9e,#f6d365)',
  },
  {
    id: 'mint',
    name: '薄荷',
    css: 'linear-gradient(135deg,#a8edea 0%,#fed6e3 100%)',
    thumb: 'linear-gradient(135deg,#a8edea,#fed6e3)',
  },
  {
    id: 'dusk',
    name: '暮色',
    css: 'linear-gradient(135deg,#2b2d42 0%,#4a4e69 50%,#9a8c98 100%)',
    thumb: 'linear-gradient(135deg,#2b2d42,#9a8c98)',
  },
  {
    id: 'paper',
    name: '素纸',
    css: 'linear-gradient(135deg,#fdfbfb 0%,#ebedee 100%)',
    thumb: 'linear-gradient(135deg,#fdfbfb,#ebedee)',
  },
  {
    id: 'ocean',
    name: '深海',
    css: 'linear-gradient(160deg,#1a2980 0%,#26d0ce 100%)',
    thumb: 'linear-gradient(160deg,#1a2980,#26d0ce)',
  },
]

export function wallpaperCss(id: string, custom?: string, bing?: string): string {
  if (id === 'custom' && custom) return `url("${custom}") center/cover no-repeat`
  if (id === 'bing' && bing) return `url("${bing}") center/cover no-repeat`
  return BUILTIN_WALLPAPERS.find((w) => w.id === id)?.css ?? BUILTIN_WALLPAPERS[0].css
}

/** 底部 Dock 默认入口：仿 WeTab 的「常用应用常驻」体验。favicon 留空由渲染层多源候选链自动解析。 */
export const DEFAULT_DOCK_LINKS: DockLink[] = [
  { title: '也也应用', url: 'https://www.alsoapp.com/' },
  { title: '淘宝', url: 'https://www.taobao.com/' },
  { title: '哔哩哔哩', url: 'https://www.bilibili.com/' },
  { title: '知乎', url: 'https://www.zhihu.com/' },
  { title: 'GitHub', url: 'https://github.com/' },
]

export const DEFAULT_SETTINGS: NavSettings = {
  layout: 'full',
  mode: 'light',
  // 默认 Bing 每日壁纸（用户要求）：壁纸地址由 NavHomeView 启动时自动拉取；
  // 地址未就绪时 wallpaperCss 回落内置渐变，不白屏
  wallpaperId: 'bing',
  overlay: 0.2,
  wallpaperBlur: 0,
  cardOpacity: 0.88,
  cardRadius: 20,
  deskColumns: 0,
  deskGap: 16,
  clockOffset: 24,
  iconSize: 48,
  clockShow: true,
  clockBold: false,
  clockDateColor: '',
  clockShowDate: true,
  clockShowSeconds: true,
  clockUse24h: true,
  clockShowWeek: true,
  clockShowLunar: true,
  clockShowGanzhi: false,
  openLinkNewTab: true,
  autoFocusSearch: false,
  rememberBoard: true,
  loopScroll: true,
  iconFontColor: '',
  iconBgColor: '',
  iconRadius: 12,
  showTooltip: true,
  searchEngine: 'baidu',
  leftDockEnabled: true,
  sidebarExpanded: true,
  bottomDockEnabled: true,
  dockMode: 'independent',
  dockSideBg: '',
  trashEnabled: true,
  sidebarAutoHide: false,
  sidebarPosition: 'left',
  profilePosition: 'left',
  iconBgEnabled: false,
  dockLinks: DEFAULT_DOCK_LINKS.map((item) => ({ ...item })),
}

function linkCard(
  title: string,
  url: string,
  favicon?: string,
): NavCard {
  return {
    id: uid('link'),
    kind: 'link',
    title,
    w: 1,
    h: 1,
    size: 'small',
    data: { url, siteTitle: title, favicon },
  }
}

function widgetCard(widget: WidgetKind, title: string, size: NavCard['size']): NavCard {
  const rect = SIZE_TO_GRID[size ?? 'medium']
  return {
    id: uid('w'),
    kind: 'widget',
    title,
    widget,
    w: rect.w,
    h: rect.h,
    size,
  }
}

/**
 * 默认「首页」画布（WeTab 同款密集流）：cards 数组顺序即展示顺序，
 * 大件小组件排在前（dense 流自动占据顶部带），图标 1x1 跟随自动装箱填满。
 */
function homeBoard(): NavBoard {
  const band: Array<[string, string, string]> = [
    ['哔哩哔哩', 'https://www.bilibili.com/', 'bilibili.com'],
    ['抖音', 'https://www.douyin.com/', 'douyin.com'],
    ['淘宝', 'https://www.taobao.com/', 'taobao.com'],
    ['京东', 'https://www.jd.com/', 'jd.com'],
    ['拼多多', 'https://www.pinduoduo.com/', 'pinduoduo.com'],
    ['美团', 'https://www.meituan.com/', 'meituan.com'],
    ['微博', 'https://weibo.com/', 'weibo.com'],
    ['知乎', 'https://www.zhihu.com/', 'zhihu.com'],
    ['小红书', 'https://www.xiaohongshu.com/', 'xiaohongshu.com'],
    ['网易云音乐', 'https://music.163.com/', 'music.163.com'],
    ['QQ邮箱', 'https://mail.qq.com/', 'mail.qq.com'],
    ['百度网盘', 'https://pan.baidu.com/', 'pan.baidu.com'],
  ]
  const row2: Array<[string, string, string]> = [
    ['腾讯视频', 'https://v.qq.com/', 'v.qq.com'],
    ['爱奇艺', 'https://www.iqiyi.com/', 'iqiyi.com'],
    ['芒果TV', 'https://www.mgtv.com/', 'mgtv.com'],
    ['豆瓣', 'https://www.douban.com/', 'douban.com'],
    ['携程', 'https://www.ctrip.com/', 'ctrip.com'],
    ['12306', 'https://www.12306.cn/', '12306.cn'],
    ['GitHub', 'https://github.com/', 'github.com'],
    ['掘金', 'https://juejin.cn/', 'juejin.cn'],
    ['CSDN', 'https://www.csdn.net/', 'csdn.net'],
    ['V2EX', 'https://www.v2ex.com/', 'v2ex.com'],
    ['SegmentFault', 'https://segmentfault.com/', 'segmentfault.com'],
    ['MDN', 'https://developer.mozilla.org/', 'developer.mozilla.org'],
  ]
  const row3: Array<[string, string, string]> = [
    ['腾讯文档', 'https://docs.qq.com/', 'docs.qq.com'],
    ['石墨文档', 'https://shimo.im/', 'shimo.im'],
    ['Notion', 'https://www.notion.so/', 'notion.so'],
    ['Figma', 'https://www.figma.com/', 'figma.com'],
    ['Canva', 'https://www.canva.cn/', 'canva.cn'],
    ['ProcessOn', 'https://www.processon.com/', 'processon.com'],
    ['DeepSeek', 'https://chat.deepseek.com/', 'deepseek.com'],
    ['Kimi', 'https://kimi.moonshot.cn/', 'kimi.moonshot.cn'],
    ['通义千问', 'https://tongyi.aliyun.com/', 'tongyi.aliyun.com'],
    ['文心一言', 'https://yiyan.baidu.com/', 'yiyan.baidu.com'],
    ['豆包', 'https://www.doubao.com/', 'doubao.com'],
    ['腾讯元宝', 'https://yuanbao.tencent.com/', 'yuanbao.tencent.com'],
  ]
  // favicon 不预存：卡片渲染层按「直连 favicon.ico → 国内服务 → Google 兜底」候选链实时解析
  const cards: NavCard[] = [
    // 大件在前：dense 流自动占据顶部，互相紧贴不穿插
    widgetCard('hotsearch', '热搜', 'large'),      // 2x2
    widgetCard('weather', '天气', 'medium'),       // 2x1
    widgetCard('quote', '每日一言', 'medium'),     // 2x1
    widgetCard('note', '记事本', 'large'),         // 2x2
    // 图标跟随，密集流自动装箱填满空隙
    ...band.map(([t, u]) => linkCard(t, u)),
    ...row2.map(([t, u]) => linkCard(t, u)),
    ...row3.map(([t, u]) => linkCard(t, u)),
  ]
  return { id: uid('board'), name: '首页', cards }
}

/** 分类画布：纯图标网格（每格 1x1），密集流自动对齐成行成列。favicon 由渲染层候选链自动解析。 */
function categoryBoard(name: string, sites: Array<[string, string, string]>): NavBoard {
  const cards: NavCard[] = sites.map(([title, url]) => linkCard(title, url))
  return { id: uid('board'), name, cards }
}

/**
 * 极简初始状态（首次使用可选）：只有一块空「主页」画布 + 空 Dock，
 * 没有任何预置图标与分类，用户自己添加；后续可自由增删分类与卡片。
 */
export function createEmptyState(): NavState {
  const boards: NavBoard[] = [{ id: uid('board'), name: '主页', cards: [] }]
  return {
    version: STATE_VERSION,
    boards,
    activeBoardId: boards[0].id,
    settings: { ...DEFAULT_SETTINGS, dockLinks: [] },
    savedAt: Date.now(),
  }
}

/**
 * 默认初始状态：内置「首页 + AI/娱乐/工具/办公/游戏」默认分类与常用网址，
 * 用户后续可自由自定义（增删卡片、分类、设置均不受限）。
 */
export function createDefaultState(): NavState {
  const boards: NavBoard[] = [
    homeBoard(),
    categoryBoard('AI', [
      ['DeepSeek', 'https://chat.deepseek.com/', 'deepseek.com'],
      ['Kimi', 'https://kimi.moonshot.cn/', 'kimi.moonshot.cn'],
      ['腾讯元宝', 'https://yuanbao.tencent.com/', 'yuanbao.tencent.com'],
      ['通义千问', 'https://tongyi.aliyun.com/', 'tongyi.aliyun.com'],
      ['文心一言', 'https://yiyan.baidu.com/', 'yiyan.baidu.com'],
      ['豆包', 'https://www.doubao.com/', 'doubao.com'],
      ['ChatGPT', 'https://chatgpt.com/', 'chatgpt.com'],
      ['Claude', 'https://claude.ai/', 'claude.ai'],
      ['Gemini', 'https://gemini.google.com/', 'gemini.google.com'],
      ['Poe', 'https://poe.com/', 'poe.com'],
      ['HuggingFace', 'https://huggingface.co/', 'huggingface.co'],
      ['秘塔AI搜索', 'https://metaso.cn/', 'metaso.cn'],
    ]),
    categoryBoard('娱乐', [
      ['哔哩哔哩', 'https://www.bilibili.com/', 'bilibili.com'],
      ['抖音', 'https://www.douyin.com/', 'douyin.com'],
      ['爱奇艺', 'https://www.iqiyi.com/', 'iqiyi.com'],
      ['腾讯视频', 'https://v.qq.com/', 'v.qq.com'],
      ['网易云音乐', 'https://music.163.com/', 'music.163.com'],
      ['QQ音乐', 'https://y.qq.com/', 'y.qq.com'],
      ['优酷', 'https://www.youku.com/', 'youku.com'],
      ['芒果TV', 'https://www.mgtv.com/', 'mgtv.com'],
      ['豆瓣', 'https://www.douban.com/', 'douban.com'],
      ['虎牙直播', 'https://www.huya.com/', 'huya.com'],
      ['斗鱼', 'https://www.douyu.com/', 'douyu.com'],
      ['喜马拉雅', 'https://www.ximalaya.com/', 'ximalaya.com'],
    ]),
    categoryBoard('工具', [
      ['腾讯文档', 'https://docs.qq.com/', 'docs.qq.com'],
      ['GitHub', 'https://github.com/', 'github.com'],
      ['MDN', 'https://developer.mozilla.org/', 'developer.mozilla.org'],
      ['Stack Overflow', 'https://stackoverflow.com/', 'stackoverflow.com'],
      ['Canva', 'https://www.canva.cn/', 'canva.cn'],
      ['ProcessOn', 'https://www.processon.com/', 'processon.com'],
      ['掘金', 'https://juejin.cn/', 'juejin.cn'],
      ['V2EX', 'https://www.v2ex.com/', 'v2ex.com'],
      ['Figma', 'https://www.figma.com/', 'figma.com'],
      ['石墨文档', 'https://shimo.im/', 'shimo.im'],
      ['幕布', 'https://mubu.com/', 'mubu.com'],
      ['DeepL', 'https://www.deepl.com/', 'deepl.com'],
    ]),
    categoryBoard('办公', [
      ['腾讯会议', 'https://meeting.tencent.com/', 'meeting.tencent.com'],
      ['企业微信', 'https://work.weixin.qq.com/', 'work.weixin.qq.com'],
      ['石墨文档', 'https://shimo.im/', 'shimo.im'],
      ['飞书', 'https://www.feishu.cn/', 'feishu.cn'],
      ['钉钉', 'https://www.dingtalk.com/', 'dingtalk.com'],
      ['163邮箱', 'https://mail.163.com/', 'mail.163.com'],
      ['QQ邮箱', 'https://mail.qq.com/', 'mail.qq.com'],
      ['Outlook', 'https://outlook.live.com/', 'outlook.live.com'],
      ['WPS', 'https://www.wps.cn/', 'wps.cn'],
      ['携程商旅', 'https://www.ctrip.com/', 'ctrip.com'],
      ['百度网盘', 'https://pan.baidu.com/', 'pan.baidu.com'],
      ['阿里云盘', 'https://www.alipan.com/', 'alipan.com'],
    ]),
    categoryBoard('游戏', [
      ['Steam', 'https://store.steampowered.com/', 'steampowered.com'],
      ['Epic', 'https://store.epicgames.com/', 'epicgames.com'],
      ['米游社', 'https://www.miyoushe.com/', 'miyoushe.com'],
      ['TapTap', 'https://www.taptap.cn/', 'taptap.cn'],
      ['4399', 'https://www.4399.com/', '4399.com'],
      ['好游快爆', 'https://www.3839.com/', '3839.com'],
      ['原神', 'https://ys.mihoyo.com/', 'mihoyo.com'],
      ['王者荣耀', 'https://pvp.qq.com/', 'pvp.qq.com'],
      ['17173', 'https://www.17173.com/', '17173.com'],
      ['3DM', 'https://www.3dmgame.com/', '3dmgame.com'],
      ['游民星空', 'https://www.gamersky.com/', 'gamersky.com'],
      ['小黑盒', 'https://www.xiaoheihe.cn/', 'xiaoheihe.cn'],
    ]),
  ]
  return {
    version: STATE_VERSION,
    boards,
    activeBoardId: boards[0].id,
    settings: { ...DEFAULT_SETTINGS },
    savedAt: Date.now(),
  }
}

/**
 * 壁纸导出为可下载的 dataURL（右键/长按菜单「下载壁纸」）：
 *  - 自定义壁纸本身就是 dataURL，直接返回；
 *  - 内置壁纸是 CSS linear-gradient，用 canvas 重绘同角度同色标渐变导出 PNG。
 * Node/测试环境无 canvas，抛错由调用方提示。
 */
export async function wallpaperDataUrl(id: string, custom?: string, bing?: string): Promise<string> {
  if (id === 'custom' && custom) return custom
  if (id === 'bing' && bing) {
    // Bing 壁纸是远程 URL：拉图转 dataURL（跨域匿名请求，bing.com 图片带 CORS 头）
    const resp = await fetch(bing)
    if (!resp.ok) throw new Error('Bing 壁纸拉取失败')
    const blob = await resp.blob()
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('当前环境不支持导出壁纸'))
      reader.readAsDataURL(blob)
    })
  }
  const css = BUILTIN_WALLPAPERS.find((w) => w.id === id)?.css ?? BUILTIN_WALLPAPERS[0].css
  return gradientToDataUrl(css)
}

/** 解析本项目内置的 `linear-gradient(<angle>deg,c1 p%,c2 p%…)` 并重绘到 canvas。 */
function gradientToDataUrl(css: string, width = 1280, height = 800): string {
  if (typeof document === 'undefined') throw new Error('当前环境不支持导出壁纸')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前环境不支持导出壁纸')

  // 解析角度与色标（内置壁纸均为 deg + hex + 可选百分比的简单格式）
  const angleMatch = css.match(/linear-gradient\(\s*(-?[\d.]+)deg/i)
  const angleDeg = angleMatch ? Number(angleMatch[1]) : 135
  const stops: Array<{ color: string; pos: number }> = []
  const stopRe = /(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*([\d.]+)?%/g
  let m: RegExpExecArray | null
  while ((m = stopRe.exec(css)) !== null) {
    stops.push({ color: m[1], pos: m[2] !== undefined ? Number(m[2]) / 100 : stops.length / 2 })
  }
  if (!stops.length) throw new Error('壁纸格式不支持导出')

  // CSS 渐变线：0deg 朝上，90deg 朝右；按盒子尺寸计算渐变线长度
  const rad = (angleDeg * Math.PI) / 180
  const lineLen = Math.abs(width * Math.sin(rad)) + Math.abs(height * Math.cos(rad))
  const cx = width / 2
  const cy = height / 2
  const dx = Math.sin(rad)
  const dy = -Math.cos(rad)
  const grad = ctx.createLinearGradient(
    cx - (dx * lineLen) / 2, cy - (dy * lineLen) / 2,
    cx + (dx * lineLen) / 2, cy + (dy * lineLen) / 2,
  )
  for (const s of stops) grad.addColorStop(Math.min(1, Math.max(0, s.pos)), s.color)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height)
  return canvas.toDataURL('image/png')
}
