<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useSlots, watch } from 'vue'
const props = withDefaults(defineProps<{
  visible?: boolean
  trigger?: 'click' | 'hover'
  placement?: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right' | 'center'
  showArrow?: boolean
  overlayInnerClassName?: string
  disabled?: boolean
}>(), { visible: false, trigger: 'click', placement: 'bottom-left', showArrow: false })
const emit = defineEmits<{ 'update:visible': [visible: boolean] }>()
const slots = useSlots()
const hasContent = computed(() => Boolean(slots.content))
const host = ref<HTMLElement | null>(null)
const open = ref(props.visible)
function setOpen(value: boolean): void {
  if (open.value === value) return
  open.value = value
  emit('update:visible', value)
}
function toggle(): void {
  if (props.disabled) return
  setOpen(!open.value)
}
function onDocument(event: MouseEvent): void {
  if (!host.value?.contains(event.target as Node)) setOpen(false)
}
watch(() => props.visible, (value) => { open.value = value })
onMounted(() => document.addEventListener('click', onDocument))
onBeforeUnmount(() => document.removeEventListener('click', onDocument))
</script>

<template>
  <span ref="host" class="m3-popover-host">
    <span @click="trigger === 'click' && toggle()"><slot name="trigger"><slot /></slot></span>
    <div v-if="open" class="m3-popover" :class="[`m3-popover--${placement.replace('bottom-', '')}`, overlayInnerClassName]" role="dialog">
      <slot v-if="hasContent" name="content" />
    </div>
  </span>
</template>
