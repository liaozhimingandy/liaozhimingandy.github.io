<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{
  modelValue?: string
  placeholder?: string
  autosize?: boolean | { minRows?: number; maxRows?: number }
  disabled?: boolean
}>(), { modelValue: '' })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const rows = computed(() => {
  const a = props.autosize
  if (a && typeof a === 'object') return Math.max(2, a.minRows ?? 2)
  return 4
})
function onInput(event: Event): void {
  emit('update:modelValue', (event.target as HTMLTextAreaElement).value)
}
</script>

<template>
  <textarea
    class="m3-textarea"
    :value="modelValue"
    :rows="rows"
    :placeholder="placeholder"
    :disabled="disabled"
    @input="onInput"
  />
</template>
