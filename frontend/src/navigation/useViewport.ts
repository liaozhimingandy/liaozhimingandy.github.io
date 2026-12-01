/**
 * 移动端视口检测（响应式）：
 *  - isMobile：视口宽 ≤ MOBILE_BREAKPOINT（≤768px）→ 移动栅格模式；
 *  - isTouch：主输入方式为触摸（手机/平板），用于切换触摸友好文案与交互。
 * 用 matchMedia 驱动，无需监听 scroll/resize 逐帧计算。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { MOBILE_BREAKPOINT } from './layout.ts'

export function useViewport() {
  const isMobile = ref(false)
  const isTouch = ref(false)

  let mobileMq: MediaQueryList | null = null
  let touchMq: MediaQueryList | null = null
  const onMobileChange = (e: MediaQueryListEvent): void => { isMobile.value = e.matches }
  const onTouchChange = (e: MediaQueryListEvent): void => { isTouch.value = e.matches }

  onMounted(() => {
    if (typeof window.matchMedia !== 'function') return
    mobileMq = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`)
    touchMq = window.matchMedia('(pointer: coarse)')
    isMobile.value = mobileMq.matches
    isTouch.value = touchMq.matches
    mobileMq.addEventListener('change', onMobileChange)
    touchMq.addEventListener('change', onTouchChange)
  })
  onBeforeUnmount(() => {
    mobileMq?.removeEventListener('change', onMobileChange)
    touchMq?.removeEventListener('change', onTouchChange)
  })

  return { isMobile, isTouch }
}
