<script setup lang="ts">
/**
 * WeTab 骨架【区域4：底部居中悬浮药丸 Dock】——严格对齐 WeTab 截图：
 *  - 居中圆角药丸 + 毛玻璃，浮在壁纸上方（不是通栏条）；
 *  - 图标横排，常驻收藏；Dock 图标可拖拽（编辑态拖回画布新建卡片）；
 *  - 右端「分隔线 + 垃圾桶」：把 Dock 图标拖到垃圾桶即移除（右键不触发任何操作，防误删）；
 *  - 编辑模式下整栏高亮虚线，画布链接卡片直接拖入即可常驻（浏览态也接受）。
 */
import { ref } from 'vue'
import { DeleteIcon } from 'tdesign-icons-vue-next'
import { useFaviconFallback } from '../faviconRuntime.ts'
import { nameInitial } from '../iconText.ts'
import type { DockLink, NavSettings } from '../types.ts'

const props = defineProps<{
  settings: NavSettings
  editing: boolean
}>()

const emit = defineEmits<{
  (e: 'open', url: string): void
  (e: 'drop-card', id: string): void
  (e: 'remove-dock', url: string): void
  (e: 'remove-card', id: string): void
}>()

const dragOver = ref(false)
/** Dock 内部拖拽：记录被拖图标，松手到垃圾桶即移除。 */
const draggingUrl = ref<string | null>(null)
const trashHot = ref(false)

function onDrop(e: DragEvent): void {
  dragOver.value = false
  const id = e.dataTransfer?.getData('application/x-nav-card')
  if (id) emit('drop-card', id)
}

/** Dock 图标拖拽：编辑态携带完整链接数据可拖回画布；同时支持拖到垃圾桶移除。 */
function onDragStart(e: DragEvent, link: DockLink): void {
  draggingUrl.value = link.url
  e.dataTransfer?.setData('application/x-nav-dock', JSON.stringify(link))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove'
}

function onDragEnd(): void {
  draggingUrl.value = null
  trashHot.value = false
}

/** 拖到垃圾桶：Dock 图标移除常驻；画布卡片（application/x-nav-trash）删除整卡。
 * stop 防止冒泡到 Dock 根部 drop（避免误触发「常驻 Dock」链路）。 */
function onTrashDrop(e: DragEvent): void {
  const cardId = e.dataTransfer?.getData('application/x-nav-trash')
  if (cardId) emit('remove-card', cardId)
  else if (draggingUrl.value) emit('remove-dock', draggingUrl.value)
  draggingUrl.value = null
  trashHot.value = false
}

/** favicon 三态视图：loading 骨架 / ok 图片 / text 首字母，onerror + 看门狗超时切下一候选。 */
const favicon = useFaviconFallback()
function iconOf(link: DockLink): string {
  return favicon.view(link.url, link.favicon).src
}
function phaseOf(link: DockLink): 'loading' | 'ok' | 'text' {
  return favicon.view(link.url, link.favicon).phase
}
function onIconError(link: DockLink): void {
  favicon.onError(link.url)
}
function onIconLoad(link: DockLink, naturalWidth?: number): void {
  favicon.onLoad(link.url, naturalWidth)
}
</script>

<template>
  <nav
    v-if="settings.dockMode !== 'off' && settings.bottomDockEnabled && (editing || settings.dockLinks.length)"
    class="wt-dock"
    :class="{ 'wt-dock--drop': dragOver, 'wt-dock--editing': editing }"
    aria-label="常用应用 Dock"
    @dragover.prevent="dragOver = true"
    @dragleave.prevent="dragOver = false"
    @drop.prevent="onDrop"
  >
    <div class="wt-dock__inner">
      <button
        v-for="link in settings.dockLinks"
        :key="link.url"
        class="wt-dock__item"
        :class="{ 'wt-dock__item--dragging': draggingUrl === link.url }"
        :title="editing ? `${link.title}（拖回画布 / 拖到垃圾桶移除）` : link.title"
        :draggable="true"
        @click="!editing && emit('open', link.url)"
        @dragstart="onDragStart($event, link)"
        @dragend="onDragEnd"
        @contextmenu.prevent
      >
        <template v-if="link.url">
          <img
            v-if="phaseOf(link) !== 'text'"
            :src="iconOf(link)"
            :alt="link.title"
            loading="lazy"
            :class="{ 'wt-dock__img--hidden': phaseOf(link) === 'loading' }"
            @load="onIconLoad(link, ($event.target as HTMLImageElement | undefined)?.naturalWidth)"
            @error="onIconError(link)"
          />
          <span v-if="phaseOf(link) === 'loading'" class="wt-dock__skeleton" />
          <span v-if="phaseOf(link) === 'text'">{{ nameInitial(link.title) }}</span>
        </template>
        <span v-else>{{ nameInitial(link.title) }}</span>
      </button>

      <span v-if="!settings.dockLinks.length" class="wt-dock__empty">
        {{ editing ? '把网址卡片拖到这里常驻' : 'Dock 还是空的，拖入网址卡片或到设置里添加' }}
      </span>

      <!-- 分隔线 + 垃圾桶：Dock 图标或画布卡片拖上来即移除（stop 防冒泡触发 Dock 添加） -->
      <span class="wt-dock__divider" />
      <button
        class="wt-dock__trash"
        :class="{ 'wt-dock__trash--hot': trashHot }"
        title="把图标拖到这里移除"
        @dragover.stop.prevent="trashHot = true"
        @dragleave.stop.prevent="trashHot = false"
        @drop.stop.prevent="onTrashDrop($event)"
      >
        <DeleteIcon size="17px" />
      </button>
    </div>
  </nav>
