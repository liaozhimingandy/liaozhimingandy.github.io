<script setup lang="ts">
withDefaults(defineProps<{ width?: string }>(), { width: 'auto' })
</script>

<template><aside class="m3-layout__aside" :style="{ width }"><slot /></aside></template>
