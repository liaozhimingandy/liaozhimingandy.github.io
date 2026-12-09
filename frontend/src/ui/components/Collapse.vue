<script setup lang="ts">
import { provide } from 'vue'
const props = withDefaults(defineProps<{ modelValue?: Array<string | number> | string | number }>(), { modelValue: () => [] })
const emit = defineEmits<{ 'update:modelValue': [value: Array<string | number>] }>()
function values(): Array<string | number> {
  if (Array.isArray(props.modelValue)) return props.modelValue
  return props.modelValue === undefined || props.modelValue === null || props.modelValue === '' ? [] : [props.modelValue]
}
function toggle(value: string | number): void {
  const current = values()
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
  emit('update:modelValue', next)
}
provide('m3-collapse', { isOpen: (value: string | number) => values().includes(value), toggle })
</script>

<template>
  <div class="m3-collapse"><slot /></div>
</template>
