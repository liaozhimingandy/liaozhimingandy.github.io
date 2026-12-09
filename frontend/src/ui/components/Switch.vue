<script setup lang="ts">
const props = defineProps<{ modelValue?: boolean; value?: boolean; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; change: [value: boolean] }>()
function toggle(): void {
  if (props.disabled) return
  const next = !(props.modelValue ?? props.value)
  emit('update:modelValue', next)
  emit('change', next)
}
</script>

<template>
  <button
    class="m3-switch"
    type="button"
    role="switch"
    :aria-checked="props.modelValue ?? props.value ?? false"
    :disabled="disabled"
    @click="toggle"
  >
    <span class="m3-switch__thumb" />
  </button>
</template>
