<script setup lang="ts">
/**
 * 下班倒计时组件（对标 itab 同款卡片）：
 *  - 顶部「下班还有」标签 + 大号 HH:MM:SS 秒级倒计时
 *  - 已过下班时间自动滚动到明天同一时刻；周末滚动到下周一
 *  - 底部三个统计小块：距周五 / 距冬至 / 今年已过（年进度）
 *  - 右侧吉祥物插画（内联 SVG，随主题微调）
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { NavCard, OffworkCardData } from '../../types.ts'

const props = defineProps<{ card: NavCard }>()
const data = computed(() => (props.card.data ?? {}) as OffworkCardData)

const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => { now.value = new Date() }, 1000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

/** 解析 HH:MM 为当天时分，非法回落 18:00。 */
function parseOffworkTime(): { h: number; m: number } {
  const raw = data.value.offworkTime ?? '18:00'
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim())
  if (!match) return { h: 18, m: 0 }
  return { h: Math.min(23, Number(match[1])), m: Math.min(59, Number(match[2])) }
}

/** 下一个下班时刻：今天未到用今天；已过/周末则滚到下一个工作日。 */
const offworkAt = computed(() => {
  const { h, m } = parseOffworkTime()
  const t = now.value
  let target = new Date(t.getFullYear(), t.getMonth(), t.getDate(), h, m, 0)
  // 周六(6)/周日(0)：滚到下周一；周五下班时间已过：也滚到下周一
  const day = t.getDay()
  const past = t.getTime() >= target.getTime()
  if (day === 6 || day === 0 || (past && day === 5)) {
    target = new Date(t.getFullYear(), t.getMonth(), t.getDate() + (8 - day), h, m, 0)
  } else if (past) {
    target = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, h, m, 0)
  }
  return target
})

const isWeekend = computed(() => {
  const day = now.value.getDay()
  return day === 0 || day === 6
})

