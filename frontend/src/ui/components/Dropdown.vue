<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
type DropdownOption = { content?: string; value?: string | number; divider?: boolean; prefixIcon?: () => unknown; disabled?: boolean }
const props = withDefaults(defineProps<{
  options?: DropdownOption[]
  trigger?: 'click' | 'hover'
  disabled?: boolean
}>(), { options: () => [], trigger: 'click', disabled: false })
const emit = defineEmits<{ click: [item: DropdownOption] }>()
const open = ref(false)
const host = ref<HTMLElement | null>(null)
function toggle(): void {
  if (props.disabled) return
  open.value = !open.value
}
function choose(item: DropdownOption): void {
  if (item.disabled) return
  emit('click', item)
  open.value = false
}
function onDocument(event: MouseEvent): void {
  if (!host.value?.contains(event.target as Node)) open.value = false
}
onMounted(() => document.addEventListener('click', onDocument))
onBeforeUnmount(() => document.removeEventListener('click', onDocument))
</script>

<template>
  <span ref="host" class="m3-popover-host" @mouseenter="trigger === 'hover' && !disabled && (open = true)" @mouseleave="trigger === 'hover' && (open = false)">
    <span @click="trigger === 'click' && toggle()"><slot /></span>
    <div v-if="open" class="m3-popover" role="menu">
      <template v-for="(item, index) in options" :key="index">
        <hr v-if="item.divider" class="m3-divider" />
        <button class="m3-menu-item" type="button" role="menuitem" :disabled="item.disabled" @click="choose(item)">
          <component :is="item.prefixIcon" v-if="item.prefixIcon" />
          <span>{{ item.content ?? item.value }}</span>
        </button>
      </template>
      <slot name="options" />
    </div>
  </span>
</template>

