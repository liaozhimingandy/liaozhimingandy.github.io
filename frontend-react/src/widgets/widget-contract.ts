/**
 * Widget Contract（P1）
 *
 * 这是官方组件、未来第三方组件与宿主共同遵守的公开契约。
 * 本文件不得 import Vue、Lit、navigation 或任何宿主运行时实现。
 *
 * 分层：
 *  - contract：身份、Manifest、Config、Data、Events、Lifecycle、Size、Context 类型
 *  - sdk：对开发者暴露的轻量类型与 helper
 *  - widget-context：Host 侧能力实现（不对外作为 SDK 导出）
 *  - registry：内置组件版本表
 */

export const WIDGET_SDK_VERSION = '1.0.0'
export const WIDGET_EVENT_PROTOCOL_VERSION = 1
export const WIDGET_DEFAULT_PUBLISHER_ID = 'also'
export const WIDGET_DEFAULT_VERSION = '1.0.0'

export type WidgetId = string
export type WidgetInstanceId = string
export type WidgetCardId = string
export type WidgetPublisherId = string

export type WidgetPlatform = 'web' | 'electron' | 'tauri' | 'harmony' | 'ios' | 'android'

/** Manifest 能力声明与 Context 真实能力必须一一对应。 */
export type WidgetPermission =
  | 'storage'
  | 'http'
  | 'location'
  | 'clipboard'
  | 'fullscreen'
  | 'router'
  | 'auth'

export type WidgetSizeTier = 'small' | 'medium' | 'large'

/** 组件尺寸档位（布局层负责把档位映射到 Grid span，组件只读）。 */
export interface WidgetSize {
  tier: WidgetSizeTier
  columns: number
  rows: number
}

/** 组件实际像素尺寸（由 Host 通过 ResizeObserver 提供）。 */
export interface WidgetDimensions {
  width: number
  height: number
}

/** 组件可读的布局快照；不暴露 Vue Grid 内部实现。 */
export interface WidgetLayoutContext extends WidgetSize {
  dimensions: WidgetDimensions
  editing: boolean
  compact: boolean
}

export interface WidgetCompatibility {
  minHostVersion?: string
  platforms?: WidgetPlatform[]
}

/**
 * 运行时 Manifest（官方组件与未来第三方组件统一）。
 * Studio 发布接口的 Manifest 是历史 API 形状，需由适配层转换；不能把数字 version 混入本类型。
 */
export interface WidgetManifest {
  id: WidgetId
  name: string
  description?: string
  /** 组件发布版本，SemVer。 */
  version: string
  /** 组件依赖的 SDK 契约版本，SemVer。 */
  sdkVersion: string
  publisherId: WidgetPublisherId
  entry: string
  tag: string
  defaultSize?: WidgetSizeTier
  permissions?: WidgetPermission[]
  configSchema?: unknown
  dataSchema?: unknown
  compatibility?: WidgetCompatibility
}

/** 卡片持久化的版本引用：新数据使用 SemVer 字符串，旧数据保留数字。 */
export type WidgetVersionRef = string | number

/** 配置解析来源与优先级：默认 → 安装级 → 卡片实例级。 */
export interface WidgetConfigSnapshot<TConfig extends object = Record<string, unknown>> {
  readonly defaults: Readonly<TConfig>
  readonly installation: Readonly<Partial<TConfig>>
  readonly instance: Readonly<Partial<TConfig>>
  readonly value: Readonly<TConfig>
}

/** 注入给每个 Widget 实例的只读配置。 */
export interface WidgetCardConfig<
  TData extends object = Record<string, unknown>,
  TConfig extends object = Record<string, unknown>,
> {
  cardId: WidgetCardId
  widgetId: WidgetId
  instanceId: WidgetInstanceId
  /** 当前实际加载的组件版本（SemVer）。 */
  version: string
  title: string
  w: number
  h: number
  size: WidgetSizeTier
  layout: WidgetLayoutContext
  editing: boolean
  compact: boolean
  config: WidgetConfigSnapshot<TConfig>
  data: Readonly<Partial<TData>>
}

