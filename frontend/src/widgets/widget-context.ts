/**
 * WidgetContext：小组件与宿主之间唯一的能力契约。
 *
 * 设计原则（为什么这么写）：
 * 1. 小组件跑在 Shadow DOM 里，但仍然是同一套 JS 环境；如果组件内部直接调
 *    `localStorage` / `fetch` / `navigator.geolocation`，换到鸿蒙 ArkWeb、iOS
 *    WKWebView 或 Electron/Tauri 时行为会不一致，甚至没有这些 API。
 * 2. 所以组件只认识这里的接口，具体实现由宿主 `createContext(widgetId)` 注入：
 *    同一份 Lit 组件在 Web 用浏览器 API，在 App 用 JSBridge，在桌面端用 preload。
 * 3. 接口参数刻意保持“可序列化”（字符串/数字/普通对象），因为跨 JSBridge
 *    无法传函数、DOM、Response 等对象；这样同一份 Context 可以原样走原生桥。
 */

import type {
  WidgetAuth,
  WidgetAuthUser,
  WidgetContext,
  WidgetDevice,
  WidgetGeoPoint,
  WidgetHttp,
  WidgetHttpOptions,
  WidgetPermission,
  WidgetPlatform,
  WidgetRouter,
  WidgetStorage,
} from './widget-contract.ts'

// 兼容旧导入：Context 类型现在由 widget-contract 统一拥有，运行时实现留在本文件。
export type {
  WidgetAuth,
  WidgetAuthUser,
  WidgetContext,
  WidgetDevice,
  WidgetGeoPoint,
  WidgetHttp,
  WidgetHttpOptions,
  WidgetPermission,
  WidgetPlatform,
  WidgetRouter,
  WidgetStorage,
} from './widget-contract.ts'

/* ------------------------------------------------------------------ */
/* 自定义 JSBridge 协议（不是系统标准，必须由本应用的原生壳实现）        */
/* ------------------------------------------------------------------ */

/**
 * 桥信封。所有平台统一成同一种 JSON，原生侧只需实现一个分发器：
 * - iOS: webkit.messageHandlers.alsoBridge.postMessage(envelope)
 * - Android: window.AndroidBridge.postMessage(JSON.stringify(envelope))
 * - Harmony: window.harmonyBridge.postMessage(JSON.stringify(envelope))
 * - Electron/Tauri: preload 暴露 window.alsoHost.invoke(method, params)
 * 原生处理完后调用 window.__alsoBridgeResolve(id, ok, data, error)。
 */
interface BridgeEnvelope {
  id: string
  method: string
  params: Record<string, unknown>
}

interface NativeHost {
  invoke<T>(method: string, params: Record<string, unknown>): Promise<T>
}

interface PostMessageBridge {
  postMessage(message: unknown): void
}

interface BridgeWindow extends Window {
  alsoHost?: NativeHost
  harmonyBridge?: PostMessageBridge
  AndroidBridge?: PostMessageBridge
  webkit?: {
    messageHandlers?: {
      alsoBridge?: PostMessageBridge
    }
  }
  __TAURI__?: unknown
  __alsoBridgeResolve?: (id: string, ok: boolean, data?: unknown, error?: string) => void
}

const pending = new Map<string, {
  resolve: (value: unknown) => void
  reject: (reason: Error) => void
  timer: ReturnType<typeof setTimeout>
}>()

function bridgeWindow(): BridgeWindow | null {
  return typeof window === 'undefined' ? null : window as BridgeWindow
}

/** 只安装一次全局回调；重复创建 Context 不会覆盖已有 pending 表。 */
function installBridgeResolver(win: BridgeWindow): void {
  if (win.__alsoBridgeResolve) return
  win.__alsoBridgeResolve = (id, ok, data, error) => {
    const task = pending.get(id)
    if (!task) return
    pending.delete(id)
    clearTimeout(task.timer)
    if (ok) task.resolve(data)
    else task.reject(new Error(error || '原生桥调用失败'))
  }
}

