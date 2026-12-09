import { forwardRef, useImperativeHandle, useRef } from 'react'
import { compileWidgetSfc } from '@/widget-sfc/compiler'
import { createWidgetComponent } from '@/widget-sfc/runtime/component'
import { createContext } from '@/widgets/widget-context'
import type { WidgetCardConfig, WidgetContext, WidgetLifecycle } from '@/widgets/widget-contract'

type PreviewSize = 'small' | 'medium' | 'large'
type LogLevel = 'info' | 'ok' | 'error'

export interface StudioPreviewHandle {
  run: () => void
  cleanup: () => void
}

interface Props {
  source: string
  theme: 'light' | 'dark'
  size: PreviewSize
  onLog: (level: LogLevel, message: string) => void
  onReady: () => void
}

type PreviewElement = HTMLElement & WidgetLifecycle & {
  context?: WidgetContext
  config?: WidgetCardConfig
}

function previewDimensions(size: PreviewSize) {
  if (size === 'small') return { width: 180, height: 180 }
  if (size === 'large') return { width: 380, height: 380 }
  return { width: 380, height: 180 }
}

function previewConfig(tag: string, size: PreviewSize, seq: number): WidgetCardConfig {
  const dims = previewDimensions(size)
  const w = size === 'small' ? 1 : 2
  const h = size === 'small' ? 1 : size === 'large' ? 2 : 1
  return {
    cardId: `studio-card-${seq}`,
    widgetId: `studio.${tag}`,
    instanceId: `studio-${seq}`,
    version: '1.0.0',
    title: 'Studio 预览',
    w,
    h,
    size,
    layout: {
      tier: size,
      columns: w,
      rows: h,
      dimensions: { width: dims.width, height: dims.height },
      editing: false,
      compact: false,
    },
    editing: false,
    compact: false,
    config: { defaults: {}, installation: {}, instance: {}, value: {} },
    data: {},
  }
}

export const StudioSfcPreview = forwardRef<StudioPreviewHandle, Props>(function StudioSfcPreview(
  { source, theme, size, onLog, onReady },
  ref,
) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const currentRef = useRef<PreviewElement | null>(null)
  const seqRef = useRef(0)

  const cleanup = () => {
    const element = currentRef.current
    if (!element) return
    currentRef.current = null
    try { element.onWidgetDeactivate?.() } catch { /* ignore */ }
    try { element.onWidgetUnmount?.() } catch { /* ignore */ }
    try { element.onWidgetDestroy?.() } catch { /* ignore */ }
    element.remove()
  }

  const run = () => {
    cleanup()
    onLog('info', '编译 .widget …')
    const originalTag = source.match(/"tag"\s*:\s*"([^"]+)"/)?.[1] ?? 'studio-widget'
    const previewTag = `${originalTag}-studio-${Date.now().toString(36)}-${seqRef.current}`
    const taggedSource = source.replace(/"tag"\s*:\s*"[^"]+"/, `"tag": "${previewTag}"`)
    let compiled
    try {
      compiled = compileWidgetSfc(taggedSource, {
        filename: `${previewTag}.widget`,
        runtimeImport: '',
        format: 'function',
        tag: previewTag,
      })
    } catch (error) {
      onLog('error', `编译失败：${error instanceof Error ? error.message : String(error)}`)
      return
    }
    if (compiled.issues.length) {
      for (const issue of compiled.issues.slice(0, 4)) {
        onLog('error', `[${issue.block}] ${issue.message}`)
      }
      return
    }
    if (!compiled.code) {
      onLog('error', '编译产物为空')
      return
    }
    let widgetConstructor: CustomElementConstructor
    try {
      const factory = new Function('createWidgetComponent', 'tag', compiled.code) as (
        runtime: typeof createWidgetComponent,
        tag: string,
      ) => CustomElementConstructor
      widgetConstructor = factory(createWidgetComponent, previewTag)
    } catch (error) {
      onLog('error', `执行编译产物失败：${error instanceof Error ? error.message : String(error)}`)
      return
    }
    const tag = compiled.manifest?.tag ?? previewTag
    const stage = stageRef.current
    if (!stage) return
    const seq = seqRef.current
    seqRef.current += 1
    const element = document.createElement(tag) as PreviewElement
    const context = createContext(
      {
        widgetId: `studio.${tag}`,
        instanceId: `studio-${seq}`,
        cardId: `studio-card-${seq}`,
        permissions: compiled.manifest?.permissions ?? [],
      },
      { platform: 'web' },
    )
    element.context = context
    element.config = previewConfig(tag, size, seq)
    currentRef.current = element
    stage.replaceChildren(element)
    try {
      void element.onWidgetCreate?.()
      void element.onWidgetMount?.()
      void element.onWidgetActivate?.()
    } catch (error) {
      onLog('error', `生命周期执行失败：${error instanceof Error ? error.message : String(error)}`)
    }
    void widgetConstructor
    onLog('ok', `预览已渲染 <${tag}>`)
    onReady()
  }

  useImperativeHandle(ref, () => ({ run, cleanup }))

  return (
    <div
      ref={stageRef}
      className={`studio-sfc-preview is-${theme}`}
      style={previewDimensions(size)}
    />
  )
})

export default StudioSfcPreview
