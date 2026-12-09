<script setup lang="ts">
import { computed, useSlots } from 'vue'
import StepItem from './StepItem.vue'
const props = withDefaults(defineProps<{ current?: number; readonly?: boolean; layout?: string }>(), { current: 0 })
const steps = computed(() => {
  const nodes = useSlots().default?.() ?? []
  return nodes
    .filter((node: any) => node.type === StepItem || node.type?.name === 'M3StepItem')
    .map((node: any) => ({ title: node.props?.title }))
})
</script>

<template>
  <div class="m3-steps" aria-label="步骤">
    <template v-for="(step, index) in steps" :key="index">
      <div class="m3-step" :class="{ 'm3-step--active': index === current, 'm3-step--done': index < current }">
        <span class="m3-step__dot">{{ index < current ? '✓' : index + 1 }}</span>
        <span>{{ step.title }}</span>
      </div>
      <span v-if="index < steps.length - 1" class="m3-step__line" aria-hidden="true" />
    </template>
  </div>
</template>
