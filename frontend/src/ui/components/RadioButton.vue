<script setup lang="ts">
import { inject } from 'vue'
const props = defineProps<{ value?: string | number; disabled?: boolean }>()
const group = inject<{ value: string | number | undefined; select: (v: string | number) => void } | null>('m3-radio', null)
</script>

<template>
  <button
    class="m3-radio"
    type="button"
    role="radio"
    :aria-checked="group?.value === value"
    :disabled="disabled"
    @click="group?.select(value as string | number)"
  >
    <slot />
  </button>
</template>
