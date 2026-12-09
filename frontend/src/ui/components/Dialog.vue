<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { CloseIcon } from '@/ui/icons'
const props = withDefaults(defineProps<{
  visible?: boolean
  header?: string | boolean
  footer?: boolean | string
  width?: string | number
  placement?: 'center' | 'top' | 'bottom'
  closeBtn?: boolean
  closeOnOverlayClick?: boolean
  attach?: string
}>(), { visible: false, header: '', footer: undefined, width: 'min(560px, 92vw)', placement: 'center', closeBtn: true, closeOnOverlayClick: true })
const emit = defineEmits<{ 'update:visible': [visible: boolean]; close: [] }>()
const dialogWidth = computed(() => typeof props.width === 'number' ? `${props.width}px` : props.width)
function close(): void {
  emit('update:visible', false)
  emit('close')
}
function onOverlay(): void {
  if (props.closeOnOverlayClick) close()
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.visible) close()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="m3-scrim" :style="{ alignItems: placement === 'top' ? 'flex-start' : 'center' }" @click.self="onOverlay">
      <section class="m3-dialog" role="dialog" aria-modal="true" :style="{ width: dialogWidth }">
        <header v-if="header !== false || $slots.header" class="m3-dialog__header">
          <div class="m3-dialog__title"><slot name="header">{{ header }}</slot></div>
          <button v-if="closeBtn" class="m3-dialog__close" type="button" aria-label="关闭" @click="close"><CloseIcon :size="20" /></button>
        </header>
        <div class="m3-dialog__body"><slot /></div>
        <footer v-if="footer !== false && $slots.footer" class="m3-dialog__footer"><slot name="footer" /></footer>
      </section>
    </div>
  </Teleport>
</template>
