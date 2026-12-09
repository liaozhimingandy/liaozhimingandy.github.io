<script setup lang="ts">
import { provide } from 'vue'
const props = defineProps<{ modelValue?: string | number; variant?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string | number] }>()
provide('m3-radio', {
  get value() { return props.modelValue },
  select(v: string | number) { emit('update:modelValue', v) },
})
</script>

<template>
  <div class="m3-radio-group" role="radiogroup"><slot /></div>
</template>
