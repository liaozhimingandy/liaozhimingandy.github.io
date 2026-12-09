<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{ percentage?: number; status?: 'active' | 'success' | 'error' | 'warning' }>(), { percentage: 0, status: 'active' })
const width = computed(() => `${Math.max(0, Math.min(100, props.percentage))}%`)
</script>

<template>
  <div class="m3-progress" :class="{ 'm3-progress--error': status === 'error' }" role="progressbar" :aria-valuenow="percentage" aria-valuemin="0" aria-valuemax="100">
    <div class="m3-progress__fill" :style="{ width }" />
  </div>
</template>
