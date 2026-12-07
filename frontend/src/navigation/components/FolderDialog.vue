<script setup lang="ts">
/**
 * iPhone 风格文件夹弹层：点击画布文件夹打开，集中展示收纳的图标。
 * 图标从弹层拖到弹层外的画布空白处 = 移出文件夹（复用 x-nav-folder-item 协议）。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { CloseIcon } from 'tdesign-icons-vue-next'
import { useFaviconFallback } from '../faviconRuntime.ts'
import { nameInitial } from '../iconText.ts'

interface FolderDialogLink {
  title: string
  url: string
  favicon?: string
}

const props = defineProps<{
  folderId: string
  title: string
  links: FolderDialogLink[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'open-link', url: string): void
}>()

const favicon = useFaviconFallback()
function iconOf(link: FolderDialogLink): string {
  return favicon.view(link.url, link.favicon).src
}
function phaseOf(link: FolderDialogLink): 'loading' | 'ok' | 'text' {
  return favicon.view(link.url, link.favicon).phase
}
function onIconLoad(link: FolderDialogLink, naturalWidth?: number): void {
  favicon.onLoad(link.url, naturalWidth)
}
function onIconError(link: FolderDialogLink): void {
  favicon.onError(link.url)
}

const countText = computed(() => `${props.links.length} 个图标`)
const panelEl = ref<HTMLElement | null>(null)

/** 非模态浮层：页面其余区域保持可操作；点面板外或按 Esc 关闭。 */
function onDocumentPointerDown(event: PointerEvent): void {
  const path = event.composedPath()
  if (path.includes(panelEl.value as EventTarget)) return
  // 文件夹卡片本身交给它自己的点击事件做开关，避免点一次关掉又立刻重开。
  if (path.some((node) => (node as Element | undefined)?.tagName === 'ALSO-FOLDER')) return
  emit('close')
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  window.removeEventListener('keydown', onKeydown)
})

function onDragStart(e: DragEvent, link: FolderDialogLink): void {
  e.dataTransfer?.setData('application/x-nav-folder-item', JSON.stringify({
    folderId: props.folderId,
    url: link.url,
    title: link.title,
    favicon: link.favicon,
  }))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove'
}
</script>

<template>
  <div
    class="folder-dialog"
    role="dialog"
    :aria-label="title"
  >
    <section ref="panelEl" class="folder-dialog__panel">
      <header class="folder-dialog__head">
        <div>
          <h2>{{ title }}</h2>
          <p>{{ countText }} · 拖到弹层外可移出文件夹</p>
        </div>
        <button type="button" class="folder-dialog__close" title="关闭文件夹" @click="emit('close')">
          <CloseIcon size="18px" />
        </button>
      </header>

      <div v-if="links.length" class="folder-dialog__grid">
        <button
          v-for="link in links"
          :key="link.url"
          type="button"
          class="folder-dialog__item"
          draggable="true"
          :title="`${link.title}（点击打开，拖到弹层外移出）`"
          @dragstart="onDragStart($event, link)"
          @click="emit('open-link', link.url)"
          @contextmenu.prevent
        >
          <span class="folder-dialog__icon">
            <img
              v-if="phaseOf(link) !== 'text'"
              :src="iconOf(link)"
              :alt="link.title"
              loading="lazy"
              :class="{ 'folder-dialog__img--hidden': phaseOf(link) === 'loading' }"
              @load="onIconLoad(link, ($event.target as HTMLImageElement | undefined)?.naturalWidth)"
              @error="onIconError(link)"
            />
            <span v-if="phaseOf(link) === 'loading'" class="folder-dialog__skeleton" />
            <span v-else-if="phaseOf(link) === 'text'" class="folder-dialog__letter">{{ nameInitial(link.title) }}</span>
          </span>
          <span class="folder-dialog__name">{{ link.title }}</span>
        </button>
      </div>
      <div v-else class="folder-dialog__empty">
        <span>空文件夹</span>
        <small>把画布上的图标拖到文件夹卡片上即可收纳</small>
      </div>
    </section>
  </div>
</template>

<style scoped>
.folder-dialog {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: center;
  /* 非模态：只有面板接收指针，页面其他区域仍可点击/拖动；点外部由文档监听关闭。 */
  pointer-events: none;
}
.folder-dialog__panel {
  position: relative;
  width: min(92vw, 460px);
  max-height: min(72vh, 560px);
  display: flex;
  flex-direction: column;
  padding: 16px;
  border-radius: 22px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(22, 27, 38, 0.9);
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(28px) saturate(160%);
  -webkit-backdrop-filter: blur(28px) saturate(160%);
  color: #f8fafc;
  pointer-events: auto;
  animation: folder-dialog-in 0.2s ease;
}
.folder-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.folder-dialog__head h2 {
  margin: 0;
  font-size: 18px;
  line-height: 1.3;
  font-weight: 700;
}
.folder-dialog__head p {
  margin: 4px 0 0;
  font-size: 11.5px;
  line-height: 1.4;
  color: rgba(248, 250, 252, 0.62);
}
.folder-dialog__close {
  width: 32px;
  height: 32px;
  flex: none;
  border: 0;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  cursor: pointer;
}
.folder-dialog__close:hover { background: rgba(255, 255, 255, 0.2); }
.folder-dialog__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(86px, 1fr));
  gap: 10px;
  overflow-y: auto;
  min-height: 0;
  padding: 2px;
}
.folder-dialog__item {
  min-width: 0;
  border: 0;
  border-radius: 14px;
  padding: 10px 6px 8px;
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  cursor: grab;
  transition: background 0.15s ease, transform 0.15s ease;
}
.folder-dialog__item:hover { background: rgba(255, 255, 255, 0.14); transform: translateY(-2px); }
.folder-dialog__item:active { cursor: grabbing; }
.folder-dialog__icon {
  position: relative;
  width: 46px;
  height: 46px;
  border-radius: 13px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.94);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.2);
}
.folder-dialog__icon img { width: 100%; height: 100%; object-fit: cover; }
.folder-dialog__img--hidden { opacity: 0; }
.folder-dialog__skeleton {
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, rgba(148, 163, 184, 0.2) 30%, rgba(148, 163, 184, 0.42) 50%, rgba(148, 163, 184, 0.2) 70%);
  background-size: 200% 100%;
  animation: folder-dialog-shimmer 1.4s ease-in-out infinite;
}
.folder-dialog__letter {
  font-size: 18px;
  font-weight: 700;
  color: #027aff;
}
.folder-dialog__name {
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  line-height: 1.3;
  color: rgba(248, 250, 252, 0.86);
}
.folder-dialog__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 34px 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.06);
  color: rgba(248, 250, 252, 0.72);
  font-size: 13px;
}
.folder-dialog__empty small { font-size: 11px; color: rgba(248, 250, 252, 0.5); }
@keyframes folder-dialog-in {
  from { opacity: 0; transform: scale(0.96) translateY(6px); }
  to { opacity: 1; transform: none; }
}
@keyframes folder-dialog-shimmer {
  from { background-position: 180% 0; }
  to { background-position: -80% 0; }
}
@media (max-width: 768px) {
  .folder-dialog__panel { width: min(94vw, 420px); padding: 14px; border-radius: 18px; }
  .folder-dialog__grid { grid-template-columns: repeat(auto-fill, minmax(74px, 1fr)); gap: 8px; }
  .folder-dialog__icon { width: 40px; height: 40px; }
}
</style>
