<script lang="ts">
/**
 * Studio 内的 .widget 实时预览宿主。
 *
 * 说明：
 *  - 编译复用仓库同一个 compiler，保证「Studio 里看到的就是 Registry 加载的」；
 *  - 预览直接挂到 Studio 页面（开发宿主），不再走 iframe；发布物仍是脚本，
 *    由 Host 加载，安全边界不变。SFC 里出现 import 时本预览会拒绝，
 *    这类示例请从导航页/组件市场打开真实 Host 预览。
 */
import { defineComponent, h, onBeforeUnmount, ref, watch } from 'vue'
import { compileWidgetSfc } from '@/widget-sfc/compiler.ts'
import { createWidgetComponent } from '@/widget-sfc/runtime/component.ts'
import type {
  WidgetCardConfig,
  WidgetContext,
  WidgetLifecycle,
  WidgetPermission,
} from '@/widgets/widget-contract.ts'
import { hostWidgetAuth } from '@/widgets/host-auth.ts'

type PreviewSize = 'small' | 'medium' | 'large'

export default defineComponent({
  name: 'StudioSfcPreview',
  props: {
    source: { type: String, required: true },
    theme: { type: String, default: 'light' },
    size: { type: String, default: 'medium' },
  },
  emits: {
    log: (_level: 'info' | 'ok' | 'error', _message: string) => true,
    ready: () => true,
  },
  setup(props, { emit, expose }) {
    const stage = ref<HTMLElement | null>(null)
    let current: (HTMLElement & WidgetLifecycle) | null = null
    let seq = 0

    function sharedStorage(): WidgetContext['storage'] {
      const store = new Map<string, string>()
      return {
        async get<T>(key: string) {
          const raw = store.get(key)
          if (raw === undefined) return null
          try { return JSON.parse(raw) as T } catch { return null }
        },
        async set<T>(key: string, value: T) { store.set(key, JSON.stringify(value)) },
        async remove(key: string) { store.delete(key) },
      }
    }

    function makeContext(manifestTag: string, permissions: readonly WidgetPermission[]): WidgetContext {
      const storage = sharedStorage()
      return {
        widgetId: `studio.${manifestTag}`,
        instanceId: `studio-${seq}`,
        cardId: `studio-card-${seq}`,
        platform: 'web',
        permissions,
        storage,
        http: {
          async get<T>(url: string) {
            const response = await fetch(url)
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            return await response.json() as T
          },
        },
        device: {
          async getLocation() {
            return { latitude: 22.5431, longitude: 114.0579, city: '深圳', source: 'fallback' as const }
          },
          clipboard: {
            async writeText(text: string) {
              if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
            },
          },
          fullscreen: {
            async enter() { await stage.value?.requestFullscreen?.() },
            async exit() { if (document.fullscreenElement) await document.exitFullscreen() },
            isActive() { return Boolean(document.fullscreenElement) },
          },
        },
        router: {
          open(url: string, options?: { newTab?: boolean }) {
            if (options?.newTab ?? true) window.open(url, '_blank', 'noopener,noreferrer')
            else window.location.assign(url)
          },
        },
        auth: permissions.includes('auth') ? hostWidgetAuth : { async isAuthenticated() { return false }, async getUser() { return null } },
      } as WidgetContext
    }

    function makeConfig(tag: string, size: PreviewSize): WidgetCardConfig {
      const w = size === 'small' ? 1 : 2
      const hValue = size === 'small' ? 1 : size === 'large' ? 2 : 1
      return {
        cardId: `studio-card-${seq}`,
        widgetId: `studio.${tag}`,
        instanceId: `studio-${seq}`,
        version: '1.0.0',
        title: 'Studio 预览',
        w,
        h: hValue,
        size,
        layout: { tier: size, columns: w, rows: hValue, dimensions: { width: 380, height: 180 }, editing: false, compact: false },
        editing: false,
        compact: false,
        config: {
          defaults: {},
          installation: {},
          instance: {},
          value: {},
        },
        data: {},
      }
    }

    function cleanup(): void {
      if (!current) return
      const el = current
      current = null
      try { el.onWidgetDeactivate?.() } catch { /* 预览清理不阻塞 */ }
      try { el.onWidgetUnmount?.() } catch { /* ignore */ }
      try { el.onWidgetDestroy?.() } catch { /* ignore */ }
      el.remove()
    }

    function compileWithTag(source: string, filename: string) {
      return compileWidgetSfc(source, {
        filename,
        runtimeImport: '__SFC_RUNTIME__',
      })
    }

    function run(): void {
      cleanup()
      emit('log', 'info', '编译 .widget …')
      // 预览永远使用一次性 tag：避免与页面上已注册的官方组件/上次预览冲突。
      const originalTag = props.source.match(/"tag"\s*:\s*"([^"]+)"/)?.[1] ?? 'studio-widget'
      const previewTag = `${originalTag}-studio-${Date.now().toString(36)}-${seq}`
      const source = props.source.replace(/"tag"\s*:\s*"[^"]+"/, `"tag": "${previewTag}"`)
      const result = compileWithTag(source, `${previewTag}.widget`)
      if (result.issues.length) {
        for (const issue of result.issues.slice(0, 4)) {
          emit('log', 'error', `[${issue.block}] ${issue.message}`)
        }
        return
      }
      const tag = result.manifest?.tag ?? previewTag

      const generated = result.code
        .replace(
          /^import\s*\{\s*createWidgetComponent\s*\}\s*from\s*"__SFC_RUNTIME__"\s*\n/m,
          '',
        )
        .replace(/^export\s+default\s+__Widget\s*;?\s*$/m, '')
      if (/^import\s/m.test(generated)) {
        emit('log', 'error', 'SFC 预览暂不支持 import：请把依赖内联，或从真实 Host 页面预览该组件')
        return
      }

      let WidgetClass: CustomElementConstructor
      try {
        const factory = new Function(
          'createWidgetComponent',
          `${generated}\nreturn __Widget`,
        ) as (factoryFn: typeof createWidgetComponent) => CustomElementConstructor
        WidgetClass = factory(createWidgetComponent)
      } catch (error) {
        emit('log', 'error', `执行编译产物失败：${error instanceof Error ? error.message : String(error)}`)
        return
      }

      void WidgetClass
      const el = document.createElement(tag) as HTMLElement & WidgetLifecycle & {
        context?: WidgetContext
        config?: WidgetCardConfig
      }
      seq += 1
      const size = props.size === 'small' || props.size === 'large' ? props.size : 'medium'
      current = el
      el.context = makeContext(tag, result.manifest?.permissions ?? [])
      el.config = makeConfig(tag, size)
      stage.value?.appendChild(el)
      try {
        void el.onWidgetCreate?.()
        void el.onWidgetMount?.()
        void el.onWidgetActivate?.()
      } catch (error) {
        emit('log', 'error', `生命周期执行失败：${error instanceof Error ? error.message : String(error)}`)
      }
      emit('log', 'ok', `预览已渲染 <${tag}>`)
      emit('ready')
    }

    function sizeStyle(): Record<string, string> {
      if (props.size === 'small') return { width: '180px', height: '180px' }
      if (props.size === 'large') return { width: '380px', height: '380px' }
      return { width: '380px', height: '180px' }
    }

    watch(() => props.theme, () => run())
    onBeforeUnmount(cleanup)

    expose({ run, cleanup })

    return () => h('div', {
      ref: stage,
      class: ['studio-sfc-preview', `is-${props.theme}`],
      style: sizeStyle(),
    })
  },
})

</script>
