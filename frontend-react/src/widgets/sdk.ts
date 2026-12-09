/**
 * Also Widget SDK（公开、稳定、框架无关）。
 *
 * 职责边界：
 *  - 只提供类型、事件 helper 与 Custom Element 注册 helper；
 *  - 不导出 createContext / localStorage / fetch / native bridge 等 Host 内部实现；
 *  - 不依赖 Vue / Lit / navigation；
 *  - Runtime、Registry、Host 状态由宿主内部模块负责（P2 再引入 Runtime）。
 */
import type {
  WidgetCardConfig,
  WidgetContext,
  WidgetLifecycle,
  WidgetManifest,
  WidgetUpdateDetail,
  WidgetUpdateOperation,
} from './widget-contract.ts'
import {
  WIDGET_EVENTS,
  WIDGET_EVENT_PROTOCOL_VERSION,
  validateWidgetManifest,
} from './widget-contract.ts'

export type {
  WidgetCardConfig,
  WidgetChanges,
  WidgetConfigChangeDetail,
  WidgetConfigSnapshot,
  WidgetContext,
  WidgetContextErrorCode,
  WidgetDevice,
  WidgetDimensions,
  WidgetErrorDetail,
  WidgetGeoPoint,
  WidgetGeoPoint as GeoPoint,
  WidgetHttp,
  WidgetHttpOptions,
  WidgetId,
  WidgetInstanceId,
  WidgetLayoutContext,
  WidgetLifecycle,
  WidgetManifest,
  WidgetPermission,
  WidgetPlatform,
  WidgetReadyDetail,
  WidgetResizeDetail,
  WidgetRouter,
  WidgetSize,
  WidgetSizeTier,
  WidgetStateChangeDetail,
  WidgetStorage,
  WidgetUpdateDetail,
  WidgetUpdateOperation,
  WidgetVersionRef,
} from './widget-contract.ts'

export {
  WIDGET_EVENTS,
  WIDGET_EVENT_PROTOCOL_VERSION,
  WIDGET_SDK_VERSION,
  WidgetContextError,
  applyWidgetDataPatch,
  compareSemver,
  isManifestCompatible,
  isSemver,
  isWidgetManifest,
  isWidgetUpdateDetail,
  isWidgetUpdateForInstance,
  parseSemver,
  resolveWidgetConfig,
  validateWidgetManifest,
  widgetData,
} from './widget-contract.ts'

export interface EmitWidgetUpdateOptions {
  /** 默认 merge：只合并顶层字段，嵌套对象/数组整体替换。 */
  operation?: WidgetUpdateOperation
  /** merge 时删除的顶层字段；replace 时忽略。 */
  remove?: string[]
}

/**
 * 组件回传数据更新。必须传完整 Config（含 Host 注入的 instanceId/cardId/widgetId）。
 *
 * 兼容旧调用：如果第二个参数是字符串，会尝试从 host.config 读取身份；没有身份
 * 时不发事件并返回 false，避免旧代码悄悄污染其他卡片。
 */
export function emitWidgetUpdate<TData extends object>(
  host: HTMLElement,
  config: WidgetCardConfig<TData> | undefined,
  data?: Partial<TData>,
  options?: EmitWidgetUpdateOptions,
): boolean
export function emitWidgetUpdate<TData extends object>(
  host: HTMLElement,
  legacyWidget: string,
  data?: Partial<TData>,
  options?: EmitWidgetUpdateOptions,
): boolean
export function emitWidgetUpdate<TData extends object>(
  host: HTMLElement,
  configOrWidget: WidgetCardConfig<TData> | string | undefined,
  data: Partial<TData> = {},
  options: EmitWidgetUpdateOptions = {},
): boolean {
  const config = typeof configOrWidget === 'string'
    ? (host as HTMLElement & { config?: WidgetCardConfig<TData> }).config
    : configOrWidget

  if (!config?.widgetId || !config.instanceId || !config.cardId || !config.version) {
    console.warn('[widget-sdk] 缺少实例身份，更新事件已拒绝', {
      widgetId: config?.widgetId,
      instanceId: config?.instanceId,
      cardId: config?.cardId,
      legacyWidget: typeof configOrWidget === 'string' ? configOrWidget : undefined,
    })
    return false
  }

  const detail: WidgetUpdateDetail<TData> = {
    protocolVersion: WIDGET_EVENT_PROTOCOL_VERSION,
    widgetId: config.widgetId,
    instanceId: config.instanceId,
    cardId: config.cardId,
    version: config.version,
    operation: options.operation ?? 'merge',
    data,
    remove: options.remove,
  }
  host.dispatchEvent(new CustomEvent<WidgetUpdateDetail<TData>>(WIDGET_EVENTS.update, {
    detail,
    bubbles: true,
    composed: true,
  }))
  return true
}

/**
 * 注册自定义元素并防重复 define。
 * 返回 false 表示该 tag 已存在；同 tag 不同 ctor 会记录冲突（不会抛 NotSupportedError）。
 * 传入 Manifest 时同时登记组件版本，后续重复注册不同版本会明确失败。
 */
const registeredWidgetManifests = new Map<string, WidgetManifest>()

export function defineWidget(
  tag: string,
  ctor: CustomElementConstructor,
  manifest?: WidgetManifest,
): boolean {
  if (manifest) {
    const problems = validateWidgetManifest(manifest)
    if (problems.length) throw new Error(`[widget-sdk] ${tag} 的 Manifest 不合法：${problems.join('; ')}`)
    if (manifest.tag !== tag) throw new Error(`[widget-sdk] Manifest.tag (${manifest.tag}) 与注册 tag (${tag}) 不一致`)
    const registered = registeredWidgetManifests.get(tag)
    if (registered && (registered.id !== manifest.id || registered.version !== manifest.version)) {
      throw new Error(`[widget-sdk] tag ${tag} 已登记 ${registered.id}@${registered.version}，不能再登记 ${manifest.id}@${manifest.version}`)
    }
  }
  if (!/^[a-z][a-z0-9]*-[a-z0-9-]+$/.test(tag)) {
    throw new Error(`[widget-sdk] tag 必须是包含连字符的小写自定义元素名：${tag}`)
  }

  const existing = customElements.get(tag)
  if (existing) {
    if (existing !== ctor) console.error(`[widget-sdk] tag 已被其他构造器注册，忽略本次注册：${tag}`)
    return false
  }
  customElements.define(tag, ctor)
  if (manifest) registeredWidgetManifests.set(tag, manifest)
  return true
}

export function getRegisteredWidgetManifest(tag: string): WidgetManifest | undefined {
  return registeredWidgetManifests.get(tag)
}

/**
 * 生成组件内部业务条目 id（如 note id、todo id）。
 * 这不是 Widget 定义 id / 实例 id / 卡片 id，不应持久化为 instanceId。
 */
export function createWidgetItemId(prefix = 'item'): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return `${prefix}-${c.randomUUID().slice(0, 8)}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** @deprecated 使用 createWidgetItemId；此名与 Widget 定义身份 widgetId 冲突。 */
export const widgetId = createWidgetItemId

/** 仅类型：让组件类可声明 Lit 生命周期方法，不强制继承。 */
export type WidgetElementLifecycle = WidgetLifecycle
export type WidgetElementContext = WidgetContext
