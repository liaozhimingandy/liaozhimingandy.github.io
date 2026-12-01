<script setup lang="ts">
/**
 * 网格画布：WeTab 同款「CSS Grid 密集自动流」实现（逆向 wetab.link 得出的架构）。
 *
 * 核心机制（纯 CSS Grid 方案：无布局引擎、无绝对定位、无坐标）：
 *  - 画布容器 = display:grid + grid-auto-flow:row dense + 固定行高 + 响应式列数；
 *    浏览器负责密集装箱：任何空隙都会被后续卡片自动填补，永远整齐无需手动收纳；
 *  - 卡片按 cards 数组顺序渲染，w/h 是 col/row span 档位（小=1x1、横条=2x1、大卡=2x2）；
 *  - 拖拽 = HTML5 drag + 数组重排 + Vue TransitionGroup FLIP（.desk-move 平滑动画）；
 *  - resize = 拖拽右下手柄按格子步进调整 span；
 *  - 按住 Alt 拖拽图标卡片 = 加入底部 Dock。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { AddIcon } from 'tdesign-icons-vue-next'
import NavCard from './NavCard.vue'
import {
  DESK_CELL_MAX, DESK_GAP_MIN, DESK_MAX_COLS, DESK_ROW_HEIGHT,
  DESK_GAP_MOBILE, DESK_ROW_HEIGHT_MOBILE,
  clampSpan, colsForWidth, colsForWidthMobile,
} from '../layout.ts'
import { useViewport } from '../useViewport.ts'
import { createLongPress } from '../useLongPress.ts'
import type { CardData, LinkCardData, NavCard as NavCardType } from '../types.ts'

const props = defineProps<{
  cards: NavCardType[]
  editing: boolean
  selectedId: string | null
  cardOpacity: number
  cardRadius: number
  /** 桌面列数：0 = 自动按窗口宽度分档，4~14 = 固定列数（设置弹窗可调） */
  columns: number
  /** 格子间距 px（设置弹窗可调，6~24） */
  gap: number
  /** 标签 Tooltip 文字提示（悬停图标显示名称，设置弹窗可关） */
  showTooltip?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'edit', id: string): void
  (e: 'remove', id: string): void
  (e: 'open', card: NavCardType): void
  (e: 'update-data', id: string, data: CardData): void
  (e: 'contextmenu', event: MouseEvent, card: NavCardType | null): void
  (e: 'drag-to-dock', id: string): void
  (e: 'dock-drop', link: { url: string; title?: string; favicon?: string }): void
  (e: 'reorder', list: NavCardType[]): void
  (e: 'resize', id: string, w: number, h: number): void
  (e: 'move-into-folder', sourceId: string, folderId: string): void
  (e: 'folder-item-out', payload: { folderId: string; url: string; title?: string; favicon?: string }): void
  (e: 'open-market'): void
}>()

const containerRef = ref<HTMLElement | null>(null)
/** 移动端检测：≤768px 走移动栅格模式（少列数/小行高/不锁宽，见 layout.ts 移动常量）。 */
const { isMobile, isTouch } = useViewport()
/** 自动模式下的响应式列数：按容器宽度分档（WeTab grid-cols-t4~t16 思路）。 */
const autoCols = ref(
  typeof window === 'undefined'
    ? 10
    : window.matchMedia('(max-width: 768px)').matches
      ? colsForWidthMobile(window.innerWidth)
      : colsForWidth(window.innerWidth),
)
let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  if (!containerRef.value || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width
    if (width) autoCols.value = isMobile.value ? colsForWidthMobile(width) : colsForWidth(width)
  })
  resizeObserver.observe(containerRef.value)
})
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
})

/** 实际列数：设置里固定了列数（columns > 0）就用固定值，否则跟随窗口自动分档；
 * 移动端始终按屏宽自动分档（用户桌面固定列数在手机上没有意义）。 */
const cols = computed(() => {
  if (isMobile.value) return autoCols.value
  return props.columns > 0 ? Math.min(DESK_MAX_COLS, props.columns) : autoCols.value
})

/**
 * 容器网格样式：密集自动流 + 固定行高 + 列数/间距（列数与间距均可在设置里调节）。
 * 对齐 TabPlus 固定列宽思路：内容总宽锁定为「列数 × 单列上限」，宽屏时左右自然留白，
 * 格子不再拉伸铺满整屏（避免拥挤），网格整体水平居中。
 * 移动端栅格模式：行高/间距用移动常量，内容铺满屏宽（不锁 maxWidth）。
 */
