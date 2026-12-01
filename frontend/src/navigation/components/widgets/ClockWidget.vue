<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { NavCard } from '../../types.ts'
import { lunarText } from '../../lunar.ts'

const props = defineProps<{ card: NavCard }>()
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => { timer = setInterval(() => { now.value = new Date() }, 1000) })
onBeforeUnmount(() => { if (timer) clearInterval(timer) })

const pad = (n: number) => String(n).padStart(2, '0')
const time = computed(() => `${pad(now.value.getHours())}:${pad(now.value.getMinutes())}:${pad(now.value.getSeconds())}`)
const dateText = computed(() => `${now.value.getFullYear()} 年 ${now.value.getMonth() + 1} 月 ${now.value.getDate()} 日`)
const weekday = computed(() => ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.value.getDay()])
const lunar = computed(() => lunarText(now.value))

const weekNames = ['日', '一', '二', '三', '四', '五', '六']
const calendar = computed(() => {
  const y = now.value.getFullYear()
  const m = now.value.getMonth()
  const first = new Date(y, m, 1).getDay()
  const days = new Date(y, m + 1, 0).getDate()
  const cells: Array<{ day: number; today: boolean }> = []
  for (let i = 0; i < first; i++) cells.push({ day: 0, today: false })
  for (let d = 1; d <= days; d++) {
    cells.push({ day: d, today: d === now.value.getDate() })
  }
  return cells
})

const compact = computed(() => (props.card.size ?? 'medium') === 'small')
</script>

<template>
  <div class="w-clock" :class="{ 'w-clock--compact': compact }">
    <div class="clock-time">{{ time }}</div>
    <div class="clock-date">{{ dateText }} · {{ weekday }}</div>
    <div v-if="lunar" class="clock-lunar">{{ lunar }}</div>
    <div v-if="!compact" class="calendar">
      <div class="calendar-head">
        <span>{{ now.getMonth() + 1 }} 月</span>
      </div>
      <div class="calendar-grid">
        <span v-for="w in weekNames" :key="`w-${w}`" class="calendar-week">{{ w }}</span>
        <span
          v-for="(cell, i) in calendar"
          :key="i"
          class="calendar-day"
          :class="{ 'calendar-day--empty': !cell.day, 'calendar-day--today': cell.today }"
        >{{ cell.day || '' }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.w-clock { display: flex; flex-direction: column; gap: 6px; height: 100%; overflow: hidden; padding: 12px 14px; }
.clock-time { font-size: 30px; font-weight: 700; line-height: 1.1; letter-spacing: 0.01em; font-variant-numeric: tabular-nums; color: var(--nav-text); }
.w-clock--compact .clock-time { font-size: 20px; }
.clock-date { font-size: 12px; color: var(--nav-text-2); }
.clock-lunar { font-size: 11px; color: var(--nav-text-3); }
.calendar { margin-top: auto; }
.calendar-head { font-size: 11px; color: var(--nav-text-2); margin-bottom: 3px; }
.calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; font-size: 10px; line-height: 1.7; color: var(--nav-text-2); }
.calendar-week { opacity: 0.65; }
.calendar-day--empty { visibility: hidden; }
.calendar-day--today { background: var(--td-brand-color); color: #fff; border-radius: 6px; font-weight: 700; }
</style>
