<script setup lang="ts">
withDefaults(defineProps<{ layout?: 'horizontal' | 'vertical'; dashed?: boolean }>(), { layout: 'horizontal' })
</script>

<template>
  <hr class="m3-divider" :class="{ 'm3-divider--vertical': layout === 'vertical' }" />
</template>
