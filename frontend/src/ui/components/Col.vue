<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{
  span?: number
  xs?: number | Record<string, number>
  sm?: number | Record<string, number>
  md?: number | Record<string, number>
  lg?: number | Record<string, number>
}>()
function pick(v: number | Record<string, number> | undefined): number | undefined {
  if (typeof v === 'number') return v
  if (v && typeof v === 'object') return v.span ?? Object.values(v)[0]
  return undefined
}
const style = computed(() => {
  const span = props.span ?? pick(props.lg) ?? pick(props.md) ?? pick(props.sm) ?? pick(props.xs)
  return span ? { flex: `0 0 ${(span / 12) * 100}%`, maxWidth: `${(span / 12) * 100}%` } : { flex: '1 1 0' }
})
</script>

<template><div class="m3-col" :style="style"><slot /></div></template>
