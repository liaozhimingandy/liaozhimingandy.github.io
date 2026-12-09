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
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { AddIcon } from 'tdesign-icons-vue-next'
import NavCard from './NavCard.vue'
import {
  DESK_CELL_MAX, DESK_GAP_MIN, DESK_DOCK_RESERVE, DESK_MAX_COLS, DESK_ROW_HEIGHT,
  DESK_GAP_MOBILE, DESK_ROW_HEIGHT_MOBILE,
  clampSpan, colsForWidth, colsForWidthMobile, packGridPages,
} from '../layout.ts'
import { useViewport } from '../useViewport.ts'
import { createLongPress } from '../useLongPress.ts'
import type { CardData, NavCard as NavCardType } from '../types.ts'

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
  /** 当前分类 id：切换分类时画布回到第 1 页 */
  boardId: string
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'edit', id: string): void
  (e: 'remove', id: string): void
  (e: 'open', card: NavCardType): void
  (e: 'update-data', id: string, data: CardData): void
  (e: 'contextmenu', event: MouseEvent, card: NavCardType | null): void
  (e: 'dock-drop', link: { url: string; title?: string; favicon?: string }): void
  (e: 'reorder', list: NavCardType[]): void
  (e: 'resize', id: string, w: number, h: number): void
  (e: 'move-into-folder', sourceId: string, folderId: string): void
  (e: 'folder-item-out', payload: { folderId: string; url: string; title?: string; favicon?: string }): void
  (e: 'open-market'): void
  /** 滚轮已在本分类边界页仍朝同方向滚动（+1 = 下一分类方向 / -1 = 上一分类方向） */
  (e: 'page-overflow', dir: 1 | -1): void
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
    measureAvailRows()
  })
  resizeObserver.observe(containerRef.value)
  // 时钟/搜索栏等兄弟节点增减会移动画布顶部 → 重新测量可用行数
  siblingObserver = new MutationObserver(() => measureAvailRows())
  if (containerRef.value.parentElement) {
    siblingObserver.observe(containerRef.value.parentElement, { childList: true })
  }
  window.addEventListener('resize', measureAvailRows)
  // 拖拽跨页：window 级 dragover 读光标位置（画布外区域也要能感知，如搜索栏/底部预留带）
  window.addEventListener('dragover', onWindowDragOver)
  measureAvailRows()
})
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  siblingObserver?.disconnect()
  siblingObserver = null
  window.removeEventListener('resize', measureAvailRows)
  window.removeEventListener('dragover', onWindowDragOver)
  clearDragEdge()
})

// ---- 桌面分页：图标多时按可视高度自动装箱翻页，不再溢出画布被 Dock 遮挡 ----
/** Dock 预留高度常量在 layout.ts（DESK_DOCK_RESERVE），可用行数 = 画布顶到底部预留之间的行数。 */
const availRows = ref(8)
/**
 * 实际列数：设置里固定了列数（columns > 0）就用固定值，否则跟随窗口自动分档；
 * 移动端始终按屏宽自动分档（用户桌面固定列数在手机上没有意义）。
 * 注意：必须声明在 packing 之前 —— watch(pageCount) 会在 setup 期立即求值，
 * 链路为 pageCount → packing → cols，cols 若在后面才声明会触发 TDZ
 * （"Cannot access 'cols' before initialization"）。
 */
const cols = computed(() => {
  if (isMobile.value) return autoCols.value
  return props.columns > 0 ? Math.min(DESK_MAX_COLS, props.columns) : autoCols.value
})
let siblingObserver: MutationObserver | null = null
function measureAvailRows(): void {
  const el = containerRef.value
  if (!el || isMobile.value) return
  const rect = el.getBoundingClientRect()
  const gap = Math.max(DESK_GAP_MIN, props.gap)
  const rowGap = Math.max(DESK_GAP_MIN, gap - 12)
  const avail = window.innerHeight - rect.top - DESK_DOCK_RESERVE
  availRows.value = Math.max(3, Math.floor((avail + rowGap) / (DESK_ROW_HEIGHT + rowGap)))
}