const gridStyle = computed(() => {
  const gap = isMobile.value ? DESK_GAP_MOBILE : Math.max(DESK_GAP_MIN, props.gap)
  const rowHeight = isMobile.value ? DESK_ROW_HEIGHT_MOBILE : DESK_ROW_HEIGHT
  const style: Record<string, string> = {
    display: 'grid',
    gridTemplateColumns: `repeat(${cols.value}, minmax(0, 1fr))`,
    gridAutoRows: `${rowHeight}px`,
    gap: `${gap}px`,
    gridAutoFlow: 'row dense',
  }
  if (!isMobile.value) {
    style.maxWidth = `calc(${cols.value} * ${DESK_CELL_MAX}px + ${(cols.value - 1) * gap}px)`
  }
  return style
})

/** 卡片 span：col 跨 w 格、row 跨 h 格。移动端行高压缩后，高跨距同步压缩（最多 3 行）。 */
function spanStyle(card: NavCardType): Record<string, string> {
  const { w, h } = clampSpan(card.w, card.h, cols.value)
  const rows = isMobile.value ? Math.min(h, 3) : h
  return { gridColumn: `span ${w}`, gridRow: `span ${rows}` }
}

// ---- HTML5 拖拽重排（WeTab 同款：拖到哪数组就重排到哪，FLIP 平滑跟随） ----
const dragId = ref<string | null>(null)
const dragIndex = ref<number | null>(null)
/** 被拖拽的源卡片（判定能否收入文件夹：仅链接卡片可收纳） */
const dragSource = ref<NavCardType | null>(null)
/** 悬停中的文件夹卡片 id：高亮提示「松手收入文件夹」 */
const folderTarget = ref<string | null>(null)

function onItemDragStart(e: DragEvent, card: NavCardType, index: number): void {
  // 全部卡片（链接/文件夹/小组件）浏览态与编辑态都可拖拽换位（TabPlus 同款桌面拖拽排序）
  // Alt + 拖拽 = 把链接图标加入底部 Dock（沿用原有交互）
  if (e.altKey && card.kind === 'link') {
    const link = (card.data ?? {}) as LinkCardData
    e.dataTransfer?.setData('application/x-nav-dock', JSON.stringify({
      url: link.url,
      title: card.title || link.siteTitle,
      favicon: link.favicon,
    }))
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
    emit('drag-to-dock', card.id)
    return
  }
  dragId.value = card.id
  dragIndex.value = index
  dragSource.value = card
  e.dataTransfer?.setData('text/plain', card.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}

function onItemDragOver(e: DragEvent, index: number): void {
  const target = props.cards[index]
  // 拖拽链接图标悬停在文件夹卡片上 = 收纳提示（优先于换位重排）
  if (dragSource.value && target && target.widget === 'folder' && dragSource.value.kind === 'link') {
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
    folderTarget.value = target.id
    return
  }
  folderTarget.value = null
  if (dragId.value === null || dragIndex.value === null) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  if (index === dragIndex.value) return
  const list = [...props.cards]
  const moved = list.splice(dragIndex.value, 1)[0]
  if (!moved) return
  list.splice(index, 0, moved)
  dragIndex.value = index
  emit('reorder', list)
}

function onItemDragLeave(folderId: string): void {
  if (folderTarget.value === folderId) folderTarget.value = null
}

/** 松手：落在文件夹上 = 收纳；否则结束本次拖拽。 */
function onItemDrop(_e: DragEvent, card: NavCardType): void {
  if (dragId.value && folderTarget.value === card.id) {
    emit('move-into-folder', dragId.value, card.id)
  }
  folderTarget.value = null
  endDrag()
}

function endDrag(): void {
  dragId.value = null
  dragIndex.value = null
  dragSource.value = null
  folderTarget.value = null
}

/** Dock 图标拖回画布（仅编辑态）：drop 后新建对应链接卡片；文件夹拖出任意模式放行。 */
function onCanvasDrop(e: DragEvent): void {
  endDrag()
  // 文件夹里的图标拖出 = 放回画布（新建链接卡片并从文件夹移除）；浏览态也支持
  const folderItem = readFolderItem(e)
  if (folderItem) {
    emit('folder-item-out', folderItem)
    return
  }
  if (!props.editing) return
  const raw = e.dataTransfer?.getData('application/x-nav-dock')
  if (!raw) return
  try {
    const link = JSON.parse(raw) as { url?: unknown; title?: unknown; favicon?: unknown }
    if (typeof link.url === 'string' && /^https?:\/\//i.test(link.url)) {
      emit('dock-drop', {
        url: link.url,
        title: typeof link.title === 'string' ? link.title : undefined,
        favicon: typeof link.favicon === 'string' ? link.favicon : undefined,
      })
    }
  } catch { /* 非 Dock 拖拽数据，忽略 */ }
}

/** 读取「文件夹拖出」负载（FolderWidget 的迷你图标 dragstart 写入）。 */
function readFolderItem(e: DragEvent): { folderId: string; url: string; title?: string; favicon?: string } | null {
  const raw = e.dataTransfer?.getData('application/x-nav-folder-item')
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as { folderId?: unknown; url?: unknown; title?: unknown; favicon?: unknown }
    if (typeof p.folderId === 'string' && typeof p.url === 'string' && /^https?:\/\//i.test(p.url)) {
      return {
        folderId: p.folderId,
        url: p.url,
        title: typeof p.title === 'string' ? p.title : undefined,
        favicon: typeof p.favicon === 'string' ? p.favicon : undefined,
      }
    }
  } catch { /* 非 folder-item 数据，忽略 */ }
  return null
}

