<script setup lang="ts">
const props = defineProps<{ modelValue?: boolean; disabled?: boolean; value?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; change: [value: boolean] }>()
</script>

<template>
  <label class="m3-check" :class="{ 'm3-check--disabled': disabled }">
    <input
      type="checkbox"
      :checked="props.modelValue ?? props.value ?? false"
      :disabled="disabled"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked); emit('change', ($event.target as HTMLInputElement).checked)"
    />
    <span><slot /></span>
  </label>
</template>
