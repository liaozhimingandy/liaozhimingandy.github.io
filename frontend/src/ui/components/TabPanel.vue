<script setup lang="ts">
import { inject, type Ref } from 'vue'
defineOptions({ name: 'M3TabPanel' })
defineProps<{ value?: string | number; label?: string }>()
const api = inject<{ active: Ref<string | number> } | null>('m3-tabs', null)
</script>

<template>
  <section v-show="!api || api.active.value === value" role="tabpanel"><slot /></section>
</template>
