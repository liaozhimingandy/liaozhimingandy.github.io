/**
 * SFC 运行时适配层：把编译后的 script 对象、lit-html 模板和 CSS 组装成 Lit 3 组件。
 *
 * 这里不是 Vue Runtime：
 *  - state 使用轻量 Proxy 触发 Lit requestUpdate；
 *  - computed 每次渲染重新求值；
 *  - methods 绑定到组件实例；
 *  - 七个 Widget Contract 生命周期直接暴露给 Host 调用。
 */
import { LitElement, css, html, nothing, unsafeCSS, type TemplateResult } from 'lit'
import { defineWidget, emitWidgetUpdate } from '../../widgets/sdk.ts'
import type {
  WidgetCardConfig,
  WidgetContext,
  WidgetLayoutContext,
  WidgetLifecycle,
  WidgetManifest,
  WidgetUpdateOperation,
} from '../../widgets/widget-contract.ts'
import type { WidgetSfcScriptObject } from '../types.ts'

export interface WidgetSfcRuntimeMeta {
  tag: string
  manifest: WidgetManifest
  template: string
  style: string
  configDefaults: Record<string, unknown>
  configSchema: Record<string, unknown>
  sourceFile: string
}

type Dictionary = Record<string, unknown>

function isPlainObject(value: unknown): value is Dictionary {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
}

/** 递归包装 state，使对象/数组的赋值也能通知 Lit 更新。 */
function reactiveState<T extends Dictionary>(target: T, notify: () => void): T {
  const cache = new WeakMap<object, unknown>()
  const wrap = (value: unknown): unknown => {
    if (!isPlainObject(value) && !Array.isArray(value)) return value
    const cached = cache.get(value)
    if (cached) return cached
    const proxy = new Proxy(value as Dictionary, {
      get(object, key, receiver) {
        return wrap(Reflect.get(object, key, receiver))
      },
      set(object, key, next, receiver) {
        const previous = Reflect.get(object, key, receiver)
        const result = Reflect.set(object, key, next, receiver)
        if (!Object.is(previous, next)) notify()
        return result
      },
      deleteProperty(object, key) {
        const existed = Reflect.has(object, key)
        const result = Reflect.deleteProperty(object, key)
        if (existed) notify()
        return result
      },
    })
    cache.set(value, proxy)
    return proxy
  }
  return wrap(target) as T
}

function classValue(value: unknown): string {
  if (value === null || value === undefined || value === false) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(classValue).filter(Boolean).join(' ')
  if (typeof value === 'object') {
    return Object.entries(value as Dictionary)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => key)
      .join(' ')
  }
  return String(value)
}

function styleValue(value: unknown): string {
  if (value === null || value === undefined || value === false) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(styleValue).filter(Boolean).join(' ')
  if (typeof value === 'object') {
    return Object.entries(value as Dictionary)
      .filter(([, v]) => v !== null && v !== undefined && v !== false)
      .map(([key, v]) => `${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${String(v)}`)
      .join(';')
  }
  return String(value)
}

function interp(value: unknown): string {
  return value === null || value === undefined || value === false ? '' : String(value)
}

/** 事件 detail 必须是普通对象，不能把 state Proxy 传给 Host。 */
function plainData<T>(value: T): T {
  try {
    return structuredClone(value)
  } catch {
    try {
      return JSON.parse(JSON.stringify(value)) as T
    } catch {
      return value
    }
  }
}

function bindMethods(instance: object, methods: Record<string, (...args: unknown[]) => unknown>): void {
  for (const [name, method] of Object.entries(methods)) {
    if (typeof method !== 'function') continue
    Object.defineProperty(instance, name, {
      configurable: true,
      enumerable: false,
      value: method.bind(instance),
      writable: true,
    })
  }
}

