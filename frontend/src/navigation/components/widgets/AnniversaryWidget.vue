<script setup lang="ts">
import { computed } from 'vue'
import type { AnniversaryCardData, NavCard } from '../../types.ts'

const props = defineProps<{ card: NavCard }>()
const data = computed(() => (props.card.data ?? {}) as AnniversaryCardData)

/** 计算距离目标日期的天数；重复纪念日自动滚动到下一次。 */
const days = computed(() => {
  const raw = data.value.date
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const [y, m, d] = raw.split('-').map(Number)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  let target = new Date(y, m - 1, d)
  if (data.value.repeatYearly && target < today) target = new Date(today.getFullYear(), m - 1, d)
  if (target < today) target = new Date(today.getFullYear() + 1, m - 1, d)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
})
</script>

<template>
  <div class="w-anniv">
    <div class="anniv-title">{{ data.title || '重要日子' }}</div>
    <div class="anniv-date">{{ data.date || '未设置日期' }}</div>
    <div v-if="days !== null" class="anniv-count">
      <span class="anniv-num">{{ days }}</span>
      <span class="anniv-unit">天</span>
    </div>
    <div v-else class="anniv-hint">在编辑里设置日期</div>
  </div>
</template>

<style scoped>
.w-anniv { height: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px; text-align: center; padding: 10px; }
.anniv-title { font-size: 12px; color: var(--nav-text-2); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.anniv-date { font-size: 10px; color: var(--nav-text-3); }
.anniv-count { display: flex; align-items: baseline; gap: 3px; margin-top: 2px; }
.anniv-num { font-size: 34px; font-weight: 700; line-height: 1; color: var(--td-brand-color); font-variant-numeric: tabular-nums; }
.anniv-unit { font-size: 12px; color: var(--nav-text-2); }
.anniv-hint { font-size: 11px; color: var(--nav-text-3); }
</style>
