<script setup lang="ts">
/**
 * LitWidgetCell：Vue 侧的 Widget Host 适配层（P1 Contract 接入版）。
 *
 * 职责：
 * 1. 通过 Registry 解析官方 Widget Manifest / SemVer；
 * 2. 每次运行创建唯一 instanceId，并创建与 instanceId 关联的 Context；
 * 3. 动态渲染 Registry 返回的 tag，不再维护 12 个硬编码模板；
 * 4. 校验 `widget-update` 的来源实例，按统一 merge/replace/remove patch 合并；
 * 5. 给组件提供 layout/config/data 快照，并调用 P1 Lifecycle 钩子。
 *
 * P2 Runtime、P3 Capability Broker 不在本文件实现；本文件只提供稳定接入点。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  createContext,
  createWidgetInstanceId,
  type WidgetContext,
} from '../../widgets/widget-context.ts'
import {
  loadWidget,
  resolveWidgetResult,
  type ResolvedWidget,
  type WidgetKey,
} from '../../widgets/registry.ts'
import {
  OFFICIAL_WIDGET_KEYS,
  widgetIdForKind,
  type OfficialWidgetKey,
} from '../../widgets/official-widgets.ts'
import { sfcWidgetByKey, sfcWidgetById } from '../../widget-sfc/sfc-widgets.ts'
import { hostWidgetAuth } from '../../widgets/host-auth.ts'
import {
  WIDGET_EVENTS,
  type WidgetCardConfig,
  type WidgetLayoutContext,
  type WidgetLifecycle,
  type WidgetSizeTier,
  applyWidgetDataPatch,
  isWidgetUpdateDetail,
  isWidgetUpdateForInstance,
  resolveWidgetConfig,
} from '../../widgets/sdk.ts'
import type { NavCard } from '../types.ts'

const props = defineProps<{
  card: NavCard
  /** 编辑态由卡片壳处理；容器把它透传给 Lit 组件，便于组件调整交互 */
  editing?: boolean
}>()

const emit = defineEmits<{
  (e: 'update-data', data: Record<string, unknown>): void
}>()

/** 文件夹是高频内置组件：历史 system-folder 社区包一律让位给本地 also.folder。 */
const isBuiltinFolder = computed(() => {
  if (props.card.widget === 'folder' || props.card.widgetId === 'also.folder') return true
  const c = props.card.community
  if (!c) return false
  return /folder|文件夹/i.test(`${c.tag ?? ''} ${c.slug ?? ''} ${c.name ?? ''}`)
})

const widgetKey = computed<WidgetKey | null>(() => {
  // SFC 示例通过显式 widgetId 接入同一 Host；普通卡片仍按 12 个官方 kind 路由。
  if (isBuiltinFolder.value) return 'folder'
  const explicitId = props.card.widgetId
  if (explicitId) {
    const sfc = sfcWidgetById(explicitId)
    if (sfc) return sfc.key
  }
  const kind = props.card.widget
  return kind && OFFICIAL_WIDGET_KEYS.includes(kind as OfficialWidgetKey) ? kind as OfficialWidgetKey : null
})

const widgetId = computed(() => {
  if (isBuiltinFolder.value) return 'also.folder'
  if (props.card.community) return props.card.community.packageId
  if (props.card.widgetId) return props.card.widgetId
  const key = widgetKey.value
  if (!key) return ''
  return sfcWidgetByKey(key)?.id ?? widgetIdForKind(key as OfficialWidgetKey)
})
const context = ref<WidgetContext | null>(null)
const ready = ref(false)
const tag = ref('')
const version = ref('')
const instanceId = ref('')
const resolved = ref<ResolvedWidget | null>(null)
const errorText = ref('')
const hostEl = ref<HTMLElement | null>(null)
const widgetEl = ref<HTMLElement | null>(null)
const dimensions = ref({ width: 0, height: 0 })
let generation = 0
let resizeObserver: ResizeObserver | null = null
let mountedLifecycleInstance = ''

const data = computed<Record<string, unknown>>(() => (props.card.data ?? {}) as unknown as Record<string, unknown>)
const compact = computed(() => props.card.size === 'small' || (props.card.w <= 1 && props.card.h <= 1))
const sizeTier = computed<WidgetSizeTier>(() => {
  if (props.card.size) return props.card.size
  if (props.card.w >= 2 && props.card.h >= 2) return 'large'
  if (props.card.w <= 1 && props.card.h <= 1) return 'small'
  return 'medium'
})
const layout = computed<WidgetLayoutContext>(() => ({
  tier: sizeTier.value,
  columns: props.card.w,
  rows: props.card.h,
  dimensions: dimensions.value,
  editing: Boolean(props.editing),
  compact: compact.value,
}))

const instanceConfig = computed<Record<string, unknown>>(() => props.card.config ?? {})
const configSnapshot = computed(() => resolveWidgetConfig({}, {}, instanceConfig.value))