/** 数据更新语义：默认 merge（顶层浅合并），replace 为整份替换。 */
export type WidgetUpdateOperation = 'merge' | 'replace'

/**
 * 统一数据更新事件。
 *
 * 规则：
 *  - merge：只合并顶层字段；嵌套对象整体替换，不做隐式深合并。
 *  - replace：整份 data 替换。
 *  - remove：删除顶层字段（替代 undefined/JSON Patch）。
 *  - 数组一律整体替换。
 *  - Host 会校验 widgetId/instanceId/cardId/version，不匹配直接拒绝。
 */
export interface WidgetUpdateDetail<TData extends object = Record<string, unknown>> {
  protocolVersion: number
  widgetId: WidgetId
  instanceId: WidgetInstanceId
  cardId: WidgetCardId
  version: string
  operation: WidgetUpdateOperation
  data?: Partial<TData>
  remove?: string[]
}

export interface WidgetReadyDetail {
  protocolVersion: number
  widgetId: WidgetId
  instanceId: WidgetInstanceId
  cardId: WidgetCardId
  version: string
}

export interface WidgetErrorDetail {
  protocolVersion: number
  widgetId: WidgetId
  instanceId: WidgetInstanceId
  cardId: WidgetCardId
  version: string
  code: string
  message: string
  fatal: boolean
}

export interface WidgetStateChangeDetail {
  protocolVersion: number
  widgetId: WidgetId
  instanceId: WidgetInstanceId
  cardId: WidgetCardId
  version: string
  state: 'idle' | 'loading' | 'ready' | 'error' | 'deactivated'
  message?: string
}

export interface WidgetConfigChangeDetail<TConfig extends object = Record<string, unknown>> {
  protocolVersion: number
  widgetId: WidgetId
  instanceId: WidgetInstanceId
  cardId: WidgetCardId
  version: string
  config: WidgetConfigSnapshot<TConfig>
}

export interface WidgetResizeDetail {
  protocolVersion: number
  widgetId: WidgetId
  instanceId: WidgetInstanceId
  cardId: WidgetCardId
  version: string
  dimensions: WidgetDimensions
}

/** Lifecycle Contract：P1 定义接口，P2 才实现完整状态机。 */
export interface WidgetChanges<
  TData extends object = Record<string, unknown>,
  TConfig extends object = Record<string, unknown>,
> {
  reason: 'mount' | 'config' | 'data' | 'layout' | 'editing' | 'host'
  config: WidgetCardConfig<TData, TConfig>
}

export interface WidgetLifecycle<
  TData extends object = Record<string, unknown>,
  TConfig extends object = Record<string, unknown>,
> {
  onWidgetCreate?(): void | Promise<void>
  onWidgetMount?(): void | Promise<void>
  onWidgetActivate?(): void | Promise<void>
  onWidgetUpdate?(changes: WidgetChanges<TData, TConfig>): void | Promise<void>
  onWidgetDeactivate?(): void | Promise<void>
  onWidgetUnmount?(): void | Promise<void>
  onWidgetDestroy?(): void | Promise<void>
}

/** 事件名常量：保持与现有 `widget-update` 兼容，同时补齐状态事件。 */
export const WIDGET_EVENTS = {
  update: 'widget-update',
  ready: 'widget-ready',
  error: 'widget-error',
  stateChange: 'widget-state-change',
  configChange: 'widget-config-change',
  resize: 'widget-resize',
} as const

export type WidgetEventName = (typeof WIDGET_EVENTS)[keyof typeof WIDGET_EVENTS]

/* ------------------------------------------------------------------ */
/* Context 类型（实现留在 widget-context.ts，SDK 只公开类型）           */
/* ------------------------------------------------------------------ */

export interface WidgetGeoPoint {
  latitude: number
  longitude: number
  city?: string
  source?: 'gps' | 'ip' | 'fallback' | 'native'
}

