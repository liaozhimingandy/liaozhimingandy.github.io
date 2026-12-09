/**
 * 内置 Widget Registry（P1）
 *
 * 只负责官方组件的 Manifest、版本、tag、加载入口与版本解析；
 * 不负责实例生命周期、页面布局、持久化、市场审核或权限执行。
 *
 * Custom Elements 限制：
 *  - 同一个 tag 不能重复 define；
 *  - 已注册元素不能正常注销；
 *  - 因此多版本并存必须使用不同 tag，P1 只发布 v1，规则由 validateWidgetRegistry 强制。
 */
import type {
  WidgetId,
  WidgetManifest,
  WidgetPlatform,
  WidgetVersionRef,
} from './widget-contract.ts'
import {
  WIDGET_SDK_VERSION,
  compareSemver,
  isManifestCompatible,
  isSemver,
  legacyVersionToSemver,
  parseSemver,
} from './widget-contract.ts'
import {
  OFFICIAL_WIDGETS,
  officialWidgetById,
  officialWidgetByKey,
  type OfficialWidgetKey,
  type OfficialWidgetDefinition,
} from './official-widgets.ts'
import {
  SFC_WIDGETS,
  sfcWidgetById,
  sfcWidgetByKey,
  type SfcWidgetKey,
} from '../widget-sfc/sfc-widgets.ts'
import { OFFICIAL_SFC_LOADERS } from '../widget-sfc/official-sfc-widgets.ts'

export type WidgetKey = OfficialWidgetKey | SfcWidgetKey

export interface WidgetVersionEntry {
  manifest: WidgetManifest
  /** 旧数字版本，供 NavCard.widgetVersion 兼容映射。 */
  legacyVersion: number
  tag: string
  load: () => Promise<unknown>
}

export interface ResolvedWidget extends WidgetVersionEntry {
  key: WidgetKey
  widgetId: WidgetId
  /** 实际加载版本（SemVer）。 */
  version: string
  requested?: WidgetVersionRef
  degraded: boolean
}

export type WidgetRegistryErrorCode =
  | 'UNKNOWN_WIDGET'
  | 'INVALID_VERSION'
  | 'NO_VERSION'
  | 'INCOMPATIBLE'

export interface WidgetRegistryError {
  code: WidgetRegistryErrorCode
  message: string
  widgetId?: string
  requested?: WidgetVersionRef
}

export type WidgetResolution =
  | { ok: true; widget: ResolvedWidget }
  | { ok: false; error: WidgetRegistryError }

/** 官方组件由 SFC 编译产物提供；原 also-*.ts 保留为迁移前参考实现。 */
const LOADERS: Record<OfficialWidgetKey, () => Promise<unknown>> = OFFICIAL_SFC_LOADERS

function buildEntries(): Record<string, WidgetVersionEntry[]> {
  const registry: Record<string, WidgetVersionEntry[]> = {}
  for (const definition of OFFICIAL_WIDGETS) {
    const { key, legacyVersion, ...manifest } = definition
    registry[manifest.id] = [{
      manifest,
      legacyVersion,
      tag: manifest.tag,
      load: () => loadWidgetModule(manifest.id, manifest.version, LOADERS[key]),
    }]
    registry[manifest.id]!.sort((a, b) => compareSemver(b.manifest.version, a.manifest.version))
  }
  // SFC 示例使用独立 widgetId，不改变 12 个官方 WidgetKind。
  for (const definition of SFC_WIDGETS) {
    const { key, legacyVersion, load, ...manifest } = definition
    void key
    registry[manifest.id] = [{
      manifest,
      legacyVersion,
      tag: manifest.tag,
      load: () => loadWidgetModule(manifest.id, manifest.version, load),
    }]
  }
  return registry
}

export const WIDGET_REGISTRY = buildEntries()
export const OFFICIAL_WIDGET_COUNT = OFFICIAL_WIDGETS.length

const loadCache = new Map<string, Promise<unknown>>()

function loadWidgetModule(
  widgetId: string,
  version: string,
  loader: () => Promise<unknown>,
): Promise<unknown> {
  const cacheKey = `${widgetId}@${version}`
  const cached = loadCache.get(cacheKey)
  if (cached) return cached
  const promise = loader().catch((error) => {
    loadCache.delete(cacheKey)
    throw error
  })
  loadCache.set(cacheKey, promise)
  return promise
}

function normaliseKey(key: string): string | null {
  if (key.includes('.')) {
    return officialWidgetById(key)?.id ?? sfcWidgetById(key)?.id ?? null
  }
  return officialWidgetByKey(key)?.id ?? sfcWidgetByKey(key)?.id ?? null
}

function entriesFor(key: string): { widgetId: string; entries: WidgetVersionEntry[] } | null {
  const widgetId = normaliseKey(key)
  if (!widgetId) return null
  const entries = WIDGET_REGISTRY[widgetId]
  if (!entries?.length) return null
  return { widgetId, entries }
}

function findExact(entries: WidgetVersionEntry[], requested: WidgetVersionRef): WidgetVersionEntry | null {
  if (typeof requested === 'number') {
    const legacy = Math.floor(requested)
    return entries.find((entry) => entry.legacyVersion === legacy) ?? null
  }
  return entries.find((entry) => entry.manifest.version === requested) ?? null
}

function findAtOrBelow(entries: WidgetVersionEntry[], requested: WidgetVersionRef): WidgetVersionEntry | null {
  if (typeof requested === 'number') {
    const legacy = Math.floor(requested)
    return entries.find((entry) => entry.legacyVersion <= legacy) ?? null
  }
  return entries.find((entry) => compareSemver(entry.manifest.version, requested) <= 0) ?? null
}

