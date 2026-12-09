<script setup lang="ts">
import { inject } from 'vue'
const props = defineProps<{ value?: string | number; disabled?: boolean }>()
const menu = inject<{ value?: string | number; select: (v: string | number) => void } | null>('m3-menu', null)
function choose(): void {
  if (props.disabled) return
  menu?.select(props.value as string | number)
}
</script>

<template>
  <button
    class="m3-menu-item"
    type="button"
    role="menuitem"
    :aria-current="menu?.value === value"
    :disabled="disabled"
    @click="choose"
  >
    <slot name="title"><slot /></slot>
  </button>
</template>
