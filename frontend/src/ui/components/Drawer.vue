<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { CloseIcon } from '@/ui/icons'
const props = withDefaults(defineProps<{
  visible?: boolean
  header?: string | boolean
  footer?: boolean | string
  size?: string | number
  width?: string | number
  closeBtn?: boolean
  closeOnOverlayClick?: boolean
  placement?: 'right' | 'left'
}>(), { visible: false, header: '', closeBtn: true, closeOnOverlayClick: true, placement: 'right' })
const emit = defineEmits<{ 'update:visible': [visible: boolean]; close: [] }>()
const drawerWidth = computed(() => {
  const raw = props.size ?? props.width ?? '460px'
  return typeof raw === 'number' ? `${raw}px` : raw
})
function close(): void {
  emit('update:visible', false)
  emit('close')
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.visible) close()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="m3-scrim m3-drawer-scrim" @click.self="closeOnOverlayClick && close()">
      <aside class="m3-drawer" :style="{ width: drawerWidth, marginLeft: placement === 'left' ? 0 : 'auto', marginRight: placement === 'left' ? 'auto' : 0 }" role="dialog" aria-modal="true">
        <header class="m3-drawer__header">
          <div class="m3-dialog__title"><slot name="header">{{ header }}</slot></div>
          <button v-if="closeBtn" class="m3-dialog__close" type="button" aria-label="关闭" @click="close"><CloseIcon :size="20" /></button>
        </header>
        <div class="m3-drawer__body"><slot /></div>
        <footer v-if="footer !== false && $slots.footer" class="m3-dialog__footer"><slot name="footer" /></footer>
      </aside>
    </div>
  </Teleport>
</template>
