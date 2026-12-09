<script setup lang="ts">
import { ref } from 'vue'
withDefaults(defineProps<{ content?: string; placement?: 'top' | 'bottom' | 'left' | 'right' }>(), { placement: 'top' })
const open = ref(false)
</script>

<template>
  <span class="m3-popover-host" @mouseenter="open = true" @mouseleave="open = false" @focusin="open = true" @focusout="open = false">
    <slot />
    <span v-if="open && content" class="m3-tooltip" :class="`m3-tooltip--${placement}`" role="tooltip">{{ content }}</span>
  </span>
</template>
