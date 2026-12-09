<script setup lang="ts">
withDefaults(defineProps<{ height?: string }>(), { height: 'auto' })
</script>

<template><header class="m3-layout__header" :style="{ height }"><slot /></header></template>
