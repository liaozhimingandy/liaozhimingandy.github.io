<script setup lang="ts">
/**
 * 卡片通用壳：浏览态可点击跳转 / 编辑态显示操作条、拖拽把手与缩放手柄。
 * 小组件内容由 widget 子组件渲染，卡片壳只负责交互与外观。
 */
import { computed, type Component } from 'vue'
import { EditIcon, DeleteIcon } from 'tdesign-icons-vue-next'
import LitWidgetCell from './LitWidgetCell.vue'
import { hostnameOf } from '../metadata.ts'
import { useFaviconFallback } from '../faviconRuntime.ts'
import { nameInitial } from '../iconText.ts'
import type { CardData, LinkCardData, NavCard as NavCardType, WidgetKind } from '../types.ts'

const props = defineProps<{
  card: NavCardType
  editing: boolean
  selected: boolean
  cardOpacity: number
  cardRadius: number
}>()

const emit = defineEmits<{
  (e: 'pointerdown-resize', event: PointerEvent): void
  (e: 'select'): void
  (e: 'edit'): void
  (e: 'remove'): void
  (e: 'open'): void
  (e: 'update-data', data: CardData): void
  (e: 'contextmenu', event: MouseEvent): void
}>()

/**
 * 所有小组件都走同一个 Lit 容器：容器按 kind 查本地注册表、动态加载 Web Component，
 * 并在版本缺失时降级/显示占位。视图层不再逐个 import 旧 Vue 组件。
 */
const widgetMap: Record<WidgetKind, Component> = {
  clock: LitWidgetCell,
  bigclock: LitWidgetCell,
  numcn: LitWidgetCell,
  weather: LitWidgetCell,
  hotsearch: LitWidgetCell,
  note: LitWidgetCell,
  anniversary: LitWidgetCell,
  folder: LitWidgetCell,
  todo: LitWidgetCell,
  ai: LitWidgetCell,
  quote: LitWidgetCell,
  offwork: LitWidgetCell,
}
const widgetComponent = computed(() => {
  if (props.card.community) return LitWidgetCell
  return props.card.widget ? widgetMap[props.card.widget] : null
})

const link = computed(() => (props.card.data ?? {}) as LinkCardData)
/**
 * favicon 三态视图（cccyun → 镜像 → 直连 → Google 顺序在 faviconChain 内）：
 * loading 骨架图 / ok 图片 / text 文字图标；onerror 与 4s 看门狗超时切下一候选，
 * 失败候选 24h 内不再尝试，全失败回退文字（textIcon 或首字母），任何阶段不出现破图 X。
 */
const favicon = useFaviconFallback()
function faviconView(): { src: string; phase: 'loading' | 'ok' | 'text' } {
  return favicon.view(link.value.url || '', link.value.favicon)
}
/** 图标找不到时的文字兜底：优先用户填的文字图标，否则用名称（中文前两字/英文首字母），不再出现占位图的 f。 */
const initial = computed(() => {
  const custom = (link.value.textIcon || '').trim()
  if (custom) return custom
  const name = (props.card.title || link.value.siteTitle || hostnameOf(link.value.url || '')).trim()
  return nameInitial(name)
})
/** 小尺寸链接卡片按 WeTab 风格渲染为桌面 App 图标格。 */
const appIcon = computed(() =>
  props.card.kind === 'link' && props.card.w <= 1 && props.card.h <= 1,
)

function open(): void {
  if (props.editing) return
  emit('open')
}
</script>

