<script setup lang="ts">
/**
 * 窗口控制三圆点（用户指定顺序：黄=最小化 / 绿=放大 / 红=关闭）：
 *  - 黄 = 最小化（父级收起并在角落显示还原胶囊），绿 = 放大 / 还原，红 = 关闭；
 *  - 符号默认隐藏，hover 整组时显现（对齐 macOS 真实交互）。
 */
defineProps<{ /** 绿点当前是否处于「已放大」态（用于提示） */ zoomed?: boolean }>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'minimize'): void
  (e: 'zoom'): void
}>()
</script>

<template>
  <div class="mac-lights">
    <button type="button" class="mac-light mac-light--min" aria-label="最小化设置窗口" title="最小化" @click="emit('minimize')"><span>—</span></button>
    <button type="button" class="mac-light mac-light--zoom" :aria-label="zoomed ? '还原设置窗口' : '放大设置窗口'" :title="zoomed ? '还原' : '放大'" @click="emit('zoom')">
      <span>{{ zoomed ? '−' : '⤢' }}</span>
    </button>
    <button type="button" class="mac-light mac-light--close" aria-label="关闭设置窗口" title="关闭" @click="emit('close')"><span>✕</span></button>
  </div>
</template>

<style scoped>
.mac-lights { display: inline-flex; align-items: center; gap: 8px; }
.mac-light {
  width: 13px; height: 13px; border-radius: 50%; border: 0; padding: 0; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  box-shadow: inset 0 0 1px rgba(0, 0, 0, 0.18);
}
.mac-light span {
  font-size: 9px; line-height: 1; font-weight: 800; opacity: 0; transition: opacity 0.12s ease;
  color: rgba(0, 0, 0, 0.62); pointer-events: none;
}
.mac-lights:hover .mac-light span { opacity: 1; }
.mac-light--close { background: #ff5f57; }
.mac-light--close:hover { background: #ff7268; }
.mac-light--min { background: #febc2e; }
.mac-light--min:hover { background: #ffc94f; }
.mac-light--zoom { background: #28c840; }
.mac-light--zoom:hover { background: #3bd44f; }
</style>