/**
 * 分页装箱：桌面端把当前画布全部卡片按 row-dense 顺序装箱到 availRows 行的页里
 * （「添加标签」不参与装箱，渲染时逐页动态找位，保证每一页都有 + 入口）；
 * 移动端返回 null（走纵向滚动）。
 */
const packing = computed(() => {
  if (isMobile.value) return null
  return packGridPages(
    props.cards.map((c) => {
      const { w, h } = clampSpan(c.w, c.h, cols.value)
      return { id: c.id, w, h }
    }),
    cols.value,
    availRows.value,
  )
})
const pageCount = computed(() => packing.value?.pageCount ?? 1)
const page = ref(0)
watch(pageCount, (n) => {
  if (page.value > n - 1) page.value = n - 1
})
/** 当前页号（钳制在合法范围）。 */
const activePage = computed(() => Math.min(page.value, pageCount.value - 1))
// 切换分类：画布回到第 1 页（页号属于分类内部状态，不跨分类延续）
watch(() => props.boardId, () => { page.value = 0 })
function goPage(i: number): void {
  page.value = Math.min(pageCount.value - 1, Math.max(0, i))
}
/** 「添加标签」格子：**每一页**都提供入口 —— 优先放在当前页最后一个已占格之后
 * （行优先，视觉上紧跟末尾卡片）；页尾被占满则退回页内第一个空格；
 * 整页完全无空格才隐藏（此时仍可从侧栏/市场添加）。移动端走自动流直接显示。 */
function deskCellStyle(i: number): Record<string, string> {
  const col = i % cols.value
  const row = Math.floor(i / cols.value)
  return { gridColumn: `${col + 1} / span 1`, gridRow: `${row + 1} / span 1` }
}
const addStyle = computed<Record<string, string>>((): Record<string, string> => {
  const p = packing.value
  if (!p) return {}
  const C = cols.value
  const R = availRows.value
  const occ = new Set<number>()
  let last = -1
  for (const pl of p.placements.values()) {
    if (pl.page !== activePage.value) continue
    for (let y = pl.row; y < pl.row + pl.h; y++) {
      for (let x = pl.col; x < pl.col + pl.w; x++) {
        occ.add(y * C + x)
        last = Math.max(last, y * C + x)
      }
    }
  }
  const afterLast = last + 1
  if (last >= 0 && afterLast < C * R && !occ.has(afterLast)) return deskCellStyle(afterLast)
  for (let i = 0; i < C * R; i++) {
    if (!occ.has(i)) return deskCellStyle(i)
  }
  return { display: 'none' }
})
/** 卡片定位样式：桌面分页 = 显式格位；不在当前页的卡片整体隐藏
 * （画布高度恒等于 availRows 行，总高不会超过 Dock 上缘）；
 * 移动端（packing 为 null）= span 自动流 + 纵向滚动。 */
function itemStyle(card: NavCardType): Record<string, string> {
  const p = packing.value
  if (p) {
    const pl = p.placements.get(card.id)
    if (!pl || pl.page !== activePage.value) return { display: 'none' }
    return { gridColumn: `${pl.col + 1} / span ${pl.w}`, gridRow: `${pl.row + 1} / span ${pl.h}` }
  }
  return spanStyle(card)
}
/** 滚轮：页内翻页；已在本分类第一/最后一页再滚 = 滚出本分类，交给上层切相邻分类
 * （组件内部可滚动区域不拦截；移动端画布纵向滚动，不参与）。 */