export interface WidgetStorage {
  get<T>(key: string): Promise<T | null>
  set<T>(key: string, value: T): Promise<void>
  remove(key: string): Promise<void>
}

export interface WidgetHttpOptions {
  timeoutMs?: number
  headers?: Record<string, string>
  /** 未来 Capability Broker / Host 取消请求使用；Web 适配器当前已支持。 */
  signal?: AbortSignal
}

export interface WidgetHttp {
  get<T>(url: string, options?: WidgetHttpOptions): Promise<T>
}

export interface WidgetClipboard {
  writeText(text: string): Promise<void>
}

export interface WidgetFullscreen {
  enter(): Promise<void>
  exit(): Promise<void>
  isActive(): boolean
}

export interface WidgetDevice {
  getLocation(): Promise<WidgetGeoPoint>
  clipboard?: WidgetClipboard
  fullscreen?: WidgetFullscreen
}

export interface WidgetRouter {
  open(url: string, options?: { newTab?: boolean }): Promise<void> | void
}

/** 登录用户展示信息；只用于 UI，不包含 access token 或身份凭据。 */
export interface WidgetAuthUser {
  sub: string
  name: string
  email: string
  picture: string
}

/** 宿主登录态能力；未登录、未配置或未声明 auth 权限时返回 null/false。 */
export interface WidgetAuth {
  isAuthenticated(): Promise<boolean>
  getUser(): Promise<WidgetAuthUser | null>
}

/** Host 注入组件的完整上下文；不得暴露 Vue / Host 内部对象。 */
export interface WidgetContext {
  readonly widgetId: WidgetId
  readonly instanceId: WidgetInstanceId
  readonly cardId: WidgetCardId
  readonly platform: WidgetPlatform
  /** Manifest 声明的权限；P1 仅声明，执行在 P3 Broker。 */
  readonly permissions: readonly WidgetPermission[]
  readonly storage: WidgetStorage
  readonly http: WidgetHttp
  readonly device: WidgetDevice
  readonly router: WidgetRouter
  /** 登录态只读能力；manifest 未声明 auth 时统一返回未登录。 */
  readonly auth: WidgetAuth
}

export type WidgetContextErrorCode =
  | 'UNAVAILABLE'
  | 'PERMISSION_DENIED'
  | 'ABORTED'
  | 'INVALID_ARGUMENT'
  | 'NATIVE_ERROR'

/** Context 能力失败的统一错误；P1 先统一类型，P3 再统一执行。 */
export class WidgetContextError extends Error {
  readonly code: WidgetContextErrorCode

  constructor(code: WidgetContextErrorCode, message: string) {
    super(message)
    this.name = 'WidgetContextError'
    this.code = code
  }
}

/* ------------------------------------------------------------------ */
/* SemVer                                                              */
/* ------------------------------------------------------------------ */

export interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: string[]
}

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/
const WIDGET_ID_RE = /^[a-z][a-z0-9]*(?:\.[a-z0-9][a-z0-9-]*)+$/
const WIDGET_TAG_RE = /^[a-z][a-z0-9]*-[a-z0-9-]+$/

