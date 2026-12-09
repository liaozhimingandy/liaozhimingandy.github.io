<script setup lang="ts">
import { computed } from 'vue'
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  variant?: 'base' | 'outline' | 'text' | 'dashed'
  theme?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
  size?: 'small' | 'medium' | 'large'
  shape?: 'default' | 'circle' | 'round' | 'square'
  block?: boolean
  loading?: boolean
  disabled?: boolean
  href?: string
  type?: 'button' | 'submit' | 'reset'
}>(), { variant: 'base', theme: 'default', size: 'medium', shape: 'default', type: 'button' })

const classes = computed(() => [
  'm3-btn',
  `m3-btn--${props.size === 'small' ? 'sm' : props.size === 'large' ? 'lg' : 'md'}`,
  `m3-btn--${props.variant === 'dashed' ? 'outline' : props.variant}`,
  `m3-btn--${props.theme}`,
  props.shape === 'circle' ? 'm3-btn--circle' : 'm3-btn--square',
  props.block ? 'm3-btn--block' : '',
])
</script>

<template>
  <component
    :is="href ? 'a' : 'button'"
    v-bind="$attrs"
    :class="classes"
    :href="href"
    :type="href ? undefined : type"
    :disabled="href ? undefined : disabled || loading"
    :aria-disabled="href && (disabled || loading) ? 'true' : undefined"
    :aria-busy="loading ? 'true' : undefined"
  >
    <span v-if="loading" class="m3-btn__spinner" aria-hidden="true" />
    <slot v-else name="icon" />
    <slot />
  </component>
</template>
