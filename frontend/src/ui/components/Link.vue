<script setup lang="ts">
withDefaults(defineProps<{
  theme?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
  hover?: 'color' | 'underline'
  href?: string
  target?: string
  size?: 'small' | 'medium' | 'large'
  disabled?: boolean
  underline?: boolean
}>(), { theme: 'default', hover: 'color', size: 'medium' })
</script>

<template>
  <a
    :class="['m3-link', `m3-link--${theme}`, { 'm3-link--disabled': disabled }]"
    :href="href"
    :target="target"
    :aria-disabled="disabled ? 'true' : undefined"
  ><slot /></a>
</template>