<template>
  <div
    class="nav-card"
    :class="{
      'nav-card--editing': editing,
      'nav-card--selected': selected && editing,
      'nav-card--link': card.kind === 'link',
      'nav-card--app': appIcon,
      'nav-card--widget': card.kind === 'widget',
    }"
    :style="{ '--card-opacity': cardOpacity, '--card-radius': `${cardRadius}px`, width: '100%', height: '100%' }"
    :role="!editing && card.kind === 'link' ? 'link' : undefined"
    :tabindex="!editing && card.kind === 'link' ? 0 : undefined"
    :aria-label="!editing && card.kind === 'link' ? (card.title || link.siteTitle || hostnameOf(link.url)) : undefined"
    @contextmenu.stop="emit('contextmenu', $event)"
    @click="open"
    @keydown.enter="open"
    @keydown.space.prevent="open"
    @dblclick.stop="editing && emit('edit')"
  >
    <!-- 网址链接卡片 -->
    <template v-if="card.kind === 'link'">
      <div class="link-inner" :class="{ 'link-inner--app': appIcon }">
        <div class="link-icon" :style="link.iconBg ? { background: link.iconBg } : undefined">
          <template v-if="link.url">
            <!-- 加载中：图片先行加载（视觉隐藏，避免破图 X），骨架图占位 -->
            <img
              v-if="faviconView().phase !== 'text'"
              :src="faviconView().src"
              :alt="card.title"
              loading="lazy"
              :class="{ 'link-icon__img--hidden': faviconView().phase === 'loading' }"
              @load="favicon.onLoad(link.url, ($event.target as HTMLImageElement | undefined)?.naturalWidth)"
              @error="favicon.onError(link.url)"
            />
            <span v-if="faviconView().phase === 'loading'" class="link-icon__skeleton" />
            <!-- 候选全部失败：文字图标 -->
            <span
              v-if="faviconView().phase === 'text'"
              class="link-icon__text"
              :title="card.title || link.siteTitle || hostnameOf(link.url)"
            >{{ link.textIcon || initial }}</span>
          </template>
          <!-- 手动添加的文字图标：无 url 时直接显示 -->
          <span v-else class="link-icon__text" :title="card.title || link.siteTitle">{{ link.textIcon || initial }}</span>
        </div>
        <div class="link-text">
          <div class="link-title">{{ card.title || link.siteTitle || hostnameOf(link.url) }}</div>
          <div v-if="!appIcon" class="link-url">{{ hostnameOf(link.url) }}</div>
        </div>
      </div>
    </template>

    <!-- 功能小组件卡片：卡片名称和网址图标一样悬浮在格子下方 -->
    <template v-else-if="widgetComponent">
      <component :is="widgetComponent" :card="card" :editing="editing" @update-data="emit('update-data', $event)" />
      <div class="widget-label">{{ card.title }}</div>
    </template>

    <!-- 编辑态：操作条 + 拖拽把手 + 缩放手柄 -->
    <template v-if="editing">
      <div class="card-tools" @pointerdown.stop @click.stop>
        <button class="card-tool" type="button" aria-label="编辑内容" title="编辑内容" @click="emit('edit')"><EditIcon size="14px" /></button>
        <button class="card-tool card-tool--danger" type="button" aria-label="删除卡片" title="删除卡片" @click="emit('remove')"><DeleteIcon size="14px" /></button>
      </div>
      <div class="card-resize-handle" title="拖动调整大小" @pointerdown.stop="emit('pointerdown-resize', $event)" />
    </template>
  </div>
</template>

<style scoped>
.nav-card {
  position: absolute;
  box-sizing: border-box;
  border-radius: var(--card-radius);
  padding: 14px;
  background: var(--nav-card-bg);
  /* 不给卡片描边：靠毛玻璃背景 + 投影区分层级（用户要求去掉格子外层线框） */
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  /* M3：层级优先靠 tonal surface，阴影只保留 elevation-1。 */
  box-shadow: var(--nav-elevation-1);
  color: var(--nav-text);
  opacity: var(--card-opacity);
  transition: box-shadow var(--md-sys-motion-standard), transform var(--md-sys-motion-standard),
    opacity var(--md-sys-motion-standard);
  overflow: hidden;
}
.nav-card--link { cursor: pointer; }
.nav-card--link:hover { transform: translateY(-2px); box-shadow: var(--nav-elevation-2); }
.nav-card--link:focus-visible {
  outline: 2px solid var(--nav-primary);
  outline-offset: 3px;
}
/* 组件卡片：外壳只负责格子定位，背景/阴影落在「组件实际占位」上；
   组件高度 = 所占行高 - 最后一行图标文字带，名称与最后一行图标名称同基线 */
