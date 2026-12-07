/**
 * 顶部搜索框：多引擎切换（纯网页端，通过新标签页打开搜索结果）。
 * 不使用任何浏览器扩展 API，也不请求自有后端。
 */
import type { SearchEngineId } from './types.ts'
import { withUtmSource } from './metadata.ts'

export interface SearchEngine {
  id: SearchEngineId
  name: string
  /** 图标上显示的短字（真实 logo 加载失败时的兜底） */
  mark: string
  /** 品牌色（兜底文字与品牌图标的强调色） */
  color: string
  /** 官网首页：用服务端 favicon 固化源抓取真实品牌 logo */
  home: string
  /** 占位提示 */
  placeholder: string
  url: (query: string) => string
}

export const SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'baidu',
    name: '百度',
    mark: '百',
    color: '#2932e1',
    home: 'https://www.baidu.com/',
    placeholder: '输入搜索内容',
    url: (q) => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}`,
  },
  {
    id: 'google',
    name: 'Google',
    mark: 'G',
    color: '#4285f4',
    home: 'https://www.google.com/',
    placeholder: 'Search with Google',
    url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'bing',
    name: '必应',
    mark: '必',
    color: '#00809d',
    home: 'https://www.bing.com/',
    placeholder: '搜索一下',
    url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'sogou',
    name: '搜狗',
    mark: '搜',
    color: '#ff7a00',
    home: 'https://www.sogou.com/',
    placeholder: '搜狗搜索',
    url: (q) => `https://www.sogou.com/web?query=${encodeURIComponent(q)}`,
  },
]

export function getSearchEngine(id: string): SearchEngine {
  return SEARCH_ENGINES.find((e) => e.id === id) ?? SEARCH_ENGINES[0]
}

/** 生成搜索 URL；空查询返回 null，避免打开空白标签页。跳转统一带 utm_source。 */
export function buildSearchUrl(engineId: string, query: string): string | null {
  const q = query.trim()
  return q ? withUtmSource(getSearchEngine(engineId).url(q)) : null
}
