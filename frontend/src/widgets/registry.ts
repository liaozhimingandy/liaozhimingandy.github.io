/**
 * 小组件注册表：把「云端卡片声明的组件版本」和「本地真正加载的 JS」解耦。
 *
 * 为什么需要它：
 * 云同步会把卡片配置（含 widgetVersion）从旧设备/新设备之间来回同步。如果云端
 * 写着 v2，而当前设备只发布了 v1，直接按 v2 去远程加载脚本会有两个问题：
 * 1) 脚本不存在 → import 失败 → 组件白屏；
 * 2) 远程加载任意 URL 有安全和供应链风险。
 *
 * 因此云端只存版本号与业务数据，不存脚本地址；本地注册表负责选择：
 * 精确版本 > 低于期望的最高版本（降级）> 占位提示。绝不白屏。
 *
 * 多版本共存时 tag 必须不同（如 `also-weather` / `also-weather-v2`），因为
 * 同一个 tag 重复 `customElements.define()` 会抛 NotSupportedError。
 */
export type WidgetKey = 'weather' | 'clock'

export interface WidgetVersionEntry {
  version: number
  tag: string
  /** 静态 import() 字面量，Vite 才能做代码分割与产物分析 */
  load: () => Promise<unknown>
}

export interface ResolvedWidget extends WidgetVersionEntry {
  key: WidgetKey
  /** 云端期望的版本（未声明时为 undefined） */
  requested?: number
  /** true 表示没找到精确版本，已降级到更低的本地版本 */
  degraded: boolean
}

const REGISTRY: Record<WidgetKey, WidgetVersionEntry[]> = {
  weather: [
    {
      version: 1,
      tag: 'also-weather',
      load: () => import('./also-weather.ts'),
    },
  ],
  clock: [
    {
      version: 1,
      tag: 'also-clock',
      load: () => import('./also-clock.ts'),
    },
  ],
}

/**
 * 选择本地可用的版本。没有匹配版本时返回 null，由宿主渲染占位卡片。
 * `requested` 非法（NaN/负数）时按「未声明」处理，使用最新版本。
 */
export function resolveWidget(key: WidgetKey, requested?: number): ResolvedWidget | null {
  const versions = [...(REGISTRY[key] ?? [])].sort((a, b) => b.version - a.version)
  if (versions.length === 0) return null

  const wanted = typeof requested === 'number' && Number.isFinite(requested) && requested > 0
    ? Math.floor(requested)
    : undefined

  if (wanted == undefined) {
    const latest = versions[0]
    return latest ? { ...latest, key, degraded: false } : null
  }

  const exact = versions.find((item) => item.version === wanted)
  if (exact) return { ...exact, key, requested: wanted, degraded: false }

  // 云端要求更高版本但本地没有：降级到 <= wanted 的最高版本，保证有内容
  const fallback = versions.find((item) => item.version <= wanted)
  if (fallback) return { ...fallback, key, requested: wanted, degraded: true }

  // 云端要求比本地最旧版本还低（例如回滚到了已删除版本）：返回 null，显示占位
  return null
}
