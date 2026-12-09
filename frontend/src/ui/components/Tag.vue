<script setup lang="ts">
withDefaults(defineProps<{
  theme?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'error'
  variant?: 'light' | 'outline' | 'dark'
  size?: 'small' | 'medium' | 'large'
}>(), { theme: 'default', variant: 'light', size: 'medium' })
</script>

<template>
  <span class="m3-tag" :class="[`m3-tag--${theme}`, variant === 'outline' ? 'm3-tag--outline' : '', size === 'small' ? 'm3-tag--sm' : '']"><slot /></span>
</template>
