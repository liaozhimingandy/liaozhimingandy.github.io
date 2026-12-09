<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{ count?: number | string; offset?: [number, number]; dot?: boolean }>(), { count: 0 })
const display = computed(() => {
  const n = Number(props.count)
  return Number.isFinite(n) && n > 99 ? '99+' : String(props.count)
})
</script>

<template>
  <span class="m3-badge-host">
    <slot />
    <span v-if="Number(count) > 0" class="m3-badge">{{ display }}</span>
  </span>
</template>
