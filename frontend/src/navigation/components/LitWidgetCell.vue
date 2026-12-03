<script setup lang="ts">
/**
 * LitWidgetCell：Vue 侧的“小组件容器/适配层”。
 *
 * 它不是小组件本体，只负责四件事：
 * 1. 动态加载 Lit 编译出的 Web Component JS；
 * 2. 通过 `createContext()` 创建 WidgetContext（平台嗅探在这里发生）；
 * 3. 用 Vue 的 `.prop` 修饰符把 Context / 配置作为 **属性** 注入元素，
 *    避免对象被序列化成 HTML attribute；
 * 4. 把 Lit 抛出的 `widget-update` 转成 Vue 的 `update-data`，让卡片配置继续走
 *    原有的保存/云同步链路。
 *
 * 占格：这个组件自身不写 `grid-column: span X`，2x2 由 NavCanvas 的 CSS Grid
 * 根据 card.w/card.h 控制；Lit 根节点只负责 100% 撑满。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createContext, type WidgetContext } from '../../widgets/widget-context.ts'
import { resolveWidget, type WidgetKey } from '../../widgets/registry.ts'
import type { WeatherWidgetConfig, WeatherWidgetUpdate } from '../../widgets/also-weather.ts'
import type { ClockWidgetConfig } from '../../widgets/also-clock.ts'
import type { NavCard, WeatherCardData } from '../types.ts'

const props = defineProps<{
  card: NavCard
  /** 编辑态由卡片壳处理；容器保留该参数以兼容现有调用，不参与渲染 */
  editing?: boolean
}>()

const emit = defineEmits<{
  (e: 'update-data', data: WeatherCardData): void
}>()

/** 只有已经迁移到 Lit 的组件才交给本容器；其他组件仍由 NavCard 映射到 Vue。 */
const widgetKey = computed<WidgetKey | null>(() => {
  if (props.card.widget === 'weather') return 'weather'
  if (props.card.widget === 'clock') return 'clock'
  return null
})

const context = ref<WidgetContext | null>(null)
const ready = ref(false)
const tag = ref('')
const version = ref<number | null>(null)
const errorText = ref('')
let generation = 0

const data = computed(() => (props.card.data ?? {}) as WeatherCardData)
const compact = computed(() => props.card.size === 'small' || (props.card.w <= 1 && props.card.h <= 1))

const weatherConfig = computed<WeatherWidgetConfig>(() => ({
  city: data.value.city,
  cached: data.value.cached,
  compact: compact.value,
}))

const clockConfig = computed<ClockWidgetConfig>(() => ({
  compact: compact.value,
}))

/**
 * 动态加载 + 版本兜底。
 * 注意：绝不按云端 URL 远程加载脚本；只在本地注册表里选版本。
 */
async function reload(): Promise<void> {
  const current = ++generation
  ready.value = false
  errorText.value = ''
  tag.value = ''
  version.value = null

  const key = widgetKey.value
  if (!key) {
    context.value = null
    errorText.value = '该卡片不是 Lit 小组件'
    return
  }

  // widgetId 带卡片 id：同一页面两个天气卡片各自缓存定位/天气，互不覆盖
  context.value = createContext(`${key}:${props.card.id}`)

  const resolved = resolveWidget(key, props.card.widgetVersion)
  if (!resolved) {
    errorText.value = `组件版本 v${props.card.widgetVersion ?? '?'} 本地未安装`
    console.warn('[widget-registry] 无可用版本，已显示占位而不是白屏', {
      key,
      requested: props.card.widgetVersion,
    })
    return
  }

  tag.value = resolved.tag
  version.value = resolved.version
  if (resolved.degraded) {
    // 云端配置比本地新：降级到本地最高兼容版本，保证有内容
    console.warn('[widget-registry] 组件版本降级', {
      key,
      requested: resolved.requested,
      loaded: resolved.version,
    })
  }

  try {
    await resolved.load()
    if (current !== generation) return
    if (!customElements.get(resolved.tag)) throw new Error(`自定义元素 ${resolved.tag} 未注册`)
    ready.value = true
  } catch (error) {
    if (current !== generation) return
    errorText.value = error instanceof Error ? error.message : '组件加载失败'
    console.error('[widget-registry] 组件加载失败，已显示占位', error)
  }
}

onMounted(() => { void reload() })

// 卡片 id 变化（极少见）或云端把版本号改高时重新解析注册表
watch(
  [widgetKey, () => props.card.id, () => props.card.widgetVersion],
  () => { void reload() },
)

onBeforeUnmount(() => { generation += 1 })

/** Lit 组件通过 composed CustomEvent 回传最新数据；这里转成既有 Vue 事件。 */
function onWidgetUpdate(event: Event): void {
  const detail = (event as CustomEvent<WeatherWidgetUpdate>).detail
  if (!detail || detail.widget !== 'weather') return
  // 保留用户配置的 data.city，只更新缓存，避免把「深圳」改写成接口返回的「深圳市」
  emit('update-data', {
    ...data.value,
    cached: detail.data.cached,
  })
}
</script>

<template>
  <also-weather
    v-if="ready && widgetKey === 'weather'"
    :context.prop="context"
    :config.prop="weatherConfig"
    @widget-update="onWidgetUpdate"
  />
  <also-clock
    v-else-if="ready && widgetKey === 'clock'"
    :context.prop="context"
    :config.prop="clockConfig"
  />
  <div v-else class="widget-fallback">
    <template v-if="errorText">
      <div class="fallback-title">组件暂不可用</div>
      <div class="fallback-text">{{ errorText }}</div>
      <button class="fallback-retry" type="button" @click.stop="reload">重试</button>
    </template>
    <template v-else>
      <div class="fallback-title">正在加载小组件…</div>
      <div class="fallback-text">{{ widgetKey ?? 'unknown' }} v{{ version ?? '…' }}</div>
    </template>
  </div>
</template>

<style scoped>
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
