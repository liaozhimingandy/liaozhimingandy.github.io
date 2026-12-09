<script setup lang="ts">
import { inject } from 'vue'
import { ChevronDownIcon, ChevronUpIcon } from '@/ui/icons'
const props = defineProps<{ value?: string | number; header?: string; disabled?: boolean }>()
const collapse = inject<{ isOpen: (value: string | number) => boolean; toggle: (value: string | number) => void } | null>('m3-collapse', null)
</script>

<template>
  <div class="m3-collapse__panel">
    <button class="m3-collapse__trigger" type="button" :aria-expanded="collapse?.isOpen(value as string | number)" :disabled="disabled" @click="collapse?.toggle(value as string | number)">
      <slot name="header">{{ header }}</slot>
      <ChevronUpIcon v-if="collapse?.isOpen(value as string | number)" :size="16" />
      <ChevronDownIcon v-else :size="16" />
    </button>
    <div v-if="collapse?.isOpen(value as string | number)" class="m3-collapse__body"><slot /></div>
  </div>
</template>