function nextBridgeId(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID()
  return `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`
}

/** 原生桥统一调用入口；超时必须有，否则宿主没回调时组件会永久 loading。 */
function callNative<T>(
  method: string,
  params: Record<string, unknown>,
  timeoutMs = 8000,
): Promise<T> {
  const win = bridgeWindow()
  if (!win) return Promise.reject(new Error('当前环境没有 window，无法调用原生桥'))

  // Electron / Tauri：preload 直接暴露 Promise API，不需要信封与全局回调。
  if (win.alsoHost?.invoke) return win.alsoHost.invoke<T>(method, params)

  installBridgeResolver(win)
  const id = nextBridgeId()
  const envelope: BridgeEnvelope = { id, method, params }

  const post = (): boolean => {
    if (win.webkit?.messageHandlers?.alsoBridge) {
      win.webkit.messageHandlers.alsoBridge.postMessage(envelope)
      return true
    }
    if (win.harmonyBridge?.postMessage) {
      win.harmonyBridge.postMessage(JSON.stringify(envelope))
      return true
    }
    if (win.AndroidBridge?.postMessage) {
      win.AndroidBridge.postMessage(JSON.stringify(envelope))
      return true
    }
    return false
  }

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`原生桥超时：${method}`))
    }, timeoutMs)
    pending.set(id, {
      resolve: (value) => resolve(value as T),
      reject,
      timer,
    })
    try {
      if (!post()) {
        pending.delete(id)
        clearTimeout(timer)
        reject(new Error(`未找到可用的原生桥：${method}`))
      }
    } catch (error) {
      pending.delete(id)
      clearTimeout(timer)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}

function hasNativeHost(win: BridgeWindow | null): boolean {
  return Boolean(win?.alsoHost?.invoke || win?.webkit?.messageHandlers?.alsoBridge
    || win?.harmonyBridge?.postMessage || win?.AndroidBridge?.postMessage)
}

function detectPlatform(win: BridgeWindow | null): WidgetPlatform {
  if (!win) return 'web'
  if (win.harmonyBridge?.postMessage) return 'harmony'
  if (win.webkit?.messageHandlers?.alsoBridge) return 'ios'
  if (win.AndroidBridge?.postMessage) return 'android'
  if (win.alsoHost?.invoke) return win.__TAURI__ ? 'tauri' : 'electron'
  return 'web'
}

/* ------------------------------------------------------------------ */
/* Web 兜底适配器                                                       */
/* ------------------------------------------------------------------ */

/** localStorage 不可用（隐私模式/沙箱 iframe）时的内存兜底，至少本次会话可用。 */
const memoryStore = new Map<string, string>()

function storageKey(widgetId: string, key: string): string {
  // widgetId 里可能含冒号/空格，统一编码，避免和别的 key 拼出歧义。
  return `also.widget.${encodeURIComponent(widgetId)}.${key}`
}

function webStorage(widgetId: string): WidgetStorage {
  return {
    async get<T>(key: string): Promise<T | null> {
      const fullKey = storageKey(widgetId, key)
      let raw: string | null = null
      try {
        raw = typeof localStorage === 'undefined' ? memoryStore.get(fullKey) ?? null : localStorage.getItem(fullKey)
      } catch {
        raw = memoryStore.get(fullKey) ?? null
      }
      if (raw == null) return null
      try {
        return JSON.parse(raw) as T
      } catch {
        return null
      }
    },
    async set<T>(key: string, value: T): Promise<void> {
      const fullKey = storageKey(widgetId, key)
      const raw = JSON.stringify(value)
      try {
        if (typeof localStorage === 'undefined') memoryStore.set(fullKey, raw)
        else localStorage.setItem(fullKey, raw)
      } catch {
        memoryStore.set(fullKey, raw)
      }
    },
    async remove(key: string): Promise<void> {
      const fullKey = storageKey(widgetId, key)
      try {
        if (typeof localStorage === 'undefined') memoryStore.delete(fullKey)
        else localStorage.removeItem(fullKey)
      } catch {
        memoryStore.delete(fullKey)
      }
    },
  }
}