.nav-card--widget {
  padding: 0;
  overflow: visible;
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow: none;
}
.nav-card--widget::before {
  content: '';
  position: absolute;
  inset: 0 0 var(--widget-label-band, 20px) 0;
  z-index: 0;
  border-radius: inherit;
  background: var(--nav-card-bg);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  box-shadow: var(--nav-elevation-1);
  transition: box-shadow var(--md-sys-motion-standard);
}
.nav-card--widget:hover { transform: translateY(-2px); }
.nav-card--widget:hover::before { box-shadow: var(--nav-elevation-2); }
.nav-card--widget .card-tools,
.nav-card--widget .card-resize-handle { z-index: 3; }
.widget-label {
  position: absolute;
  top: calc(100% - var(--nav-row-height, 80px) + var(--app-icon-size, 60px) + 2px);
  left: 50%; transform: translateX(-50%);
  width: calc(100% + var(--desk-gap, 30px)); padding-top: 0;
  text-align: center; pointer-events: none; z-index: 1;
  font-size: 12px; font-weight: 600; line-height: 1.25;
  color: #fff; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
/* 小尺寸网址卡片（1x1）：图标格透明无毛玻璃 —— 不给图标外圈加任何底色/模糊/投影，
   视觉上只剩图标本身（用户要求去掉图标旁边的毛玻璃效果）；密度优先，
   margin（格距）由 Gridstack 统一 6px，这里 padding 只给 4px，两者不同时放大 */
.nav-card--app {
  padding: 0;
  border-radius: 14px;
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow: none;
  /* 文字悬浮在格子外的格距里（对齐 itab .app-item-title top:100%），不能裁剪 */
  overflow: visible;
}
/* 编辑态给一层极淡的底，保证透明图标格在画布上仍可辨认边界 */
.nav-card--app.nav-card--editing { background: rgba(255, 255, 255, 0.07); }
.nav-card--app:hover { transform: translateY(-2px); }
.nav-card--app .card-tools { background: rgba(255, 255, 255, 0.9); }
.nav-card--editing { cursor: grab; }
.nav-card--selected { outline: 2px solid var(--nav-primary); outline-offset: 2px; }

.link-inner { display: flex; align-items: center; gap: 11px; height: 100%; }
/* 1x1 图标格（对齐 itab）：格子即图标 —— 图标填满整格（格子内间距 0），
   图标顶部对齐格子顶边（与同排小组件顶端齐平），文字绝对定位悬挂在格子底部
   之外的格距空间里并紧贴图标（padding-top 只留 2px），不占格子高度 */
.link-inner--app { flex-direction: column; justify-content: flex-start; gap: 0; position: relative; }
.link-icon {
  width: 42px; height: 42px; flex: none;
  /* 图标圆角/背景色/字体颜色可在设置里自定义（对齐 TabPlus「图标和字体」） */
  border-radius: var(--icon-radius, 12px);
  display: flex; align-items: center; justify-content: center;
  background: var(--icon-bg-color, var(--nav-icon-bg));
  color: var(--icon-font-color, var(--nav-primary));
  font-weight: 700; font-size: 18px; overflow: hidden;
}
/* 1x1 应用图标：填满格子（高 = 格高，宽 = 高的正方形），上限走设置变量（默认 80px = 格高即填满） */
.link-inner--app .link-icon {
  width: auto; height: min(100%, var(--app-icon-size, 60px));
  aspect-ratio: 1; max-width: 100%;
  border-radius: var(--icon-radius, calc(var(--app-icon-size, 60px) * 0.3));
  box-shadow: var(--nav-elevation-1);
}
.link-icon img { width: 100%; height: 100%; object-fit: contain; }
/* 加载中视觉隐藏图片（布局仍在，避免破图 X 出现） */
.link-icon__img--hidden { opacity: 0; }
/* 加载中骨架图：毛玻璃底上呼吸微光 */
.link-icon__skeleton {
  width: 100%; height: 100%;
  border-radius: inherit;
  background: linear-gradient(100deg, rgba(148, 163, 184, 0.18) 30%, rgba(148, 163, 184, 0.38) 50%, rgba(148, 163, 184, 0.18) 70%);
  background-size: 200% 100%;
  animation: icon-shimmer 1.4s ease-in-out infinite;
}
@keyframes icon-shimmer {
  from { background-position: 180% 0; }
  to { background-position: -80% 0; }
}
.link-inner--app .link-icon img { object-fit: cover; }
/* 文字图标（手动添加「文字图标」字段） */
.link-icon__text { font-size: 15px; font-weight: 700; color: inherit; line-height: 1; }
.link-text { min-width: 0; flex: 1; }
/* itab 同款文字悬浮：紧贴图标底边悬挂，不占格子高度、不响应指针事件 */
.link-inner--app .link-text {
  position: absolute; top: calc(var(--app-icon-size, 60px) + 2px); left: 50%; transform: translateX(-50%);
  width: calc(100% + var(--desk-gap, 30px)); padding-top: 0;
  flex: none; text-align: center; pointer-events: none; z-index: 1;
}
.link-title { font-size: 13.5px; font-weight: 600; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.link-inner--app .link-title {
  font-size: 12px; line-height: 1.25; color: #fff; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
}
.link-url { font-size: 10.5px; color: var(--nav-text-2); margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.card-tools { position: absolute; top: 5px; right: 5px; display: flex; gap: 2px; opacity: 0; transition: opacity var(--md-sys-motion-standard); }
.nav-card:hover .card-tools, .nav-card--selected .card-tools, .nav-card:focus-within .card-tools { opacity: 1; }
.card-tool {
  border: 1px solid var(--nav-outline); background: var(--nav-tool-bg); color: var(--nav-text);
  border-radius: var(--nav-shape-full); width: 28px; height: 28px;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer;
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.card-tool:hover { background: var(--nav-state-hover); }
.card-tool--danger:hover { background: var(--nav-error-container); color: var(--nav-on-error-container); }
.nav-card--editing .card-resize-handle {
  position: absolute; right: 0; bottom: 0; width: 16px; height: 16px; cursor: nwse-resize;
  background: linear-gradient(135deg, transparent 50%, var(--td-brand-color) 50%);
  border-bottom-right-radius: var(--card-radius); opacity: 0.75;
}
</style>