function onCanvasContext(e: MouseEvent): void {
  emit('contextmenu', e, null)
}

// ---- 长按弹菜单（桌面右键 + 触屏/桌面长按双通道，事件最终走同一个 context 通道） ----
function emitContext(x: number, y: number, card: NavCardType | null): void {
  emit('contextmenu', new MouseEvent('contextmenu', { clientX: x, clientY: y }), card)
}
/** 卡片长按：弹出该卡片的操作菜单（编辑/复制/加入 Dock/删除）。 */
const cardLongPress = createLongPress((x, y, card: NavCardType) => {
  emitContext(x, y, card)
})
/** 空白画布长按：弹出新建/壁纸等全局菜单。按下点落在卡片内时交给卡片自己的长按。 */
const blankLongPress = createLongPress((x, y) => {
  emitContext(x, y, null)
})
function onCanvasPressStart(e: PointerEvent): void {
  if ((e.target as HTMLElement).closest('.desk-item')) return
  blankLongPress.start(e)
}

// ---- span 缩放：右下手柄按格子步进调整 w/h ----
function startSpanResize(e: PointerEvent, card: NavCardType): void {
  if (!props.editing || !containerRef.value) return
  e.preventDefault()
  const width = containerRef.value.clientWidth
  const gap = Math.max(DESK_GAP_MIN, props.gap)
  const cellW = (width - gap * (cols.value - 1)) / cols.value + gap
  const cellH = DESK_ROW_HEIGHT + Math.max(DESK_GAP_MIN, props.gap)
  const startX = e.clientX
  const startY = e.clientY
  const startW = card.w
  const startH = card.h
  const onMove = (ev: PointerEvent): void => {
    const w = clampSpan(startW + Math.round((ev.clientX - startX) / cellW), startH + Math.round((ev.clientY - startY) / cellH), cols.value)
    if (w.w !== card.w || w.h !== card.h) emit('resize', card.id, w.w, w.h)
  }
  const onUp = (): void => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
}
</script>

<template>
  <div
    ref="containerRef"
    class="nav-canvas"
    :class="{ 'nav-canvas--editing': editing }"
    @contextmenu="onCanvasContext"
    @dragover.prevent
    @drop.prevent="onCanvasDrop"
    @pointerdown="onCanvasPressStart"
    @pointermove="blankLongPress.move"
    @pointerup="blankLongPress.cancel"
    @pointerleave="blankLongPress.cancel"
    @pointercancel="blankLongPress.cancel"
  >
    <!-- 密集自动流网格：数组顺序即展示顺序，TransitionGroup 提供 FLIP 平滑动画 -->
    <TransitionGroup tag="div" name="desk" class="desk-grid" :style="gridStyle">
      <div
        v-for="(card, index) in cards"
        :key="card.id"
        class="desk-item"
        :class="{
          'desk-item--dragging': dragId === card.id,
          'desk-item--editing': editing,
          'desk-item--selected': editing && selectedId === card.id,
          'desk-item--folder-target': folderTarget === card.id,
        }"
        :style="spanStyle(card)"
        :draggable="true"
        :title="editing && isTouch
          ? '长按图标弹出菜单（编辑/删除/加入 Dock）'
          : editing && card.kind === 'link'
            ? '拖拽换位；拖到文件夹卡片上可收纳；按住 Alt 拖拽可加入底部 Dock'
            : editing && card.widget === 'folder' ? '文件夹：把图标卡片拖到这张卡上即可收纳'
            : showTooltip && card.kind === 'link' ? card.title : undefined"
        @dragstart="onItemDragStart($event, card, index)"
        @dragover="onItemDragOver($event, index)"
        @dragleave="onItemDragLeave(card.id)"
        @drop.prevent="onItemDrop($event, card)"
        @dragend="endDrag"
        @pointerdown="cardLongPress.start($event, card)"
        @pointermove="cardLongPress.move"
        @pointerup="cardLongPress.cancel"
        @pointerleave="cardLongPress.cancel"
        @pointercancel="cardLongPress.cancel"
        @click.capture="cardLongPress.suppressClick($event)"
      >
        <NavCard
          :card="card"
          :editing="editing"
          :selected="selectedId === card.id"
          :card-opacity="cardOpacity"
          :card-radius="cardRadius"
          @select="emit('select', card.id)"
          @edit="emit('edit', card.id)"
          @remove="emit('remove', card.id)"
          @open="emit('open', card)"
          @update-data="(data: CardData) => emit('update-data', card.id, data)"
          @contextmenu="(e: MouseEvent) => emit('contextmenu', e, card)"
          @pointerdown-resize="(ev: PointerEvent) => startSpanResize(ev, card)"
        />
      </div>

      <!-- 「添加标签」加号格子（对齐 WeTab：常驻画布末尾，点击打开组件市场） -->
      <div
        key="__desk-add__"
        class="desk-item desk-add"
        title="打开组件市场，添加网址标签或小组件"
        @click="emit('open-market')"
      >
        <div class="desk-add__icon"><AddIcon size="22px" /></div>
        <div class="desk-add__text">添加标签</div>
      </div>
    </TransitionGroup>

    <div v-if="!cards.length" class="nav-empty" @click="emit('open-market')">
      <div class="nav-empty__icon">＋</div>
      <div class="nav-empty__title">这块画布还是空的</div>
      <div class="nav-empty__hint">打开组件市场，添加网址卡片或小组件</div>
      <button class="nav-empty__cta" type="button">打开组件市场</button>
    </div>
  </div>