function webGet<T>(url: string, options: WidgetHttpOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 6000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const forwardAbort = () => controller.abort()
  if (options.signal) {
    if (options.signal.aborted) controller.abort()
    else options.signal.addEventListener('abort', forwardAbort, { once: true })
  }
  return fetch(url, { signal: controller.signal, headers: options.headers })
    .then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.json() as T
    })
    .finally(() => {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', forwardAbort)
    })
}

function toGeoPoint(value: unknown, fallbackSource: WidgetGeoPoint['source']): WidgetGeoPoint | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const latitude = Number(record.latitude)
  const longitude = Number(record.longitude)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  const city = typeof record.city === 'string' ? record.city.trim() : ''
  return {
    latitude,
    longitude,
    ...(city ? { city } : {}),
    source: typeof record.source === 'string' ? record.source as WidgetGeoPoint['source'] : fallbackSource,
  }
}

/** 经纬度 → 中文城市名；BigDataCloud 免 key，失败返回空串。 */
async function reverseCity(http: WidgetHttp, latitude: number, longitude: number): Promise<string> {
  try {
    const geo = await http.get<{ city?: string; locality?: string; principalSubdivision?: string }>(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=zh`,
      { timeoutMs: 4000 },
    )
    return (geo.city || geo.locality || geo.principalSubdivision || '').trim()
  } catch {
    return ''
  }
}

/** 浏览器精确定位：只有用户已经授权才调用，避免每次开页面都弹权限框。 */
async function browserLocation(http: WidgetHttp): Promise<WidgetGeoPoint | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: 'geolocation' })
      if (status.state !== 'granted') return null
    }
  } catch {
    return null
  }

  return new Promise((resolve) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const finish = (value: WidgetGeoPoint | null): void => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      resolve(value)
    }
    timer = setTimeout(() => finish(null), 5000)
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const latitude = position.coords.latitude
          const longitude = position.coords.longitude
          void reverseCity(http, latitude, longitude).then((city) => {
            finish({ latitude, longitude, city: city || '当前位置', source: 'gps' })
          })
        },
        () => finish(null),
        { enableHighAccuracy: false, timeout: 4500, maximumAge: 10 * 60 * 1000 },
      )
    } catch {
      finish(null)
    }
  })
}

/** IP 粗定位多服务降级：ipwho.is 国内可达，ipapi.co 被墙时自动换下一个。 */
async function ipLocation(http: WidgetHttp): Promise<WidgetGeoPoint | null> {
  for (const endpoint of ['https://ipwho.is/', 'https://ipapi.co/json/']) {
    try {
      const ip = await http.get<{ city?: string; latitude?: number; longitude?: number }>(
        endpoint,
        { timeoutMs: 4000 },
      )
      if (typeof ip.latitude !== 'number' || typeof ip.longitude !== 'number') continue
      const city = (await reverseCity(http, ip.latitude, ip.longitude)) || ip.city?.trim() || '当前位置'
      return { latitude: ip.latitude, longitude: ip.longitude, city, source: 'ip' }
    } catch {
      // 换下一个定位服务
    }
  }
  return null
}

const LOCATION_TTL_MS = 6 * 60 * 60 * 1000

/**
 * Web 定位链路：6 小时缓存 → 已授权 GPS → IP 定位 → 北京兜底。
 * 定位缓存写入 Context 的 storage，而不是组件内部直接 localStorage。
 */
async function webLocation(storage: WidgetStorage, http: WidgetHttp): Promise<WidgetGeoPoint> {
  const cached = await storage.get<WidgetGeoPoint & { ts?: number }>('location')
  if (cached && typeof cached.ts === 'number' && Date.now() - cached.ts < LOCATION_TTL_MS) {
    const point = toGeoPoint(cached, 'fallback')
    if (point) return point
  }

  const point = (await browserLocation(http))
    ?? (await ipLocation(http))
    ?? { latitude: 39.9042, longitude: 116.4074, city: '北京', source: 'fallback' as const }

  await storage.set('location', { ...point, ts: Date.now() })
  return point
}

/* ------------------------------------------------------------------ */
/* 原生适配器                                                           */
/* ------------------------------------------------------------------ */

/**
 * 原生存储理论上由宿主持久化；如果宿主还没实现对应 method，不让组件直接崩：
 * 退回内存缓存并打印警告，页面至少可用，后续接入宿主后自然恢复持久化。
 */
function nativeStorage(widgetId: string): WidgetStorage {
  return {
    async get<T>(key: string): Promise<T | null> {
      const fullKey = storageKey(widgetId, key)
      try {
        const value = await callNative<unknown>('storage.get', { key: fullKey })
        if (value == null) return null
        if (typeof value === 'string') {
          try { return JSON.parse(value) as T } catch { return null }
        }
        return value as T
      } catch (error) {
        console.warn('[widget-context] storage.get 原生桥不可用，回退内存缓存', error)
        const raw = memoryStore.get(fullKey)
        if (!raw) return null
        try { return JSON.parse(raw) as T } catch { return null }
      }
    },
    async set<T>(key: string, value: T): Promise<void> {
      const fullKey = storageKey(widgetId, key)
      try {
        await callNative('storage.set', { key: fullKey, value })
      } catch (error) {
        console.warn('[widget-context] storage.set 原生桥不可用，回退内存缓存', error)
        memoryStore.set(fullKey, JSON.stringify(value))
      }
    },
    async remove(key: string): Promise<void> {
      const fullKey = storageKey(widgetId, key)
      try {
        await callNative('storage.remove', { key: fullKey })
      } catch (error) {
        console.warn('[widget-context] storage.remove 原生桥不可用，回退内存缓存', error)
        memoryStore.delete(fullKey)
      }
    },
  }
}

function nativeHttp(): WidgetHttp {
  return {
    async get<T>(url: string, options: WidgetHttpOptions = {}): Promise<T> {
      const value = await callNative<unknown>('http.get', {
        url,
        timeoutMs: options.timeoutMs ?? 6000,
        headers: options.headers ?? {},
      }, (options.timeoutMs ?? 6000) + 2000)
      if (typeof value === 'string') {
        try { return JSON.parse(value) as T } catch { throw new Error('原生 http 返回了非 JSON 字符串') }
      }
      return value as T
    },
  }
}

function nativeDevice(widgetId: string): WidgetDevice {
  return {
    async getLocation(): Promise<WidgetGeoPoint> {
      const value = await callNative<unknown>('device.getLocation', { widgetId }, 12000)
      const point = toGeoPoint(value, 'native')
      if (!point) throw new Error('原生定位未返回合法经纬度')
      return point
    },
    clipboard: {
      async writeText(text: string): Promise<void> {
        await callNative('device.clipboard.writeText', { text })
      },
    },
    fullscreen: {
      async enter(): Promise<void> {
        await callNative('device.fullscreen.enter', {})
      },
      async exit(): Promise<void> {
        await callNative('device.fullscreen.exit', {})
      },
      isActive(): boolean {
        // 原生窗口全屏状态由宿主维护；组件只需要触发动作，不依赖同步回读
        return false
      },
    },
  }
}

/** Web 剪贴板：优先 Clipboard API，非安全上下文降级为隐藏 textarea + execCommand。 */
async function webWriteClipboard(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
  } catch {
    // Safari/非 HTTPS 可能拒绝，继续走降级
  }
  const area = document.createElement('textarea')
  area.value = text
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  try {
    document.execCommand('copy')
  } finally {
    area.remove()
  }
}

function webDevice(storage: WidgetStorage, http: WidgetHttp): WidgetDevice {
  return {
    getLocation: () => webLocation(storage, http),
    clipboard: { writeText: webWriteClipboard },
    fullscreen: {
      async enter(): Promise<void> {
        if (document.fullscreenElement) return
        await document.documentElement.requestFullscreen()
      },
      async exit(): Promise<void> {
        if (document.fullscreenElement) await document.exitFullscreen()
      },
      isActive(): boolean {
        return Boolean(document.fullscreenElement)
      },
    },
  }
}

function nativeRouter(): WidgetRouter {
  return {
    async open(url: string, options: { newTab?: boolean } = {}): Promise<void> {
      await callNative('router.open', { url, newTab: options.newTab ?? true })
    },
  }
}

/* ------------------------------------------------------------------ */
/* 登录态适配                                                           */
/* ------------------------------------------------------------------ */

const NO_AUTH: WidgetAuth = {
  async isAuthenticated(): Promise<boolean> {
    return false
  },
  async getUser(): Promise<WidgetAuthUser | null> {
    return null
  },
}

/** 即使宿主注入了登录能力，组件没在 manifest 声明 auth 也一律视为未登录。 */
function gateAuth(auth: WidgetAuth | undefined, permissions: readonly WidgetPermission[]): WidgetAuth {
  if (!auth || !permissions.includes('auth')) return NO_AUTH
  return auth
}

/* ------------------------------------------------------------------ */
/* 工厂                                                                */
/* ------------------------------------------------------------------ */

/**
 * 主应用侧唯一出口：为某个小组件实例创建上下文。
 *
 * 推荐传身份对象；字符串形式保留给旧调用/测试，会按 `widgetId=instanceId=cardId`
 * 处理。Storage 命名空间使用 `widgetId:cardId`，重挂载后仍能读到同一卡片缓存，
 * 但 Context 的 instanceId 每次运行都会变化，用于更新事件来源校验。
 */
export interface WidgetContextIdentity {
  widgetId: string
  instanceId: string
  cardId: string
  permissions?: readonly WidgetPermission[]
}

export function createWidgetInstanceId(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return `wi-${c.randomUUID()}`
  return `wi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function createContext(
  identity: string | WidgetContextIdentity,
  options: { platform?: WidgetPlatform; auth?: WidgetAuth } = {},
): WidgetContext {
  const ids: WidgetContextIdentity = typeof identity === 'string'
    ? { widgetId: identity, instanceId: identity, cardId: identity, permissions: [] }
    : identity
  const storageNamespace = `${ids.widgetId}:${ids.cardId}`
  const win = bridgeWindow()
  const platform = options.platform ?? detectPlatform(win)
  const useNative = platform !== 'web' && hasNativeHost(win)

  const storage = useNative ? nativeStorage(storageNamespace) : webStorage(storageNamespace)
  const http: WidgetHttp = useNative
    ? nativeHttp()
    : { get: <T>(url: string, opts?: WidgetHttpOptions) => webGet<T>(url, opts) }

  const device: WidgetDevice = useNative
    ? nativeDevice(ids.widgetId)
    : webDevice(storage, http)

  const router: WidgetRouter = useNative
    ? nativeRouter()
    : {
        open(url: string, options: { newTab?: boolean } = {}): void {
          if (typeof window === 'undefined') return
          window.open(url, options.newTab === false ? '_self' : '_blank', 'noopener,noreferrer')
        },
      }

  return {
    widgetId: ids.widgetId,
    instanceId: ids.instanceId,
    cardId: ids.cardId,
    platform,
    permissions: ids.permissions ?? [],
    storage,
    http,
    device,
    router,
    auth: gateAuth(options.auth, ids.permissions ?? []),
  }
}