/**
 * 版本选择：
 *  - undefined / 非法数字 → 最新兼容版本（degraded=false）
 *  - 精确命中 → 精确（degraded=false）
 *  - 未精确命中 → <= 请求版本的最高本地版本（degraded=true）
 *  - 无可用/不兼容 → 明确错误
 *
 * 数字是旧 NavCard.widgetVersion 兼容入口，不会当成 SemVer 的 major 直接比较。
 */
export function resolveWidgetResult(
  key: string,
  requested?: WidgetVersionRef,
  options: { platform?: WidgetPlatform } = {},
): WidgetResolution {
  const found = entriesFor(key)
  if (!found) {
    return {
      ok: false,
      error: { code: 'UNKNOWN_WIDGET', message: `未知 Widget：${key}`, requested },
    }
  }
  const compatible = found.entries.filter((entry) => isManifestCompatible(entry.manifest, options.platform))
  if (!compatible.length) {
    return {
      ok: false,
      error: {
        code: 'INCOMPATIBLE',
        message: `没有兼容当前 Host（SDK ${WIDGET_SDK_VERSION}）的版本`,
        widgetId: found.widgetId,
        requested,
      },
    }
  }

  if (requested === undefined) return success(found.widgetId, compatible[0], requested, false)
  if (typeof requested === 'number' && (!Number.isFinite(requested) || requested <= 0)) {
    // 现有契约把 0/负数视为「未声明」，保持旧行为，但不再静默写坏版本。
    return success(found.widgetId, compatible[0], requested, false)
  }
  if (typeof requested === 'string' && !isSemver(requested)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_VERSION',
        message: `非法 SemVer：${requested}`,
        widgetId: found.widgetId,
        requested,
      },
    }
  }

  const exact = findExact(compatible, requested)
  if (exact) {
    return success(found.widgetId, exact, requested, false)
  }

  const fallback = findAtOrBelow(compatible, requested)
  if (fallback) {
    return success(found.widgetId, fallback, requested, true)
  }

  return {
    ok: false,
    error: {
      code: 'NO_VERSION',
      message: `本地没有 <= 请求版本 ${String(requested)} 的可用版本`,
      widgetId: found.widgetId,
      requested,
    },
  }
}

function success(
  widgetId: string,
  entry: WidgetVersionEntry,
  requested: WidgetVersionRef | undefined,
  degraded: boolean,
): WidgetResolution {
  const key = officialWidgetById(widgetId)?.key ?? sfcWidgetById(widgetId)?.key
  if (!key) {
    return {
      ok: false,
      error: { code: 'UNKNOWN_WIDGET', message: `Registry 缺少 key：${widgetId}`, requested },
    }
  }
  return {
    ok: true,
    widget: {
      ...entry,
      key,
      widgetId,
      version: entry.manifest.version,
      requested,
      degraded,
    },
  }
}

/** 旧 API：失败返回 null；需要错误原因请用 resolveWidgetResult。 */
export function resolveWidget(
  key: string,
  requested?: WidgetVersionRef,
  options: { platform?: WidgetPlatform } = {},
): ResolvedWidget | null {
  const result = resolveWidgetResult(key, requested, options)
  return result.ok ? result.widget : null
}

/** 加载（有缓存/失败清缓存），失败抛出原始错误供 Host 分类显示。 */
export async function loadWidget(widget: ResolvedWidget): Promise<void> {
  await widget.load()
  if (!customElements.get(widget.tag)) throw new Error(`自定义元素 ${widget.tag} 未注册`)
}

export function listWidgetKeys(): WidgetKey[] {
  return OFFICIAL_WIDGETS.map((w) => w.key)
}

/** SemVer 规则：MAJOR 破坏数据/API；MINOR 新增兼容能力；PATCH 修复，不改变数据结构。 */
export function semverBumpHint(version: string): { legacy: number; semver: string } {
  const parsed = parseSemver(version)
  if (!parsed) return { legacy: 0, semver: legacyVersionToSemver(0) }
  return { legacy: parsed.major, semver: version }
}

/** 启动时/测试中可调用的 Registry 完整性检查；不抛错，返回问题列表。 */
export function validateWidgetRegistry(): string[] {
  const errors: string[] = []
  const tags = new Map<string, string>()
  const ids = new Set<string>()
  for (const [widgetId, entries] of Object.entries(WIDGET_REGISTRY)) {
    if (ids.has(widgetId)) errors.push(`widgetId 重复：${widgetId}`)
    ids.add(widgetId)
    for (const entry of entries) {
      const manifest = entry.manifest
      if (manifest.id !== widgetId) errors.push(`Manifest id 与 Registry key 不一致：${widgetId}`)
      if (!isSemver(manifest.version)) errors.push(`版本不是 SemVer：${widgetId}@${manifest.version}`)
      if (!isSemver(manifest.sdkVersion)) errors.push(`SDK 版本不是 SemVer：${widgetId}`)
      if (manifest.tag !== entry.tag) errors.push(`tag 不一致：${widgetId}`)
      const previous = tags.get(entry.tag)
      if (previous) errors.push(`tag 冲突：${entry.tag}（${previous} / ${widgetId}）`)
      else tags.set(entry.tag, widgetId)
      if (!isManifestCompatible(manifest)) errors.push(`Manifest 不兼容当前 Host：${widgetId}`)
    }
  }
  return errors
}

/** 仅用于文档/测试展示官方定义，不参与运行时选择。 */
export function listOfficialDefinitions(): readonly OfficialWidgetDefinition[] {
  return OFFICIAL_WIDGETS
}