/** 统一 Config：所有组件拿同一个结构；weather 的 city/cached 是 data 的派生只读字段。 */
const widgetConfig = computed<WidgetCardConfig<Record<string, unknown>> & {
  city?: string
  cached?: unknown
}>(() => ({
  cardId: props.card.id,
  widgetId: widgetId.value,
  instanceId: instanceId.value,
  version: version.value,
  title: props.card.title,
  w: props.card.w,
  h: props.card.h,
  size: sizeTier.value,
  layout: layout.value,
  editing: Boolean(props.editing),
  compact: compact.value,
  config: configSnapshot.value,
  data: data.value,
  city: data.value.city as string | undefined,
  cached: data.value.cached,
}))

function clearResizeObserver(): void {
  resizeObserver?.disconnect()
  resizeObserver = null
}

function observeHostSize(): void {
  clearResizeObserver()
  const element = hostEl.value
  if (!element) return
  const measure = () => {
    const rect = element.getBoundingClientRect()
    dimensions.value = { width: Math.round(rect.width), height: Math.round(rect.height) }
  }
  measure()
  if (typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(() => measure())
  resizeObserver.observe(element)
}

function callLifecycle(
  hook: keyof WidgetLifecycle,
  changes?: Parameters<NonNullable<WidgetLifecycle['onWidgetUpdate']>>[0],
): void {
  const element = widgetEl.value as (HTMLElement & WidgetLifecycle) | null
  if (!element || typeof element[hook] !== 'function') return
  try {
    const result = hook === 'onWidgetUpdate'
      ? element.onWidgetUpdate?.(changes!)
      : (element[hook] as (() => void | Promise<void> | undefined))?.()
    if (result && typeof (result as Promise<void>).then === 'function') {
      void (result as Promise<void>).catch((error) => {
        console.error(`[widget-lifecycle] ${String(hook)} 失败`, error)
      })
    }
  } catch (error) {
    console.error(`[widget-lifecycle] ${String(hook)} 失败`, error)
  }
}

async function afterReady(): Promise<void> {
  await nextTick()
  observeHostSize()
  if (!ready.value) return
  if (mountedLifecycleInstance !== instanceId.value) {
    mountedLifecycleInstance = instanceId.value
    callLifecycle('onWidgetCreate')
    callLifecycle('onWidgetMount')
    callLifecycle('onWidgetActivate')
  }
}

function notifyLifecycleUpdate(reason: 'config' | 'data' | 'layout' | 'editing' | 'host'): void {
  if (!ready.value || !widgetEl.value) return
  callLifecycle('onWidgetUpdate', {
    reason,
    config: widgetConfig.value,
  })
}

async function reload(): Promise<void> {
  const current = ++generation
  const previousInstance = instanceId.value
  if (ready.value && previousInstance) {
    callLifecycle('onWidgetDeactivate')
    callLifecycle('onWidgetUnmount')
    callLifecycle('onWidgetDestroy')
    mountedLifecycleInstance = ''
  }
  ready.value = false
  errorText.value = ''
  tag.value = ''
  version.value = ''
  resolved.value = null
  clearResizeObserver()
  context.value = null
  widgetEl.value = null

  const community = props.card.community
  if (community && !isBuiltinFolder.value) {
    try {
      // 社区组件只加载预编译运行时；SFC 编译器仅存在于 Widget Studio。
      const { ensureCommunityWidget } = await import('../../widget-sfc/community-runtime.ts')
      const runtime = await ensureCommunityWidget(community)
      if (current !== generation) return
      tag.value = runtime.tag
      version.value = String(community.version)
      instanceId.value = createWidgetInstanceId()
      context.value = createContext({
        widgetId: community.packageId,
        instanceId: instanceId.value,
        cardId: props.card.id,
        permissions: runtime.manifest.permissions ?? [],
      }, { auth: hostWidgetAuth })
      ready.value = true
      void afterReady()
    } catch (error) {
      if (current !== generation) return
      instanceId.value = ''
      errorText.value = error instanceof Error ? error.message : '社区组件加载失败'
      console.error('[widget-community] 动态编译失败，已显示占位', error)
    }
    return
  }

  const key = widgetKey.value
  if (!key) {
    instanceId.value = ''
    errorText.value = '该卡片不是 Lit 小组件'
    return
  }

  const requested = props.card.widgetVersion
  const result = resolveWidgetResult(key, requested)
  if (!result.ok) {
    instanceId.value = ''
    errorText.value = result.error.message
    console.warn('[widget-registry] 无法解析组件版本', result.error)
    return
  }

  resolved.value = result.widget
  tag.value = result.widget.tag
  version.value = result.widget.version
  instanceId.value = createWidgetInstanceId()
  context.value = createContext({
    widgetId: result.widget.widgetId,
    instanceId: instanceId.value,
    cardId: props.card.id,
    permissions: result.widget.manifest.permissions ?? [],
  }, { auth: hostWidgetAuth })

  if (result.widget.degraded) {
    console.warn('[widget-registry] 组件版本降级', {
      key,
      requested: result.widget.requested,
      loaded: result.widget.version,
    })
  }

  try {
    await loadWidget(result.widget)
    if (current !== generation) return
    ready.value = true
    void afterReady()
  } catch (error) {
    if (current !== generation) return
    errorText.value = error instanceof Error ? error.message : '组件加载失败'
    console.error('[widget-registry] 组件加载失败，已显示占位', error)
  }
}

onMounted(() => { void reload() })

watch(
  [
    widgetKey,
    () => props.card.id,
    () => props.card.widgetVersion,
    () => props.card.community?.packageId,
    () => props.card.community?.version,
    () => props.card.community?.sha256,
  ],
  () => { void reload() },
)

// data/config/layout/editing 只触发 UPDATE 契约，不重建组件。
watch(data, () => notifyLifecycleUpdate('data'), { deep: true })
watch(instanceConfig, () => notifyLifecycleUpdate('config'), { deep: true })
watch(() => [props.card.w, props.card.h, props.card.size, props.editing], () => notifyLifecycleUpdate('layout'), { deep: true })

onBeforeUnmount(() => {
  if (ready.value && instanceId.value) {
    callLifecycle('onWidgetDeactivate')
    callLifecycle('onWidgetUnmount')
    callLifecycle('onWidgetDestroy')
  }
  ready.value = false
  generation += 1
  clearResizeObserver()
  context.value = null
  widgetEl.value = null
  mountedLifecycleInstance = ''
})

/** 校验来源实例后，按统一 patch 合并；来源不匹配直接拒绝。 */
function onWidgetUpdate(event: Event): void {
  const detail = (event as CustomEvent<unknown>).detail
  if (!isWidgetUpdateDetail<Record<string, unknown>>(detail)) {
    console.warn('[widget-host] 忽略不合法更新事件', detail)
    return
  }
  if (!isWidgetUpdateForInstance(detail, {
    widgetId: widgetId.value,
    instanceId: instanceId.value,
    cardId: props.card.id,
    version: version.value,
  })) {
    console.warn('[widget-host] 忽略来源不匹配的更新事件', {
      detail: {
        widgetId: detail.widgetId,
        instanceId: detail.instanceId,
        cardId: detail.cardId,
        version: detail.version,
      },
      expected: {
        widgetId: widgetId.value,
        instanceId: instanceId.value,
        cardId: props.card.id,
        version: version.value,
      },
    })
    return
  }
  const next = applyWidgetDataPatch(data.value, detail)
  emit('update-data', next)
}

/** 事件名常量由 SDK 公开，P2 Runtime 会在此基础上建立完整状态机。 */
void WIDGET_EVENTS
</script>

<template>
  <div
    ref="hostEl"
    class="widget-cell"
    :data-widget-id="widgetId || undefined"
    :data-widget-instance-id="instanceId || undefined"
    :data-widget-card-id="card.id"
  >
    <component
      v-if="ready && tag"
      :is="tag"
      ref="widgetEl"
      :context.prop="context"
      :config.prop="widgetConfig"
      @widget-update="onWidgetUpdate"
    />
    <div v-else class="widget-fallback">
      <div v-if="errorText" class="fallback-block">
        <div class="fallback-title">组件暂不可用</div>
        <div class="fallback-text">{{ errorText }}</div>
        <button class="fallback-retry" type="button" @click.stop="reload">重试</button>
      </div>
      <div v-else class="fallback-block">
        <div class="fallback-title">正在加载小组件…</div>
        <div class="fallback-text">{{ widgetKey ?? 'unknown' }} v{{ version || '…' }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.widget-cell {
  box-sizing: border-box;
  width: 100%;
  /* 底部让出最后一行图标文字带，使组件高度与同排图标高度一致 */
  height: calc(100% - var(--widget-label-band, 20px));
  position: relative;
  z-index: 1;
  /* 组件卡片外层为了显示悬浮名称不能裁剪，圆角改由这一层继承并裁切 */
  border-radius: inherit;
  overflow: hidden;
}
.widget-fallback {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 14px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  color: var(--nav-text);
  overflow: hidden;
}
.fallback-title { font-size: 13px; font-weight: 600; }
.fallback-text { font-size: 11px; color: var(--nav-text-2); word-break: break-word; }
.fallback-retry {
  align-self: flex-start;
  margin-top: 4px;
  border: 1px solid var(--nav-tool-border, rgba(148, 163, 184, 0.35));
  border-radius: 6px;
  padding: 3px 10px;
  background: var(--nav-tool-bg, rgba(148, 163, 184, 0.12));
  color: var(--nav-text);
  font-size: 11px;
  cursor: pointer;
}
</style>
