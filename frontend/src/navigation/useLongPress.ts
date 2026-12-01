/**
 * 通用长按手势（桌面 + 触屏）：按住超过 delay 触发一次回调。
 *
 * 交互约定（对齐移动端桌面习惯）：
 *  - 单击 = 原有行为（切换分类 / 打开卡片），长按 = 弹出上下文菜单；
 *  - 按下后移动超过 tolerance 视为拖拽/滑动，取消长按；
 *  - 长按已触发时拦截紧随其后的 click（capture 阶段 stopPropagation），
 *    避免菜单弹出后又触发元素自身点击（如打开网址）。
 *
 * 用法：const lp = createLongPress((x, y, card) => ...)
 * 模板：@pointerdown="lp.start($event, card)" @pointermove="lp.move"
 *       @pointerup="lp.cancel" @pointerleave="lp.cancel" @pointercancel="lp.cancel"
 *       @click.capture="lp.suppressClick($event)"
 */
export interface LongPressHandlers<E extends unknown[] = unknown[]> {
  /** 按下：启动计时；extra 参数原样传回回调（如卡片对象） */
  start(e: PointerEvent, ...extra: E): void
  move(e: PointerEvent): void
  cancel(): void
  /** click capture 阶段调用：长按已触发时拦截本次 click */
  suppressClick(e: Event): void
}

export function createLongPress<E extends unknown[] = unknown[]>(
  handler: (x: number, y: number, ...extra: E) => void,
  delay = 500,
  tolerance = 10,
): LongPressHandlers<E> {
  let timer: ReturnType<typeof setTimeout> | null = null
  let startX = 0
  let startY = 0
  let fired = false
  let pending: E = [] as unknown as E

  function cancel(): void {
    if (timer) { clearTimeout(timer); timer = null }
    pending = [] as unknown as E
  }

  return {
    start(e: PointerEvent, ...extra: E): void {
      // 右键走 contextmenu 通道，长按只响应主键/触屏
      if (e.button !== 0) return
      fired = false
      startX = e.clientX
      startY = e.clientY
      pending = extra
      cancel()
      timer = setTimeout(() => {
        timer = null
        fired = true
        handler(startX, startY, ...pending)
        pending = [] as unknown as E
      }, delay)
    },
    move(e: PointerEvent): void {
      if (!timer) return
      const dx = e.clientX - startX
      const dy = e.clientY - startY
      if (Math.sqrt(dx * dx + dy * dy) > tolerance) cancel()
    },
    cancel,
    suppressClick(e: Event): void {
      if (!fired) return
      fired = false
      e.preventDefault()
      e.stopPropagation()
    },
  }
}