export function createWidgetComponent(
  script: WidgetSfcScriptObject,
  meta: WidgetSfcRuntimeMeta,
): CustomElementConstructor {
  const computedMap = script.computed ?? {}
  const methodsMap = script.methods ?? {}
  const computedNames = new Set(Object.keys(computedMap))
  const methodNames = new Set(Object.keys(methodsMap))

  // 模板只编译一次；此前每个实例构造时都会 new Function，预览多张卡片时重复开销明显。
  const renderTemplate = new Function(
    '__ctx',
    '__html',
    'nothing',
    '__interp',
    '__class',
    '__style',
    meta.template,
  ) as (
    ctx: unknown,
    htmlFn: unknown,
    nothingFn: unknown,
    interpFn: unknown,
    classFn: unknown,
    styleFn: unknown,
  ) => unknown

  class WidgetSfcElement extends LitElement implements WidgetLifecycle {
    static override properties = {
      context: { attribute: false },
      config: { attribute: false },
    }

    static override styles = css`${unsafeCSS(meta.style)}`

    declare context?: WidgetContext
    declare config?: WidgetCardConfig

    private __stateProxy!: Dictionary
    private __destroyed = false

    constructor() {
      super()
      const initialState = (script.state?.call(this) ?? {}) as Dictionary
      this.__stateProxy = reactiveState(initialState, () => this.requestUpdate())
      bindMethods(this, methodsMap)
    }

    private get __props(): Dictionary {
      return { ...meta.configDefaults, ...(this.config?.config?.value ?? {}) }
    }

    /** 给脚本 methods 和测试使用的显式入口。 */
    get state(): Dictionary {
      return this.__stateProxy
    }

    get props(): Dictionary {
      return this.__props
    }

    get data(): Readonly<Partial<Dictionary>> {
      return this.config?.data ?? {}
    }

    /** 卡片布局快照：SFC 的 computed 里用 this.layout.rows / columns 判断疏密。 */
    get layout(): WidgetLayoutContext | undefined {
      return this.config?.layout
    }

    get contextValue(): WidgetContext | undefined {
      return this.context
    }

    emitUpdate(data?: Partial<Dictionary>, options?: { operation?: WidgetUpdateOperation; remove?: string[] }): boolean {
      if (!this.config) return false
      return emitWidgetUpdate(this, this.config, plainData(data ?? {}), options)
    }

    private __scriptCall(name: keyof WidgetSfcScriptObject, ...args: unknown[]): unknown {
      const fn = script[name]
      if (typeof fn !== 'function') return undefined
      return (fn as (...params: unknown[]) => unknown).apply(this, args)
    }

    private __createTemplateContext(): Dictionary {
      const state = this.__stateProxy
      const props = this.__props
      const self = this
      // 同一次 render 内 computed 只求值一次；避免模板中多次引用同一 computed 时重复计算。
      const computedCache = new Map<string, unknown>()
      return new Proxy({}, {
        has(_target, key) {
          if (typeof key !== 'string') return false
          return key in state
            || key in props
            || computedNames.has(key)
            || methodNames.has(key)
            || [
              'props',
              'config',
              'data',
              'context',
              'state',
              'layout',
              'editing',
              'compact',
              'size',
              'title',
              'emitUpdate',
            ].includes(key)
        },
        get(_target, key) {
          if (key === Symbol.unscopables) return undefined
          if (typeof key !== 'string') return undefined
          if (key in state) return state[key]
          if (key in props) return props[key]
          if (computedNames.has(key)) {
            if (!computedCache.has(key)) computedCache.set(key, computedMap[key].call(self))
            return computedCache.get(key)
          }
          if (methodNames.has(key)) return (self as unknown as Dictionary)[key]
          switch (key) {
            case 'props':
            case 'config':
              return props
            case 'data':
              return self.data
            case 'context':
              return self.context
            case 'state':
              return state
            case 'layout':
              return self.config?.layout
            case 'editing':
              return self.config?.editing ?? false
            case 'compact':
              return self.config?.compact ?? props.compact ?? false
            case 'size':
              return self.config?.size
            case 'title':
              return self.config?.title
            case 'emitUpdate':
              return self.emitUpdate.bind(self)
            default:
              return undefined
          }
        },
        set(_target, key, value) {
          if (typeof key === 'string' && key in state) {
            state[key] = value
            return true
          }
          return false
        },
      })
    }

    override render(): TemplateResult | typeof nothing {
      if (this.__destroyed) return nothing
      const ctx = this.__createTemplateContext()
      return renderTemplate(ctx, html, nothing, interp, classValue, styleValue) as TemplateResult
    }

    onWidgetCreate(): void | Promise<void> {
      return this.__scriptCall('onWidgetCreate') as void | Promise<void>
    }

    onWidgetMount(): void | Promise<void> {
      return this.__scriptCall('onWidgetMount') as void | Promise<void>
    }

    onWidgetActivate(): void | Promise<void> {
      return this.__scriptCall('onWidgetActivate') as void | Promise<void>
    }

    onWidgetUpdate(changes: unknown): void | Promise<void> {
      return this.__scriptCall('onWidgetUpdate', changes) as void | Promise<void>
    }

    onWidgetDeactivate(): void | Promise<void> {
      return this.__scriptCall('onWidgetDeactivate') as void | Promise<void>
    }

    onWidgetUnmount(): void | Promise<void> {
      return this.__scriptCall('onWidgetUnmount') as void | Promise<void>
    }

    onWidgetDestroy(): void | Promise<void> {
      this.__destroyed = true
      return this.__scriptCall('onWidgetDestroy') as void | Promise<void>
    }
  }

  defineWidget(meta.tag, WidgetSfcElement, meta.manifest)
  return WidgetSfcElement
}
