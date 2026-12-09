<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted } from 'vue'
type SelectValue = string | number | boolean | null | undefined
const props = defineProps<{ value?: SelectValue; label?: string }>()
const api = inject<{ registerOption: (o: { label: string; value: SelectValue }) => void; unregisterOption: (v: SelectValue) => void } | null>('m3-select', null)
onMounted(() => api?.registerOption({ label: props.label ?? String(props.value), value: props.value }))
onBeforeUnmount(() => api?.unregisterOption(props.value))
</script>

<template><span class="hidden" aria-hidden="true" /></template>
