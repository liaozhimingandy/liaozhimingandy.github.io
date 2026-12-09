<script setup lang="ts">
import { computed, provide, useSlots } from 'vue'
import TabPanel from './TabPanel.vue'
const props = defineProps<{ modelValue?: string | number; value?: string | number; space?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string | number]; change: [value: string | number] }>()
const active = computed(() => props.modelValue ?? props.value ?? '')
provide('m3-tabs', { active })
const panels = computed(() => {
  const nodes = useSlots().default?.() ?? []
  return nodes
    .filter((node: any) => node.type === TabPanel || node.type?.name === 'M3TabPanel')
    .map((node: any) => ({ value: node.props?.value, label: node.props?.label }))
})
function select(value: string | number): void {
  emit('update:modelValue', value)
  emit('change', value)
}
</script>

<template>
  <div class="m3-tabs">
    <div v-if="panels.length" class="m3-tabs__bar" role="tablist">
      <button
        v-for="panel in panels"
        :key="String(panel.value)"
        class="m3-tabs__tab"
        type="button"
        role="tab"
        :aria-selected="active === panel.value"
        @click="select(panel.value)"
      >{{ panel.label }}</button>
    </div>
    <div class="m3-tabs__content"><slot /></div>
  </div>
</template>