</template>

<style scoped>
/* 居中悬浮药丸：圆角胶囊 + 毛玻璃，浮在壁纸上 */
.wt-dock {
  position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 38;
  max-width: min(86vw, 760px); height: 54px; box-sizing: border-box;
  padding: 0 10px; border-radius: 20px;
  background: rgba(17, 21, 28, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.3);
  display: flex; align-items: center;
  transition: box-shadow 0.2s ease, background 0.2s ease;
}
.wt-dock--editing { border: 1px dashed rgba(120, 190, 255, 0.65); }
.wt-dock--drop { background: rgba(2, 122, 255, 0.35); border-color: #5db1ff; }
.wt-dock__inner {
  display: flex; align-items: center; gap: 10px;
  overflow-x: auto; max-width: 100%; padding: 2px;
}
.wt-dock__item {
  width: 38px; height: 38px; flex: none; border: 0; border-radius: 11px; cursor: pointer;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
  background: rgba(255, 255, 255, 0.92); color: #027aff; font-weight: 700; font-size: 16px;
  box-shadow: 0 3px 8px rgba(15, 23, 42, 0.18);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.wt-dock__item:hover { transform: translateY(-4px) scale(1.08); box-shadow: 0 10px 18px rgba(15, 23, 42, 0.26); }
.wt-dock__item--dragging { opacity: 0.4; }
.wt-dock__item img { width: 100%; height: 100%; object-fit: cover; }
/* 加载中视觉隐藏图片，避免破图 X；骨架图呼吸微光 */
.wt-dock__img--hidden { opacity: 0; }
.wt-dock__skeleton {
  width: 100%; height: 100%;
  background: linear-gradient(100deg, rgba(148, 163, 184, 0.18) 30%, rgba(148, 163, 184, 0.38) 50%, rgba(148, 163, 184, 0.18) 70%);
  background-size: 200% 100%;
  animation: dock-shimmer 1.4s ease-in-out infinite;
}
@keyframes dock-shimmer {
  from { background-position: 180% 0; }
  to { background-position: -80% 0; }
}
.wt-dock__empty { font-size: 11px; color: rgba(255, 255, 255, 0.75); padding: 0 8px; white-space: nowrap; }
.wt-dock__divider { width: 1px; height: 26px; flex: none; background: rgba(255, 255, 255, 0.25); }
.wt-dock__trash {
  width: 38px; height: 38px; flex: none; border: 0; border-radius: 11px; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  background: transparent; color: rgba(255, 255, 255, 0.7);
  transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease;
}
.wt-dock__trash:hover { background: rgba(255, 255, 255, 0.14); color: #fff; }
.wt-dock__trash--hot { background: rgba(227, 77, 89, 0.85); color: #fff; transform: scale(1.1); }

:global(.nav-page--dark) .wt-dock { background: rgba(24, 29, 38, 0.66); }

/* 移动端：缩小尺寸并抬高，给左下角备案号让位；适配 iPhone 底部安全区 */
@media (max-width: 768px) {
  .wt-dock {
    height: 44px;
    bottom: calc(22px + env(safe-area-inset-bottom, 0px));
    max-width: min(94vw, 760px);
  }
  .wt-dock__item { width: 30px; height: 30px; border-radius: 9px; }
  .wt-dock__trash { width: 30px; height: 30px; border-radius: 9px; }
}
</style>