export function parseSemver(value: string): ParsedSemver | null {
  const match = SEMVER_RE.exec(value)
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

export function isSemver(value: unknown): value is string {
  return typeof value === 'string' && parseSemver(value) !== null
}

function comparePrerelease(a: string[], b: string[]): number {
  if (!a.length && !b.length) return 0
  if (!a.length) return 1
  if (!b.length) return -1
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i += 1) {
    const x = a[i]
    const y = b[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const nx = /^\d+$/.test(x) ? Number(x) : null
    const ny = /^\d+$/.test(y) ? Number(y) : null
    if (nx !== null && ny !== null) {
      if (nx !== ny) return nx < ny ? -1 : 1
      continue
    }
    if (nx !== null) return -1
    if (ny !== null) return 1
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

/** 比较 SemVer；无效版本按 -1 处理（调用方应先 parseSemver）。 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return -1
  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1
  return comparePrerelease(pa.prerelease, pb.prerelease)
}

/** 旧数字版本映射为 SemVer：1 → 1.0.0，供旧卡片兼容。 */
export function legacyVersionToSemver(value: number): string {
  const n = Math.max(1, Math.floor(value))
  return `${n}.0.0`
}

export function isWidgetVersionRef(value: unknown): value is WidgetVersionRef {
  return (typeof value === 'number' && Number.isFinite(value) && value > 0) || isSemver(value)
}

export function normalizeWidgetVersionRef(value: unknown): WidgetVersionRef | undefined {
  if (isWidgetVersionRef(value)) return value
  return undefined
}

/** Host SDK 能否加载组件声明的 SDK 版本（组件 SDK 不得高于 Host）。 */
export function isSdkVersionCompatible(sdkVersion: string, hostVersion = WIDGET_SDK_VERSION): boolean {
  return isSemver(sdkVersion) && isSemver(hostVersion) && compareSemver(sdkVersion, hostVersion) <= 0
}

export function isManifestCompatible(manifest: WidgetManifest, platform?: WidgetPlatform): boolean {
  if (!isSdkVersionCompatible(manifest.sdkVersion)) return false
  const minHost = manifest.compatibility?.minHostVersion
  if (minHost && (!isSemver(minHost) || compareSemver(WIDGET_SDK_VERSION, minHost) < 0)) return false
  const platforms = manifest.compatibility?.platforms
  if (platform && platforms?.length && !platforms.includes(platform)) return false
  return true
}

/* ------------------------------------------------------------------ */
/* Manifest 校验（轻量，不引入 JSON Schema 引擎）                       */
/* ------------------------------------------------------------------ */

export function isWidgetManifest(value: unknown): value is WidgetManifest {
  if (!value || typeof value !== 'object') return false
  const m = value as Partial<WidgetManifest>
  return typeof m.id === 'string'
    && WIDGET_ID_RE.test(m.id)
    && typeof m.name === 'string'
    && m.name.trim().length > 0
    && isSemver(m.version)
    && isSemver(m.sdkVersion)
    && typeof m.publisherId === 'string'
    && m.publisherId.trim().length > 0
    && typeof m.entry === 'string'
    && m.entry.trim().length > 0
    && typeof m.tag === 'string'
    && WIDGET_TAG_RE.test(m.tag)
    && (m.defaultSize === undefined || ['small', 'medium', 'large'].includes(m.defaultSize))
    && (m.permissions === undefined || (Array.isArray(m.permissions) && m.permissions.every(isWidgetPermission)))
}

export function validateWidgetManifest(manifest: WidgetManifest): string[] {
  const errors: string[] = []
  if (!isWidgetManifest(manifest)) return ['Manifest 基本字段不合法（id/tag/version/sdkVersion/entry/publisherId）']
  if (manifest.compatibility?.minHostVersion && !isSemver(manifest.compatibility.minHostVersion)) {
    errors.push('compatibility.minHostVersion 不是 SemVer')
  }
  if (manifest.compatibility?.platforms?.some((p) => !isWidgetPlatform(p))) {
    errors.push('compatibility.platforms 含非法平台')
  }
  return errors
}

export function isWidgetPermission(value: unknown): value is WidgetPermission {
  return typeof value === 'string'
    && ['storage', 'http', 'location', 'clipboard', 'fullscreen', 'router', 'auth'].includes(value)
}

export function isWidgetPlatform(value: unknown): value is WidgetPlatform {
  return typeof value === 'string'
    && ['web', 'electron', 'tauri', 'harmony', 'ios', 'android'].includes(value)
}

/* ------------------------------------------------------------------ */
/* Config / Data 解析                                                  */
/* ------------------------------------------------------------------ */

function copyObject<T extends object>(value: T): T {
  try {
    return structuredClone(value) as T
  } catch {
    return { ...value }
  }
}

/** 默认 → 安装级 → 实例级；当前安装级由 Host 预留，P1 尚无安装数据。 */
export function resolveWidgetConfig<TConfig extends object = Record<string, unknown>>(
  defaults: TConfig,
  installation: Partial<TConfig> = {},
  instance: Partial<TConfig> = {},
): WidgetConfigSnapshot<TConfig> {
  const value = {
    ...copyObject(defaults),
    ...copyObject(installation),
    ...copyObject(instance),
  } as TConfig
  return {
    defaults: copyObject(defaults),
    installation: copyObject(installation),
    instance: copyObject(instance),
    value: copyObject(value),
  }
}

/**
 * 读取卡片数据。返回 Readonly<Partial<TData>>，不再把 `{}` 断言成任意 TData。
 * 有 defaults 时先合并默认值；data 不是普通对象时回退默认值。
 */
export function widgetData<TData extends object = Record<string, unknown>>(
  config: WidgetCardConfig<TData> | undefined,
  defaults: Partial<TData> = {},
): Readonly<Partial<TData>> {
  const base: Partial<TData> = isPlainObject(defaults) ? { ...defaults } : {}
  const data = config?.data
  if (!isPlainObject(data)) return base as Readonly<Partial<TData>>
  return { ...base, ...data } as Readonly<Partial<TData>>
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/* ------------------------------------------------------------------ */
/* Data Patch / Event 校验                                             */
/* ------------------------------------------------------------------ */

function cloneData<TData extends object>(value: TData | Record<string, unknown>): Record<string, unknown> {
  try {
    return structuredClone(value) as Record<string, unknown>
  } catch {
    return { ...(value as Record<string, unknown>) }
  }
}

/**
 * 统一 patch：merge 顶层浅合并；replace 整份替换；remove 删除顶层字段。
 * Host 必须先 clone，避免组件对象引用污染状态。
 */
export function applyWidgetDataPatch<TData extends object>(
  current: TData | undefined,
  detail: Pick<WidgetUpdateDetail<TData>, 'operation' | 'data' | 'remove'>,
): TData {
  const base = isPlainObject(current) ? cloneData(current) : {}
  let next: Record<string, unknown>
  if (detail.operation === 'replace') {
    next = isPlainObject(detail.data) ? cloneData(detail.data) : {}
  } else {
    next = { ...base, ...(isPlainObject(detail.data) ? cloneData(detail.data) : {}) }
  }
  if (detail.remove?.length) {
    for (const key of detail.remove) delete next[key]
  }
  return next as TData
}

export function isWidgetUpdateDetail<TData extends object = Record<string, unknown>>(
  value: unknown,
): value is WidgetUpdateDetail<TData> {
  if (!isPlainObject(value)) return false
  const detail = value as Partial<WidgetUpdateDetail<TData>>
  return detail.protocolVersion === WIDGET_EVENT_PROTOCOL_VERSION
    && typeof detail.widgetId === 'string'
    && typeof detail.instanceId === 'string'
    && typeof detail.cardId === 'string'
    && typeof detail.version === 'string'
    && (detail.operation === 'merge' || detail.operation === 'replace')
    && (detail.data === undefined || isPlainObject(detail.data))
    && (detail.remove === undefined || (Array.isArray(detail.remove) && detail.remove.every((k) => typeof k === 'string')))
    && (detail.data !== undefined || (detail.remove !== undefined && detail.remove.length > 0))
}

/** 来源校验：必须同时匹配当前挂载实例的 widgetId / instanceId / cardId / version。 */
export function isWidgetUpdateForInstance(
  detail: WidgetUpdateDetail,
  expected: { widgetId: string; instanceId: string; cardId: string; version: string },
): boolean {
  return detail.widgetId === expected.widgetId
    && detail.instanceId === expected.instanceId
    && detail.cardId === expected.cardId
    && detail.version === expected.version
}
