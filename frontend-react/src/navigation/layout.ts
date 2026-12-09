/**
 * 桌面网格常量（WeTab 同款 CSS Grid 密集自动流实现）。
 *
 * 实现对齐 wetab.link 逆向结论：
 *  - 画布容器 = display:grid + grid-auto-flow:row dense + 固定行高 + 响应式列数；
 *  - 卡片没有 x/y 坐标，cards 数组顺序即展示顺序，w/h 是 col/row span 档位；
 *  - 拖拽 = HTML5 drag + 数组重排 + Vue TransitionGroup FLIP 动画；
 *  - 浏览器负责密集装箱：任何空隙都会被后续卡片自动填补，永远整齐无需手动收纳。
 *  - 列数与间距可在设置弹窗调节：deskColumns=0 时跟随窗口宽度自动分档。
 */

/** 行高基准（px），对标 WeTab auto-rows 80px 的节奏。 */
export const DESK_ROW_HEIGHT = 80
/** 默认格子间距（px）——对齐 itab：格距即呼吸空间（它默认 30px），图标格内间距为 0 由文字悬浮到格距里。 */
export const DESK_GAP = 30
/**
 * 历史默认间距链：16px（初版默认）→ 8px（图标格透明后收紧）→ 30px（对齐 itab）。
 * 存量用户存储里「跟随旧默认」的值一次性迁移到当前默认。
 */
export const DESK_GAP_LEGACY_DEFAULTS = [16, 8]
/** 格距可调范围（px）。 */
export const DESK_GAP_MIN = 6
export const DESK_GAP_MAX = 40
/** 单列最小宽度（px），用于自动模式下按容器宽度推算列数（TabPlus --iconWidth=70 + gap 16 ≈ 96）。 */
export const DESK_MIN_CELL = 100
/** 单列最大宽度（px）：画布按列数锁定内容宽度居中，宽屏两侧自然留白（TabPlus 固定列宽思路）。 */
export const DESK_CELL_MAX = 88
/** 列数上下限（固定列数模式的可选范围）。 */
export const DESK_MIN_COLS = 4
export const DESK_MAX_COLS = 14
/** 列数哨兵值：0 表示「自动」——跟随窗口宽度按 DESK_MIN_CELL 分档。 */
export const DESK_AUTO_COLS = 0
/** 桌面画布底部为 Dock 预留的高度（px）：dock 本体 ~56 + bottom 偏移 14 + 翻页指示条呼吸空间。 */
export const DESK_DOCK_RESERVE = 118

/** 分页装箱的单卡格位（页号/列/行均为 0 基）。 */
export interface GridPlacement {
  page: number
  col: number
  row: number
  w: number
  h: number
}

/**
 * 行密集装箱分页（与 grid-auto-flow: row dense 同序的确定性模拟）：
 * 按数组顺序逐卡行优先扫描找第一个能放下的格位，当前页放不下就自动开新页，
 * 每页最多 rowsPerPage 行 —— 图标多时自动翻页，不再溢出画布被 Dock 遮挡。
 * 装箱结果即渲染位置（显式 grid-column/grid-row），所见即所得。
 */
export function packGridPages(
  items: ReadonlyArray<{ id: string; w: number; h: number }>,
  cols: number,
  rowsPerPage: number,
): { placements: Map<string, GridPlacement>; pageCount: number } {
  const C = Math.max(1, Math.round(cols))
  const R = Math.max(2, Math.round(rowsPerPage))
  const pages: Array<Set<number>> = [new Set()]
  const placements = new Map<string, GridPlacement>()

  const fits = (occ: Set<number>, c: number, r: number, w: number, h: number): boolean => {
    for (let y = r; y < r + h; y++) {
      for (let x = c; x < c + w; x++) {
        if (x >= C || y >= R || occ.has(y * C + x)) return false
      }
    }
    return true
  }
  const mark = (occ: Set<number>, c: number, r: number, w: number, h: number): void => {
    for (let y = r; y < r + h; y++) {
      for (let x = c; x < c + w; x++) occ.add(y * C + x)
    }
  }
  const findSlot = (occ: Set<number>, w: number, h: number): { col: number; row: number } | null => {
    for (let row = 0; row <= R - h; row++) {
      for (let col = 0; col <= C - w; col++) {
        if (fits(occ, col, row, w, h)) return { col, row }
      }
    }
    return null
  }

  let cur = 0
  for (const item of items) {
    const w = Math.min(Math.max(1, Math.round(item.w)), C)
    const h = Math.min(Math.max(1, Math.round(item.h)), R)
    let slot = findSlot(pages[cur]!, w, h)
    if (!slot) {
      pages.push(new Set())
      cur++
      slot = findSlot(pages[cur]!, w, h)
    }
    if (!slot) continue
    mark(pages[cur]!, slot.col, slot.row, w, h)
    placements.set(item.id, { page: cur, col: slot.col, row: slot.row, w, h })
  }
  return { placements, pageCount: pages.length }
}

/** ---- 移动端栅格模式（≤768px）：窄屏专用节奏 ---- */
/** 移动端判定断点（px）：小于该宽度进入移动栅格模式。 */
export const MOBILE_BREAKPOINT = 768
/** 移动端行高基准：图标与文字略缩，单屏能容纳更多内容。 */
export const DESK_ROW_HEIGHT_MOBILE = 64
/** 移动端单列最小宽度（px）：375px 手机屏 ≈ 4 列。 */
export const DESK_MIN_CELL_MOBILE = 78
/** 移动端列数上下限：保证大卡（2x2）有意义且不至于过密。 */
export const DESK_MIN_COLS_MOBILE = 3
export const DESK_MAX_COLS_MOBILE = 6
/** 移动端默认间距（px）：窄屏呼吸感略收。 */
export const DESK_GAP_MOBILE = 10

/** 按容器宽度推算移动端列数（自动分档，钳制 3~6 列）。 */
export function colsForWidthMobile(width: number): number {
  if (width <= 0) return DESK_MAX_COLS_MOBILE
  return Math.min(
    DESK_MAX_COLS_MOBILE,
    Math.max(DESK_MIN_COLS_MOBILE, Math.floor(width / DESK_MIN_CELL_MOBILE)),
  )
}

/** 固定列数合法性收敛：0（自动）原样保留，其余钳制到 4~14。 */
export function normalizeColumns(value: number): number {
  if (!Number.isFinite(value) || Math.round(value) === DESK_AUTO_COLS) return DESK_AUTO_COLS
  return Math.min(DESK_MAX_COLS, Math.max(DESK_MIN_COLS, Math.round(value)))
}

/** 格距合法性收敛：钳制到 6~24。 */
export function normalizeGap(value: number): number {
  if (!Number.isFinite(value)) return DESK_GAP
  return Math.min(DESK_GAP_MAX, Math.max(DESK_GAP_MIN, Math.round(value)))
}

/** 按容器宽度推算桌面列数（WeTab 的 grid-cols-t4~t16 分档思路），自动模式专用。 */
export function colsForWidth(width: number): number {
  if (width <= 0) return DESK_MAX_COLS
  return Math.min(DESK_MAX_COLS, Math.max(DESK_MIN_COLS, Math.floor(width / DESK_MIN_CELL)))
}

/** span 边界钳制：w 不得超过列数，h 至少 1、最多 6 行。 */
export function clampSpan(w: number, h: number, cols = DESK_MAX_COLS): { w: number; h: number } {
  return {
    w: Math.min(Math.max(Math.round(w || 1), 1), Math.max(1, cols)),
    h: Math.min(Math.max(Math.round(h || 1), 1), 6),
  }
}