let wheelAt = 0
function onCanvasWheel(e: WheelEvent): void {
  if (isMobile.value) return
  let node = e.target as HTMLElement | null
  while (node && node !== containerRef.value) {
    if (node.scrollHeight > node.clientHeight + 2) {
      const oy = getComputedStyle(node).overflowY
      if (oy === 'auto' || oy === 'scroll') return
    }
    node = node.parentElement
  }
  const now = Date.now()
  if (Math.abs(e.deltaY) < 12 || now - wheelAt < 380) return
  wheelAt = now
  const dir = e.deltaY > 0 ? 1 : -1
  const at = activePage.value
  if (dir > 0 && at < pageCount.value - 1) {
    goPage(at + 1)
    return
  }
  if (dir < 0 && at > 0) {
    goPage(at - 1)
    return
  }
  // 已在边界页仍朝同方向滚动 → 切换相邻分类
  emit('page-overflow', dir)
}

/**
 * 容器网格样式：密集自动流 + 固定行高 + 列数/间距（列数与间距均可在设置里调节）。
 * 对齐 TabPlus 固定列宽思路：内容总宽锁定为「列数 × 单列上限」，宽屏时左右自然留白，
 * 格子不再拉伸铺满整屏（避免拥挤），网格整体水平居中。
 * 移动端栅格模式：行高/间距用移动常量，内容铺满屏宽（不锁 maxWidth）。
 */
