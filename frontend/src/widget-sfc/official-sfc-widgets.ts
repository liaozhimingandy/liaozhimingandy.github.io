/**
 * 官方 12 个组件的 SFC 加载入口。
 *
 * 这里的 key / id / tag / manifest 仍以 official-widgets.ts 为唯一元数据源；
 * 本文件只负责把 Registry 的 loader 指向编译后的 .widget 产物。
 */
import type { OfficialWidgetKey } from '../widgets/official-widgets.ts'

export const OFFICIAL_SFC_LOADERS: Record<OfficialWidgetKey, () => Promise<unknown>> = {
  clock: () => import('./official/clock-sfc.ts'),
  weather: () => import('./official/weather-sfc.ts'),
  hotsearch: () => import('./official/hotsearch-sfc.ts'),
  note: () => import('./official/note-sfc.ts'),
  anniversary: () => import('./official/anniversary-sfc.ts'),
  folder: () => import('./official/folder-sfc.ts'),
  todo: () => import('./official/todo-sfc.ts'),
  ai: () => import('./official/ai-sfc.ts'),
  quote: () => import('./official/quote-sfc.ts'),
  offwork: () => import('./official/offwork-sfc.ts'),
  bigclock: () => import('./official/bigclock-sfc.ts'),
  numcn: () => import('./official/numcn-sfc.ts'),
}