</template>

<style scoped>
.nav-canvas {
  position: relative;
  width: 100%;
}

/* 密集流网格容器：样式由 :style 注入（列数/行高/间距），这里只管定位上下文；
   maxWidth 由 :style 按列数锁定内容总宽，margin auto 让宽屏左右自然留白 */
.desk-grid {
  position: relative;
  min-height: 220px;
  width: 100%;
  margin: 0 auto;
}
.desk-item {
  position: relative;
  min-width: 0;
  min-height: 0;
  border-radius: 14px;
}
.desk-item--editing { cursor: grab; }
.desk-item--editing:active { cursor: grabbing; }
/* 触摸设备编辑态：禁用浏览器手势默认行为，保证长按菜单/缩放手柄可用 */
@media (pointer: coarse) {
  .desk-item--editing { touch-action: manipulation; }
  .desk-item--editing :deep(.nav-card) { touch-action: manipulation; }
}
.desk-item--dragging { opacity: 0.35; }
.desk-item--selected { outline: 2px solid var(--td-brand-color); outline-offset: 2px; }
/* 拖拽图标悬停文件夹：高亮提示「松手收纳」 */
.desk-item--folder-target { outline: 2px dashed var(--td-brand-color); outline-offset: 2px; }
.desk-item--folder-target :deep(.nav-card) { transform: scale(1.04); }

/* TransitionGroup FLIP：重排时平滑移动（对齐 WeTab list-move .3s） */
.desk-move { transition: transform 0.3s ease; }
.desk-enter-active { transition: all 0.25s ease; }
.desk-leave-active { display: none; }

/* 引擎缺位的辅助：卡片填满格子 */
.desk-item > :deep(.nav-card) { width: 100%; height: 100%; }

/* 「添加标签」格子：对齐 WeTab 白底蓝 ⊕ 图标格 + 下方文字，常驻画布末尾 */
.desk-add {
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  user-select: none;
}
.desk-add__icon {
  width: var(--app-icon-size, 48px);
  height: var(--app-icon-size, 48px);
  border-radius: calc(var(--app-icon-size, 48px) * 0.27);
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 4px 10px rgba(15, 23, 42, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #027aff;
  transition: transform 0.15s ease;
}
.desk-add:hover .desk-add__icon { transform: scale(1.06); }
.desk-add__text {
  font-size: 11px;
  line-height: 1.25;
  color: #fff;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
}

.nav-empty {
  position: absolute;
  inset: 24px 0 auto 0;
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px dashed rgba(255, 255, 255, 0.45);
  border-radius: 18px;
  color: rgba(255, 255, 255, 0.9);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  pointer-events: auto;
}
.nav-empty__icon { font-size: 34px; opacity: 0.85; }
.nav-empty__title { font-size: 15px; font-weight: 600; }
.nav-empty__hint { font-size: 12px; opacity: 0.8; }
.nav-empty__cta {
  margin-top: 8px; border: 0; border-radius: 999px; cursor: pointer;
  padding: 7px 16px; font-size: 12.5px; font-weight: 600;
  background: #027aff; color: #fff; box-shadow: 0 6px 16px rgba(2, 122, 255, 0.3);
}
</style>
