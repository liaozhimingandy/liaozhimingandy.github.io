import { useEffect, useRef, useState } from 'react'
import { createContext, createWidgetInstanceId } from '@/widgets/widget-context'
import { loadWidget, resolveWidgetResult } from '@/widgets/registry'
import {
  applyWidgetDataPatch,
  isWidgetUpdateDetail,
  isWidgetUpdateForInstance,
  resolveWidgetConfig,
  type WidgetCardConfig,
  type WidgetLayoutContext,
  type WidgetLifecycle,
  type WidgetSizeTier,
} from '@/widgets/sdk'
import type { NavCard } from './types'

interface Props {
  card: NavCard
  editing: boolean
  onUpdateData: (data: Record<string, unknown>) => void
}

function sizeTier(card: NavCard): WidgetSizeTier {
  if (card.size) return card.size
  if ((card.w ?? 1) >= 2 && (card.h ?? 1) >= 2) return 'large'
  if ((card.w ?? 1) <= 1 && (card.h ?? 1) <= 1) return 'small'
  return 'medium'
}

function buildConfig(card: NavCard, instanceId: string, version: string, dimensions = { width: 0, height: 0 }): WidgetCardConfig {
  const tier = sizeTier(card)
  const w = card.w ?? 1
  const h = card.h ?? 1
  const layout: WidgetLayoutContext = {
    tier,
    columns: w,
    rows: h,
    dimensions,
    editing: false,
    compact: card.size === 'small' || (w <= 1 && h <= 1),
  }
  return {
    cardId: card.id,
    widgetId: card.widgetId ?? card.widget ?? '',
    instanceId,
    version,
    title: card.title,
    w,
    h,
    size: tier,
    layout,
    editing: false,
    compact: layout.compact,
    config: resolveWidgetConfig({}, {}, card.config ?? {}),
    data: (card.data ?? {}) as Record<string, unknown>,
  }
}

type WidgetElement = HTMLElement & WidgetLifecycle & {
  context?: unknown
  config?: WidgetCardConfig
  requestUpdate?: () => void
}

/** 真正挂载 Lit 自定义元素，替代上一版的 React 静态占位。 */
export function LitWidgetHost({ card, editing, onUpdateData }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const elementRef = useRef<WidgetElement | null>(null)
  const instanceRef = useRef('')
  const versionRef = useRef('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let observer: ResizeObserver | null = null
    const host = hostRef.current
    if (!host) return
    setError('')
    host.replaceChildren()

    const mount = async () => {
      const kind = card.widgetId ? ((): string | null => {
        const sfc = card.widgetId
        return sfc ?? null
      })() : (card.widget ?? null)
      if (!kind) { setError('该卡片不是 Lit 小组件'); return }
      const result = resolveWidgetResult(kind, card.widgetVersion)
      if (!result.ok) throw new Error(result.error.message)
      await loadWidget(result.widget)
      if (cancelled) return

      const instanceId = createWidgetInstanceId()
      const context = createContext({
        widgetId: result.widget.widgetId,
        instanceId,
        cardId: card.id,
        permissions: result.widget.manifest.permissions ?? [],
      })
      const element = document.createElement(result.widget.tag) as WidgetElement
      element.context = context
      element.config = buildConfig(card, instanceId, result.widget.version)
      instanceRef.current = instanceId
      versionRef.current = result.widget.version
      elementRef.current = element

      const onWidgetUpdate = (event: Event) => {
        const detail = (event as CustomEvent<unknown>).detail
        if (!isWidgetUpdateDetail<Record<string, unknown>>(detail)) return
        if (!isWidgetUpdateForInstance(detail, {
          widgetId: result.widget.widgetId,
          instanceId,
          cardId: card.id,
          version: result.widget.version,
        })) return
        onUpdateData(applyWidgetDataPatch((card.data ?? {}) as Record<string, unknown>, detail))
      }
      element.addEventListener('widget-update', onWidgetUpdate)
      host.replaceChildren(element)

      requestAnimationFrame(() => {
        if (cancelled || !host.contains(element)) return
        element.onWidgetCreate?.()
        element.onWidgetMount?.()
        element.onWidgetActivate?.()
        observer = new ResizeObserver(() => {
          if (!element.config) return
          const rect = element.getBoundingClientRect()
          const next = buildConfig(card, instanceId, result.widget.version, {
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          })
          element.config = next
          element.requestUpdate?.()
        })
        observer.observe(element)
      })

      ;(element as WidgetElement & { __cleanup?: () => void }).__cleanup = () => {
        element.removeEventListener('widget-update', onWidgetUpdate)
        try { element.onWidgetDeactivate?.(); element.onWidgetUnmount?.(); element.onWidgetDestroy?.() } catch { /* 组件自清理失败不阻塞 */ }
      }
    }

    void mount().catch((e) => {
      if (cancelled) return
      const message = e instanceof Error ? e.message : '组件加载失败'
      setError(message)
      console.error('[widget-host] 官方组件加载失败', e)
    })

    return () => {
      cancelled = true
      observer?.disconnect()
      const element = elementRef.current as (WidgetElement & { __cleanup?: () => void }) | null
      element?.__cleanup?.()
      elementRef.current = null
      instanceRef.current = ''
      host.replaceChildren()
    }
    // 只按组件身份重建；尺寸/数据通过下面的 update 同步。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id, card.widget, card.widgetId, card.widgetVersion])

  // data / layout / editing 变化只更新契约，不重建 Lit 实例（定时器不会被打断）。
  useEffect(() => {
    const element = elementRef.current
    if (!element) return
    const next = buildConfig(card, instanceRef.current, versionRef.current, element.config?.layout.dimensions ?? { width: 0, height: 0 })
    next.editing = Boolean(editing)
    next.layout.editing = Boolean(editing)
    element.config = next
    element.onWidgetUpdate?.({ reason: 'config', config: next })
    element.requestUpdate?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.data, card.w, card.h, card.size, editing])

  if (error) {
    return (
      <div className="widget-cell">
        <div className="widget-fallback">
          <div className="fallback-block">
            <div className="fallback-title">组件暂不可用</div>
            <div className="fallback-text">{error}</div>
          </div>
        </div>
      </div>
    )
  }

  return <div ref={hostRef} className="widget-cell" data-widget-card-id={card.id} />
}

export default LitWidgetHost
