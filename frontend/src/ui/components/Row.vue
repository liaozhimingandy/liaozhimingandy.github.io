<script setup lang="ts">
const props = withDefaults(defineProps<{ gutter?: number | [number, number] }>(), { gutter: 0 })
function gap(): string {
  if (Array.isArray(props.gutter)) return `${props.gutter[0]}px`
  return `${props.gutter}px`
}
</script>

<template><div class="m3-row" :style="{ gap: gap() }"><slot /></div></template>