/** 倒计时文本 HH:MM:SS（不足一小时也保持完整三段，视觉稳定）。 */
const countdown = computed(() => {
  const diff = Math.max(0, Math.floor((offworkAt.value.getTime() - now.value.getTime()) / 1000))
  const hh = Math.floor(diff / 3600)
  const mm = Math.floor((diff % 3600) / 60)
  const ss = diff % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}`
})

/** 距最近一个周五的天数（0 = 就是今天）。 */
const daysToFriday = computed(() => {
  const day = now.value.getDay()
  return (5 - day + 7) % 7
})

/** 当月天数（y/m 为 0 起）。 */
function daysInMonth(y: number, m: number): number {
  return new Date(y, m + 1, 0).getDate()
}

/** 距下一个发薪日的天数（0 = 今天发薪）；未配置发薪日返回 null（不显示该块）。 */
const daysToPayday = computed<number | null>(() => {
  const payday = data.value.payday
  if (!payday || payday < 1 || payday > 31) return null
  const t = now.value
  const y = t.getFullYear()
  const m = t.getMonth()
  const today = new Date(y, m, t.getDate())
  let target = new Date(y, m, Math.min(payday, daysInMonth(y, m)))
  if (target < today) {
    // 本月发薪日已过 → 滚到下月（payday 超出下月天数时取月末）
    const ny = m === 11 ? y + 1 : y
    const nm = (m + 1) % 12
    target = new Date(ny, nm, Math.min(payday, daysInMonth(ny, nm)))
  }
  return Math.round((target.getTime() - today.getTime()) / 86400000)
})

/** 今天赚了多少钱：月薪 ÷ 21.75（国家月计薪天数）= 日薪，
 * 在「下班前 8 小时」的工作窗口内按秒线性累积，到下班时刻恰好赚满全天日薪；
 * 未配置月薪返回 null（不显示该块）。 */
const todayEarned = computed<number | null>(() => {
  const salary = data.value.monthlySalary
  if (!salary || salary <= 0) return null
  const { h, m } = parseOffworkTime()
  const t = now.value
  const offworkMs = new Date(t.getFullYear(), t.getMonth(), t.getDate(), h, m).getTime()
  const WORK_MS = 8 * 3600 * 1000
  const progress = Math.min(1, Math.max(0, (t.getTime() - (offworkMs - WORK_MS)) / WORK_MS))
  return (salary / 21.75) * progress
})

/** 距冬至（12 月 21 日）的天数，已过则滚动到明年。 */
const daysToSolstice = computed(() => {
  const t = now.value
  const today = new Date(t.getFullYear(), t.getMonth(), t.getDate())
  let target = new Date(t.getFullYear(), 11, 21)
  if (target < today) target = new Date(t.getFullYear() + 1, 11, 21)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
})

/** 今年已过百分比（保留 1 位小数），对齐 itab 的年进度块。 */
const yearProgress = computed(() => {
  const t = now.value
  const start = new Date(t.getFullYear(), 0, 1).getTime()
  const end = new Date(t.getFullYear() + 1, 0, 1).getTime()
  const pct = ((t.getTime() - start) / (end - start)) * 100
  return pct.toFixed(1)
})

interface StatChip { label: string; value: string; unit: string; money?: boolean }
/** 统计块：发薪（配置了发薪日才显示）+ 周五 + 冬至 + 今天赚了（配置了月薪才显示，
 * 未配置月薪时回退为「今年已过」年进度块），最多四块。 */
const stats = computed<StatChip[]>(() => {
  const list: StatChip[] = []
  if (daysToPayday.value !== null) list.push({ label: '发薪', value: String(daysToPayday.value), unit: '天' })
  list.push({ label: '周五', value: String(daysToFriday.value), unit: '天' })
  list.push({ label: '冬至', value: String(daysToSolstice.value), unit: '天' })
  if (todayEarned.value !== null) {
    list.push({ label: '今天赚了', value: todayEarned.value.toFixed(2), unit: '¥', money: true })
  } else {
    list.push({ label: '今年已过', value: yearProgress.value, unit: '%' })
  }
  return list
})
</script>

<template>
  <div class="w-offwork">
    <div class="offwork-main">
      <div class="offwork-label">
        {{ isWeekend ? '休息一下，' : '下班还有' }}
        <span v-if="isWeekend">下周一见 👋</span>
      </div>
      <div class="offwork-clock">{{ countdown }}</div>
      <div class="offwork-stats">
        <div v-for="s in stats" :key="s.label" class="offwork-chip" :class="{ 'offwork-chip--money': s.money }">
          <span class="chip-label">{{ s.label }}</span>
          <span class="chip-value">{{ s.value }}<i>{{ s.unit }}</i></span>
        </div>
      </div>
    </div>
    <!-- 吉祥物：举牌小仓鼠 -->
    <svg class="offwork-mascot" viewBox="0 0 64 64" aria-hidden="true">
      <!-- 身体 -->
      <ellipse cx="34" cy="40" rx="16" ry="15" fill="#f6c445" />
      <ellipse cx="34" cy="46" rx="11" ry="8" fill="#fbe6b2" />
      <!-- 耳朵 -->
      <circle cx="23" cy="22" r="7" fill="#f6c445" />
      <circle cx="45" cy="22" r="7" fill="#f6c445" />
      <circle cx="23" cy="22" r="3.4" fill="#e8a0b4" />
      <circle cx="45" cy="22" r="3.4" fill="#e8a0b4" />
      <!-- 脸 -->
      <circle cx="28" cy="32" r="2.1" fill="#3d2e1f" />
      <circle cx="40" cy="32" r="2.1" fill="#3d2e1f" />
      <ellipse cx="34" cy="36" rx="2.6" ry="1.9" fill="#3d2e1f" />
      <path d="M30 39 Q34 43 38 39" stroke="#3d2e1f" stroke-width="1.4" fill="none" stroke-linecap="round" />
      <!-- 腮红 -->
      <ellipse cx="24" cy="36" rx="2.6" ry="1.6" fill="#f4a7b9" opacity="0.75" />
      <ellipse cx="44" cy="36" rx="2.6" ry="1.6" fill="#f4a7b9" opacity="0.75" />
      <!-- 小手举牌 -->
      <rect x="46" y="30" width="15" height="11" rx="2.5" fill="#fff" stroke="#d8d8d8" />
      <text x="53.5" y="38.6" text-anchor="middle" font-size="7.5" fill="#e34d59" font-weight="700">GO</text>
      <circle cx="52" cy="45" r="2.6" fill="#e8a04c" />
      <circle cx="40" cy="47" r="2.6" fill="#e8a04c" />
    </svg>
  </div>
</template>

<style scoped>
.w-offwork {
  height: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  background: linear-gradient(135deg, #fffdf7, #fff6e3);
  border-radius: inherit;
}
.offwork-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.offwork-label { font-size: 11.5px; color: #8a7a5c; }
.offwork-label span { color: #0a8756; font-weight: 600; }
.offwork-clock {
  font-size: 30px;
  font-weight: 800;
  line-height: 1.1;
  color: #2b2317;
  font-variant-numeric: tabular-nums;
  letter-spacing: 1px;
}
.offwork-stats { display: flex; gap: 6px; margin-top: 2px; }
.offwork-chip {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  background: rgba(255, 255, 255, 0.85);
  border-radius: 7px;
  padding: 4px 2px;
  box-shadow: 0 1px 4px rgba(120, 90, 20, 0.10);
}
.chip-label { font-size: 10px; color: #8a7a5c; white-space: nowrap; }
.chip-value { font-size: 13px; font-weight: 700; color: #2b2317; font-variant-numeric: tabular-nums; white-space: nowrap; }
.chip-value i { font-style: normal; font-size: 9.5px; font-weight: 500; color: #a08a5c; margin-left: 1px; }
/* 金额块数值位数多（如 954.65¥）：占宽略大、字号略缩，避免挤压其他块 */
.offwork-chip--money { flex: 1.35; }
.offwork-chip--money .chip-value { font-size: 11.5px; letter-spacing: 0; }
.offwork-mascot { width: 74px; flex: none; align-self: flex-end; margin-right: 2px; }
/* 暗色模式：底色压暗、文字提亮 */
.nav-page--dark .w-offwork { background: linear-gradient(135deg, #3a3223, #4a3d24); }
.nav-page--dark .offwork-label,
.nav-page--dark .chip-label { color: #c9b98a; }
.nav-page--dark .offwork-clock,
.nav-page--dark .chip-value { color: #f4ecd8; }
.nav-page--dark .offwork-chip { background: rgba(255, 255, 255, 0.10); }
</style>
