<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{
  modelValue?: number
  total?: number
  pageSize?: number
  showPageSize?: boolean
  showJumper?: boolean
  size?: 'small' | 'medium' | 'large'
}>(), { modelValue: 1, total: 0, pageSize: 10, showPageSize: false, showJumper: false })
const emit = defineEmits<{ 'update:modelValue': [value: number]; change: [pageInfo: { current: number; pageSize: number }] }>()
const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
function go(page: number): void {
  const next = Math.min(totalPages.value, Math.max(1, page))
  emit('update:modelValue', next)
  emit('change', { current: next, pageSize: props.pageSize })
}
</script>

<template>
  <nav class="m3-pagination" aria-label="分页">
    <button class="m3-pagination__page" type="button" :disabled="modelValue <= 1" @click="go(modelValue - 1)">上一页</button>
    <button
      v-for="n in totalPages"
      :key="n"
      class="m3-pagination__page"
      type="button"
      :aria-current="modelValue === n"
      @click="go(n)"
    >{{ n }}</button>
    <button class="m3-pagination__page" type="button" :disabled="modelValue >= totalPages" @click="go(modelValue + 1)">下一页</button>
  </nav>
</template>
