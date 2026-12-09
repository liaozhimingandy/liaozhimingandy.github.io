<script setup lang="ts">
withDefaults(defineProps<{ size?: 'small' | 'medium' | 'large' | string; text?: string }>(), { size: 'medium' })
</script>

<template>
  <span class="m3-loading" role="status" :aria-label="text || '加载中'">
    <span class="m3-loading__ring" aria-hidden="true" />
    <span v-if="text">{{ text }}</span>
    <slot />
  </span>
</template>

