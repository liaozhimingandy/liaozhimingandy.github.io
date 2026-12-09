<script setup lang="ts">
defineProps<{ image?: string; title?: string; size?: string; shape?: 'circle' | 'round' | 'square' }>()
const emit = defineEmits<{ error: [event: Event] }>()
</script>

<template>
  <span class="m3-avatar" :class="{ 'm3-avatar--round': shape === 'round' }" :style="{ width: size, height: size }" :title="title">
    <img v-if="image" :src="image" :alt="title || ''" @error="emit('error', $event)" />
    <slot v-else>{{ (title || '?').slice(0, 1) }}</slot>
  </span>
</template>
