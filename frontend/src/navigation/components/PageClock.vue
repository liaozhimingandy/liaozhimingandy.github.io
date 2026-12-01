<script setup lang="ts">
/**
 * 页面级大时钟（参考 TabPlus / 简洁模式布局）：
 *  - 完整模式：HH:mm:ss 大字 + 「12月01日 星期二 · 农历十月廿三」
 *  - 简洁模式：HH:mm 大字 + 同样的日期行（showSeconds=false）
 *  - 全部展示项可配置（设置弹窗「时间日期」页）：显示时间/加粗/日期颜色/
 *    年月/秒/24小时制/周/农历；12 小时制时前缀「上午/下午」。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ganzhiText, lunarText } from '../lunar.ts'
import { useViewport } from '../useViewport.ts'

const props = withDefaults(defineProps<{
  showSeconds?: boolean
  /** 整体下移量 px（设置里可调，默认 24） */
  offsetTop?: number
  /** 时钟字号（设置弹窗预览卡用小号） */
  size?: number
  /** 24 小时制；false = 12 小时制 + 上午/下午 */
  use24h?: boolean
  /** 年月日期行 */
  showDate?: boolean
  /** 星期 */
  showWeek?: boolean
  /** 农历 */
  showLunar?: boolean
  /** 干支纪年（甲子年·生肖） */
  showGanzhi?: boolean
  /** 时间数字加粗 */
  bold?: boolean
  /** 日期字体颜色（'' = 默认白） */
  dateColor?: string
}>(), {
  showSeconds: true,
  offsetTop: 24,
  size: 56,
  use24h: true,
  showDate: true,
  showWeek: true,
  showLunar: true,
  showGanzhi: false,
  bold: false,
  dateColor: '',
})

const now = ref(new Date())
let timer: number | undefined
/** 移动端时钟按 72% 缩放（设置里的 size 是桌面基准，窄屏按比例缩小避免溢出）。 */
const { isMobile } = useViewport()

onMounted(() => {
  timer = window.setInterval(() => { now.value = new Date() }, 1000)
})
onBeforeUnmount(() => { if (timer) window.clearInterval(timer) })

const time = computed(() => {
  const d = now.value
  const suffix = props.use24h ? '' : (d.getHours() < 12 ? '上午 ' : '下午 ')
  const h24 = d.getHours()
  const h = props.use24h ? h24 : (h24 % 12 || 12)
  const hm = `${String(h).padStart(props.use24h ? 2 : 1, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (!props.showSeconds) return `${suffix}${hm}`
  return `${suffix}${hm}:${String(d.getSeconds()).padStart(2, '0')}`
})

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const dateLine = computed(() => {
  const parts: string[] = []
  if (props.showDate) {
    const d = now.value
    parts.push(`${d.getMonth() + 1}月${d.getDate()}日`)
  }
  if (props.showWeek) parts.push(WEEKDAYS[now.value.getDay()])
  if (props.showLunar) {
    const lunar = lunarText(now.value)
    if (lunar) parts.push(lunar)
  }
  if (props.showGanzhi) {
    const ganzhi = ganzhiText(now.value)
    if (ganzhi) parts.push(ganzhi)
  }
  return parts.join(' ')
})

const timeStyle = computed(() => ({
  fontSize: `${isMobile.value ? Math.round(props.size * 0.72) : props.size}px`,
  fontWeight: props.bold ? 800 : 650,
}))
</script>

<template>
  <div class="page-clock" :class="{ 'page-clock--simple': !showSeconds }" :style="{ marginTop: `${offsetTop}px` }">
    <div class="clock-time" :style="timeStyle">{{ time }}</div>
    <div v-if="dateLine" class="clock-date" :style="dateColor ? { color: dateColor } : undefined">{{ dateLine }}</div>
  </div>
</template>

<style scoped>
.page-clock { display: flex; flex-direction: column; align-items: center; gap: 4px; user-select: none; }
/* 颜色自适应壁纸明暗：--page-ink 由 NavHomeView 按壁纸亮度检测设置（亮壁纸=深色字，
   暗壁纸=白字），未设置时回退白字历史观感 */
.clock-time {
  font-weight: 650; line-height: 1.05; letter-spacing: 1px;
  color: var(--page-ink, #fff);
  text-shadow: var(--page-ink-shadow, 0 3px 18px rgba(0, 0, 0, 0.45));
  font-variant-numeric: tabular-nums;
}
.clock-date {
  font-size: 14px; font-weight: 500; color: var(--page-ink-2, rgba(255, 255, 255, 0.92));
  text-shadow: var(--page-ink-shadow, 0 1px 8px rgba(0, 0, 0, 0.4));
}
</style>
