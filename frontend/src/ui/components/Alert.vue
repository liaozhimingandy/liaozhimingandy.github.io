<script setup lang="ts">
import { ref } from 'vue'
import { CheckCircleIcon, ErrorIcon, InfoCircleIcon } from '@/ui/icons'
withDefaults(defineProps<{
  theme?: 'info' | 'success' | 'warning' | 'error' | 'danger'
  message?: string
  closable?: boolean
}>(), { theme: 'info', closable: false })
const visible = ref(true)
</script>

<template>
  <div v-if="visible" class="m3-alert" :class="`m3-alert--${theme}`" role="status">
    <span class="m3-alert__icon" aria-hidden="true">
      <CheckCircleIcon v-if="theme === 'success'" :size="18" />
      <ErrorIcon v-else-if="theme === 'warning' || theme === 'error' || theme === 'danger'" :size="18" />
      <InfoCircleIcon v-else :size="18" />
    </span>
    <div class="m3-alert__body"><slot name="message">{{ message }}</slot></div>
    <div v-if="$slots.operation" class="m3-alert__operation"><slot name="operation" /></div>
    <button v-if="closable" class="m3-alert__close" type="button" aria-label="关闭" @click="visible = false">×</button>
  </div>
</template>