const gridStyle = computed(() => {
  const gap = isMobile.value ? DESK_GAP_MOBILE : Math.max(DESK_GAP_MIN, props.gap)
  const rowHeight = isMobile.value ? DESK_ROW_HEIGHT_MOBILE : DESK_ROW_HEIGHT
  // 桌面端行与行之间比列间距收紧 12px：图标格上下留白叠加后会让两行显得过远
  const rowGap = isMobile.value ? gap : Math.max(DESK_GAP_MIN, gap - 12)
  const style: Record<string, string> = {
    display: 'grid',
    gridTemplateColumns: `repeat(${cols.value}, minmax(0, 1fr))`,
    gridAutoRows: `${rowHeight}px`,
    columnGap: `${gap}px`,
    rowGap: `${rowGap}px`,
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
  // 文件夹编辑态里按住的如果是内部图标，则拖出图标本身，不移动整张文件夹。
  const folderCell = e.composedPath().find(
    (node): node is HTMLElement => node instanceof HTMLElement && node.classList.contains('folder-cell'),
  )
  const folderUrl = folderCell?.dataset.url
  if (folderUrl && props.editing && card.kind === 'widget' && card.widget === 'folder') {
    e.dataTransfer?.setData('application/x-nav-folder-item', JSON.stringify({
      folderId: card.id,
      url: folderUrl,
      title: folderCell.dataset.title || folderUrl,
      favicon: folderCell.dataset.favicon || undefined,
    }))
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove'
    return
  }
  dragId.value = card.id
  dragIndex.value = index
  dragSource.value = card
  dragGridRect.value = containerRef.value?.getBoundingClientRect() ?? null
  e.dataTransfer?.setData('text/plain', card.id)
  // 专用键：Dock 垃圾桶据此识别「画布卡片拖入」，松手即删除。
  // 垃圾桶 drop 带 .stop.prevent，不会冒泡到 Dock 根部的「加入常驻」逻辑。
  e.dataTransfer?.setData('application/x-nav-trash', card.id)
  // Dock 根部 drop 读取此键把链接图标加入常驻（复制，源卡片保留）。
  // 必须与 NavDock.onDrop 的 getData 键完全一致，否则拖过去什么都不发生。
  if (card.kind === 'link') e.dataTransfer?.setData('application/x-nav-card', card.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove'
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
  dragGridRect.value = null
  clearDragEdge()
}

// ---- 拖拽跨页：HTML5 拖拽期间滚轮不触发、非当前页也没有可落下的卡片，
// 所以拖到屏幕上/下边缘（并集画布上/下缘）短暂停留即自动翻页，并把被拖卡片搬到目标页首 ----
/** 拖拽开始时缓存的画布矩形（dragover 高频触发，避免每次 getBoundingClientRect）。 */
const dragGridRect = ref<DOMRect | null>(null)
let dragEdgeTimer = 0
let dragEdgeZone: 'prev' | 'next' | null = null
/** 驻留中的方向（驱动悬浮提示条，让用户知道"按住别动"就会翻页）。 */
const edgeHint = ref<'prev' | 'next' | null>(null)
function clearDragEdge(): void {
  if (dragEdgeTimer) {
    window.clearTimeout(dragEdgeTimer)
    dragEdgeTimer = 0
  }
  dragEdgeZone = null
  edgeHint.value = null
}
/** 拖拽中的 dragover（window 级）：热区 = 视口上缘 96px ∪ 画布上缘（上一页方向）、
 * 视口下缘 120px ∪ 画布下缘（下一页方向）；同一方向持续悬停 400ms 触发翻页 + 搬移；
 * 换方向或离开热区重新计时。方向已无更多页时不启动计时。 */
function onWindowDragOver(e: DragEvent): void {
  if (dragId.value === null || isMobile.value || !packing.value) return
  // 拖拽悬停在 Dock（含垃圾桶）上：不参与翻页热区判定，取消进行中的驻留计时 ——
  // 否则拖画布图标去垃圾桶的路径必经视口下缘热区，400ms 驻留会把图标先搬到下一页。
  if ((e.target as Element | null)?.closest?.('.wt-dock')) { clearDragEdge(); return }
  const rect = dragGridRect.value
  const vh = window.innerHeight
  const zone: 'prev' | 'next' | null =
    e.clientY < 96 || (rect !== null && e.clientY < rect.top)
      ? 'prev'
      : e.clientY > vh - 120 || (rect !== null && e.clientY > rect.bottom)
        ? 'next'
        : null
  if (zone === dragEdgeZone) return
  clearDragEdge()
  if (!zone) return
  // 该方向没有更多页时不启动计时
  if (zone === 'prev' && activePage.value === 0) return
  if (zone === 'next' && activePage.value >= pageCount.value - 1) return
  dragEdgeZone = zone
  edgeHint.value = zone
  dragEdgeTimer = window.setTimeout(() => {
    dragEdgeTimer = 0
    const target = dragEdgeZone === 'prev' ? activePage.value - 1 : activePage.value + 1
    clearDragEdge()
    relocateDraggedToPage(target)
  }, 400)
}
/** 拖拽悬停翻页器：直接翻页并搬移（无需等待驻留，显式快捷入口）。 */
function onPagerDragOver(pageNo: number): void {
  if (dragId.value === null || pageNo < 0 || pageNo >= pageCount.value || pageNo === activePage.value) return
  clearDragEdge()
  relocateDraggedToPage(pageNo)
}
/** 把被拖卡片搬到目标页：插到目标页**第一个卡片之前**。
 * 不能追加到目标页末尾 —— 目标页正是因为满了才分页的，追加的大卡会被装箱
 * 推回原页（表现为"翻页了但卡片拖不过去"，尤其上一页方向必然如此）；
 * 插在最前则被拖卡片必定占据目标页首个空位，被挤走的是目标页原末尾卡片。 */
function relocateDraggedToPage(target: number): void {
  const p = packing.value
  if (!p || dragIndex.value === null) return
  const list = [...props.cards]
  const moved = list[dragIndex.value]
  if (!moved) return
  list.splice(dragIndex.value, 1)
  let insertAt = list.length
  for (let i = 0; i < list.length; i++) {
    const pl = p.placements.get(list[i]!.id)
    if (pl && pl.page === target) {
      insertAt = i
      break
    }
  }
  list.splice(insertAt, 0, moved)
  dragIndex.value = insertAt
  emit('reorder', list)
  page.value = Math.min(pageCount.value - 1, Math.max(0, target))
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
  const rowGap = Math.max(DESK_GAP_MIN, gap - 12)
  const cellH = DESK_ROW_HEIGHT + rowGap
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
    @wheel="onCanvasWheel"
    @pointermove="blankLongPress.move"
    @pointerup="blankLongPress.cancel"
    @pointerleave="blankLongPress.cancel"
    @pointercancel="blankLongPress.cancel"
  >
    <!-- 密集流网格：桌面端显式格位分页（所见即所得），移动端 span 自动流 + 纵向滚动 -->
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
        :style="itemStyle(card)"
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
        :style="addStyle"
        title="打开组件市场，添加网址标签或小组件"
        @click="emit('open-market')"
      >
        <div class="desk-add__icon"><AddIcon size="1em" /></div>
        <div class="desk-add__text">添加标签</div>
      </div>
    </TransitionGroup>

    <!-- 翻页指示条：多页时显示（点圆点 / 前后箭头 / 画布滚轮均可翻页；拖拽悬停即翻页） -->
    <div v-if="pageCount > 1 && !isMobile" class="desk-pager">
      <button
        class="desk-pager__nav"
        :disabled="activePage === 0"
        title="上一页"
        @click="goPage(activePage - 1)"
        @dragover.prevent.stop="onPagerDragOver(activePage - 1)"
      >‹</button>
      <button
        v-for="i in pageCount"
        :key="i"
        class="desk-pager__dot"
        :class="{ 'desk-pager__dot--on': i - 1 === activePage }"
        :title="`第 ${i} 页`"
        @click="goPage(i - 1)"
        @dragover.prevent.stop="onPagerDragOver(i - 1)"
      />
      <button
        class="desk-pager__nav"
        :disabled="activePage === pageCount - 1"
        title="下一页"
        @click="goPage(activePage + 1)"
        @dragover.prevent.stop="onPagerDragOver(activePage + 1)"
      >›</button>
    </div>

    <!-- 拖拽驻留提示条：拖到屏幕上/下边缘时出现，提示"按住别动"即自动翻页 -->
    <div v-if="edgeHint" class="desk-edge-hint" :class="`desk-edge-hint--${edgeHint}`">
      {{ edgeHint === 'prev' ? '‹ 停留切换上一页' : '停留切换下一页 ›' }}
    </div>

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
.desk-item--selected { outline: 2px solid var(--nav-primary); outline-offset: 2px; }
/* 拖拽图标悬停文件夹：高亮提示「松手收纳」 */
.desk-item--folder-target { outline: 2px dashed var(--nav-primary); outline-offset: 2px; }
.desk-item--folder-target :deep(.nav-card) { transform: scale(1.04); }

/* TransitionGroup FLIP：重排时平滑移动（对齐 WeTab list-move .3s） */
.desk-move { transition: transform 0.3s ease; }
.desk-enter-active { transition: all 0.25s ease; }
.desk-leave-active { display: none; }

/* 引擎缺位的辅助：卡片填满格子 */
.desk-item > :deep(.nav-card) { width: 100%; height: 100%; }

/* 翻页指示条：fixed 钉在视口底部、Dock（bottom:14px + 高 54px = 顶缘 68px）上方 8px，
   始终贴近 Dock —— 不随画布内容多少上下浮动（内容少的页不再悬在屏幕中间） */
.desk-pager {
  position: fixed;
  left: 50%;
  bottom: 94px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 5px;
  z-index: 39;
  padding: 4px 8px;
  border-radius: var(--nav-shape-full);
  background: var(--nav-surface-high);
  border: 1px solid var(--nav-outline);
  box-shadow: var(--nav-elevation-1);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
.desk-pager__nav {
  border: 0; background: none; cursor: pointer;
  color: var(--nav-text-2); font-size: 14px; line-height: 1;
  min-width: 32px; min-height: 32px; border-radius: var(--nav-shape-full);
}
.desk-pager__nav:hover { background: var(--nav-state-hover); color: var(--nav-text); }
.desk-pager__nav:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }
.desk-pager__nav:disabled { opacity: 0.3; cursor: default; }
.desk-pager__dot {
  border: 0; padding: 0; cursor: pointer;
  width: 8px; height: 8px; border-radius: var(--nav-shape-full);
  background: var(--nav-text-3);
  transition: width var(--md-sys-motion-standard), background-color var(--md-sys-motion-standard);
}
.desk-pager__dot:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }
.desk-pager__dot--on { width: 18px; background: var(--nav-primary); }

/* 拖拽驻留提示条：M3 primaryContainer toast */
.desk-edge-hint {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  z-index: 40;
  pointer-events: none;
  padding: 8px 16px;
  border-radius: var(--nav-shape-full);
  font: var(--md-sys-typescale-label-large);
  color: var(--nav-on-primary-container);
  white-space: nowrap;
  user-select: none;
  background: var(--nav-primary-container);
  border: 1px solid var(--nav-primary);
  box-shadow: var(--nav-elevation-2);
  animation: edge-hint-in var(--md-sys-motion-standard);
}
.desk-edge-hint--prev { top: 16px; }
.desk-edge-hint--next { bottom: 126px; }
@keyframes edge-hint-in {
  from { opacity: 0; transform: translate(-50%, -4px); }
}

/* 「添加标签」格子：图标块与前面 1x1 卡片图标完全同尺寸/同圆角/顶部对齐，
   文字也像 NavCard 一样紧贴图标底边（2px），不占格子高度。 */
.desk-add {
  cursor: pointer;
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  user-select: none;
}
.desk-add__icon {
  width: auto;
  height: min(100%, var(--app-icon-size, 60px));
  aspect-ratio: 1;
  max-width: 100%;
  border-radius: var(--icon-radius, calc(var(--app-icon-size, 60px) * 0.3));
  background: var(--md-sys-color-surface-container-lowest);
  box-shadow: var(--nav-elevation-1);
  /* grid 双轴居中：加号在白块内水平垂直都精确居中（flex 行内基线可能带来偏移） */
  display: grid;
  place-items: center;
  font-size: calc(var(--app-icon-size, 60px) * 0.36);
  color: var(--nav-primary);
  transition: transform var(--md-sys-motion-standard);
}
.desk-add__icon :deep(svg) { display: block; }
.desk-add:hover .desk-add__icon { transform: scale(1.06); }
.desk-add__text {
  position: absolute;
  top: calc(var(--app-icon-size, 60px) + 2px); left: 50%; transform: translateX(-50%);
  width: calc(100% + var(--desk-gap, 30px)); padding-top: 0;
  text-align: center; white-space: nowrap;
  font-size: 12px; line-height: 1.25; color: #fff;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
  pointer-events: none; z-index: 1;
}

.nav-empty {
  position: absolute;
  inset: 24px 0 auto 0;
  min-height: 240px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px dashed var(--nav-outline);
  border-radius: var(--nav-shape-xl);
  background: var(--nav-surface);
  color: var(--nav-text);
  box-shadow: var(--nav-elevation-1);
  pointer-events: auto;
}
.nav-empty__icon { font-size: 36px; opacity: 0.8; color: var(--nav-primary); }
.nav-empty__title { font: var(--md-sys-typescale-title-medium); }
.nav-empty__hint { font: var(--md-sys-typescale-body-medium); color: var(--nav-text-2); }
.nav-empty__cta {
  margin-top: 12px; border: 0; border-radius: var(--nav-shape-full); cursor: pointer;
  min-height: 40px; padding: 0 20px; font: var(--md-sys-typescale-label-large);
  background: var(--nav-primary); color: var(--nav-on-primary);
  box-shadow: var(--nav-elevation-1);
}
.nav-empty__cta:hover { background: color-mix(in srgb, var(--nav-primary) 88%, var(--nav-on-primary)); }
.nav-empty__cta:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }
</style>
