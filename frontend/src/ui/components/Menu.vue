<script setup lang="ts">
import { provide } from 'vue'
const props = defineProps<{ value?: string | number; mode?: 'horizontal' | 'vertical'; theme?: string }>()
const emit = defineEmits<{ change: [value: string | number] }>()
provide('m3-menu', {
  get value() { return props.value },
  select(v: string | number) { emit('change', v) },
})
</script>

<template>
  <nav class="flex items-center gap-1" :class="{ 'flex-col !items-stretch': mode === 'vertical' }" role="menu"><slot /></nav>
</template>
