<script setup lang="ts">
withDefaults(defineProps<{ direction?: 'horizontal' | 'vertical' }>(), { direction: 'horizontal' })
</script>

<template><div class="m3-layout" :class="{ 'm3-layout--vertical': direction === 'vertical' }"><slot /></div></template>
