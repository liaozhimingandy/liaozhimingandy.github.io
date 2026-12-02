<script setup lang="ts">
/**
 * 文件夹卡片（iOS 风格，对齐用户截图）：毛玻璃圆角小格内用「迷你图标方阵」
 * 展示收纳的网址，下方居中显示文件夹名（如「在线网盘」）。
 *  - 1x1 小格：2 列 × 2 行（4 个）；h>=2 的竖卡：3 列 × 3 行（9 个）；
 *    横条卡（h=1）：按宽度排 2 行；超出容量用「+N」提示；
 *  - 迷你图标圆角白底、favicon 铺满；点击直接打开对应网址；
 *  - 编辑态把图标卡片拖到本卡片上即可收纳（NavCanvas move-into-folder）。
 */
import { computed, ref } from 'vue'
import { useFaviconFallback } from '../../faviconRuntime.ts'
import { withUtmSource } from '../../metadata.ts'
import { nameInitial } from '../../iconText.ts'
import type { FolderCardData, NavCard } from '../../types.ts'

const props = defineProps<{ card: NavCard; editing?: boolean }>()
const data = computed(() => (props.card.data ?? {}) as FolderCardData)
const links = computed(() => data.value.links ?? [])

/** 迷你图标三态视图：loading 骨架 / ok 图片 / text 首字母（自定义图标是候选链首，同样走回退）。 */
const favicon = useFaviconFallback()
function iconOf(url: string, custom?: string): string {
  return favicon.view(url, custom).src
}
function phaseOf(url: string, custom?: string): 'loading' | 'ok' | 'text' {
  return favicon.view(url, custom).phase
}
function letterOf(link: { title: string; url: string }): string {
  return nameInitial(link.title || link.url)
}

const compact = computed(() => props.card.w <= 1 && props.card.h <= 1)
const tall = computed(() => props.card.h >= 2)

/** 迷你图标边长 px：小格更小、竖卡更大、横条卡居中。 */
const cellSize = computed(() => (compact.value ? 17 : tall.value ? 34 : 21))
const cols = computed(() => {
  if (compact.value) return 2
  if (tall.value) return 3
  return Math.max(2, Math.min(4, props.card.w * 2))
})
const rows = computed(() => (compact.value ? 2 : tall.value ? 3 : 2))
const capacity = computed(() => cols.value * rows.value)
const shown = computed(() => links.value.slice(0, capacity.value))
const overflow = computed(() => Math.max(0, links.value.length - capacity.value))

/** 拖出：迷你图标任意模式可拖回画布（数据由 NavCanvas onCanvasDrop 读取）。 */
const dragOutIndex = ref<number | null>(null)

function onCellDragStart(e: DragEvent, index: number): void {
  const link = shown.value[index]
  if (!link) return
  // 阻止冒泡：避免外层 desk-item 把这次拖拽当作「整卡拖拽换位」
  e.stopPropagation()
  e.dataTransfer?.setData('application/x-nav-folder-item', JSON.stringify({
    folderId: props.card.id,
    url: link.url,
    title: link.title,
    favicon: link.favicon,
  }))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
  dragOutIndex.value = index
}

function onCellDragEnd(): void { dragOutIndex.value = null }

function open(url: string): void {
  window.open(withUtmSource(url), '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="w-folder">
    <div
      class="folder-grid"
      :style="{
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        '--folder-cell': `${cellSize}px`,
      }"
    >
      <button
        v-for="(link, i) in shown"
        :key="`${link.url}-${i}`"
        class="folder-cell"
        :class="{ 'folder-cell--dragging': dragOutIndex === i }"
        type="button"
        :title="editing ? '拖拽可放回画布；点击打开' : `${link.title}（拖拽可放回画布）`"
        :draggable="true"
        @dragstart="onCellDragStart($event, i)"
        @dragend="onCellDragEnd"
        @click.stop="open(link.url)"
      >
        <img
          v-if="phaseOf(link.url, link.favicon) !== 'text'"
          :src="iconOf(link.url, link.favicon)"
          alt=""
          class="folder-icon"
          loading="lazy"
          :class="{ 'folder-icon--hidden': phaseOf(link.url, link.favicon) === 'loading' }"
          @load="favicon.onLoad(link.url, ($event.target as HTMLImageElement | undefined)?.naturalWidth)"
          @error="favicon.onError(link.url)"
        />
        <span
          v-if="phaseOf(link.url, link.favicon) === 'loading'"
          class="folder-icon folder-icon--skeleton"
        />
        <span v-if="phaseOf(link.url, link.favicon) === 'text'" class="folder-letter">{{ letterOf(link) }}</span>
      </button>
      <span v-if="overflow" class="folder-cell folder-cell--more">+{{ overflow }}</span>
      <span v-if="!links.length" class="folder-empty">空文件夹<br />拖图标进来</span>
    </div>
    <div class="folder-name">{{ card.title || '文件夹' }}</div>
  </div>
</template>

<style scoped>
.w-folder {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 12px 10px 8px;
  overflow: hidden;
}
/* 迷你图标方阵：居中、不撑破格子 */
.folder-grid {
  flex: 1;
  min-height: 0;
  width: 100%;
  display: grid;
  gap: 4px;
  place-items: center;
  align-content: center;
}
.folder-cell {
  width: var(--folder-cell, 21px);
  height: var(--folder-cell, 21px);
  padding: 0;
  border: 0;
  border-radius: 26%;
  background: rgba(255, 255, 255, 0.85);
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.15s ease;
}
.folder-cell:hover { transform: scale(1.08); }
.folder-cell--dragging { opacity: 0.35; }
.folder-icon { width: 100%; height: 100%; object-fit: cover; }
/* 加载中视觉隐藏图片，避免破图 X；骨架图呼吸微光 */
.folder-icon--hidden { opacity: 0; }
.folder-icon--skeleton {
  display: block;
  background: linear-gradient(100deg, rgba(148, 163, 184, 0.2) 30%, rgba(148, 163, 184, 0.4) 50%, rgba(148, 163, 184, 0.2) 70%);
  background-size: 200% 100%;
  animation: folder-shimmer 1.4s ease-in-out infinite;
}
@keyframes folder-shimmer {
  from { background-position: 180% 0; }
  to { background-position: -80% 0; }
}
/* 候选全部失败回退首字母（居中，占满白底圆角格） */
.folder-letter {
  font-size: calc(var(--folder-cell, 21px) * 0.5);
  font-weight: 700;
  color: #027aff;
  line-height: 1;
}
.folder-cell--more {
  background: rgba(255, 255, 255, 0.32);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
}
.folder-empty {
  grid-column: 1 / -1;
  font-size: 10.5px;
  line-height: 1.5;
  text-align: center;
  color: var(--nav-text-3, rgba(255, 255, 255, 0.72));
}
/* 底部文件夹名：对齐截图「在线网盘」 */
.folder-name {
  flex: none;
  max-width: 100%;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--nav-text, #fff);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
}
</style>
