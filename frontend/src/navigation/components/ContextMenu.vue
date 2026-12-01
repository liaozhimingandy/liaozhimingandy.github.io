<script setup lang="ts">
/**
 * WeTab 风格右键上下文菜单：画布空白处与卡片分别给出不同操作。
 * 组件只负责展示与派发事件，位置边界裁剪由父组件或本组件计算。
 */
import { onBeforeUnmount, onMounted } from 'vue'
import type { NavCard } from '../types.ts'

const props = defineProps<{
  x: number
  y: number
  card: NavCard | null
}>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'edit', card: NavCard): void
  (e: 'duplicate', card: NavCard): void
  (e: 'remove', card: NavCard): void
  (e: 'add-to-dock', card: NavCard): void
  (e: 'add-link'): void
  (e: 'add-widget'): void
  (e: 'add-folder'): void
  (e: 'change-wallpaper'): void
  (e: 'download-wallpaper'): void
  (e: 'toggle-edit'): void
}>()

function onKey(e: KeyboardEvent): void { if (e.key === 'Escape') emit('close') }
function onPointerDown(e: PointerEvent): void {
  if (!(e.target as HTMLElement).closest('.wt-context')) emit('close')
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', onPointerDown, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('pointerdown', onPointerDown, true)
})

/** 菜单高度约 320px（空白菜单 7 项），做视口边界裁剪，避免右侧/底部溢出。 */
const style = () => ({
  left: `${Math.min(props.x, typeof window === 'undefined' ? props.x : window.innerWidth - 210)}px`,
  top: `${Math.min(props.y, typeof window === 'undefined' ? props.y : window.innerHeight - 330)}px`,
})

function run(fn: () => void): void { fn(); emit('close') }
</script>

<template>
  <div class="wt-context" :style="style()" @contextmenu.prevent>
    <template v-if="card">
      <button class="wt-context__item" @click="run(() => emit('edit', card!))">✎ 编辑卡片</button>
      <button class="wt-context__item" @click="run(() => emit('duplicate', card!))">⧉ 复制卡片</button>
      <button
        v-if="card.kind === 'link'"
        class="wt-context__item"
        @click="run(() => emit('add-to-dock', card!))"
      >⬇ 加入底部 Dock</button>
      <div class="wt-context__divider" />
      <button class="wt-context__item wt-context__item--danger" @click="run(() => emit('remove', card!))">🗑 删除卡片</button>
    </template>
    <template v-else>
      <button class="wt-context__item" @click="run(() => emit('add-link'))">🔗 添加网址卡片</button>
      <button class="wt-context__item" @click="run(() => emit('add-folder'))">📁 新建文件夹</button>
      <button class="wt-context__item" @click="run(() => emit('add-widget'))">🧩 打开组件市场</button>
      <div class="wt-context__divider" />
      <button class="wt-context__item" @click="run(() => emit('change-wallpaper'))">🖼 更换壁纸 / 主题</button>
      <button class="wt-context__item" @click="run(() => emit('download-wallpaper'))">⬇ 下载当前壁纸</button>
      <button class="wt-context__item" @click="run(() => emit('toggle-edit'))">✎ 进入 / 退出编辑</button>
    </template>
  </div>
</template>

<style scoped>
.wt-context {
  position: fixed; z-index: 200; min-width: 186px; padding: 6px;
  border-radius: 14px; border: 1px solid rgba(255, 255, 255, 0.75);
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(22px) saturate(160%); -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.22);
  color: #1f2329;
}
.wt-context__item {
  display: block; width: 100%; text-align: left; border: 0; border-radius: 9px;
  background: transparent; color: inherit; padding: 8px 10px; cursor: pointer; font-size: 12.5px;
}
.wt-context__item:hover { background: rgba(2, 122, 255, 0.1); color: #006ae0; }
.wt-context__item--danger:hover { background: rgba(227, 77, 89, 0.1); color: #e34d59; }
.wt-context__divider { height: 1px; background: rgba(120, 130, 145, 0.2); margin: 4px 6px; }
:global(.nav-page--dark) .wt-context {
  background: rgba(24, 29, 38, 0.9); border-color: rgba(255, 255, 255, 0.14); color: #e5e7eb;
}
:global(.nav-page--dark) .wt-context__item:hover { background: rgba(255, 255, 255, 0.1); color: #93c5fd; }
</style>
