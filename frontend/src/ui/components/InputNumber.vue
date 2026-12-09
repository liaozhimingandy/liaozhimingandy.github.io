<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{
  modelValue?: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}>(), { modelValue: 0, step: 1 })
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
const value = computed(() => Number.isFinite(props.modelValue) ? props.modelValue : 0)
function set(v: number): void {
  if (props.disabled) return
  const next = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, v))
  emit('update:modelValue', next)
}
</script>

<template>
  <div class="m3-field" :class="{ 'm3-field--disabled': disabled }">
    <button class="m3-field__clear" type="button" :disabled="disabled" aria-label="减少" @click="set(value - step)">−</button>
    <input
      class="m3-field__input"
      type="number"
      :value="value"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      @input="set(Number(($event.target as HTMLInputElement).value))"
    />
    <button class="m3-field__clear" type="button" :disabled="disabled" aria-label="增加" @click="set(value + step)">+</button>
  </div>
</template>
