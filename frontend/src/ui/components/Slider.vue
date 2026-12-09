<script setup lang="ts">
const props = withDefaults(defineProps<{ modelValue?: number; min?: number; max?: number; step?: number }>(), { modelValue: 0, min: 0, max: 100, step: 1 })
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
</script>

<template>
  <input
    class="m3-slider"
    type="range"
    :value="props.modelValue"
    :min="min"
    :max="max"
    :step="step"
    @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"
  />
</template>
