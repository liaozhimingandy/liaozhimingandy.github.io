<script setup lang="ts">
/** AI 工具快捷入口：纯链接跳转，网页端可行替代插件式 AI 侧边栏。 */
import type { NavCard } from '../../types.ts'

defineProps<{ card: NavCard }>()

const tools = [
  { label: 'AI 写作', icon: '✍️', url: 'https://www.wps.cn/ai', color: '#e8484d' },
  { label: 'PPT 模板', icon: '📊', url: 'https://www.canva.cn/', color: '#00c4cc' },
  { label: '思维导图', icon: '🧠', url: 'https://naotu.baidu.com/', color: '#4e6ef2' },
  { label: 'PDF 工具', icon: '📄', url: 'https://smallpdf.com/cn', color: '#e34d59' },
]

function open(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="w-ai">
    <div class="ai-head">🤖 AI 工具箱</div>
    <div class="ai-grid">
      <button v-for="tool in tools" :key="tool.label" class="ai-item" :title="tool.label" @click.stop="open(tool.url)">
        <span class="ai-icon" :style="{ background: tool.color }">{{ tool.icon }}</span>
        <span class="ai-label">{{ tool.label }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.w-ai { height: 100%; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; }
.ai-head { font-size: 12px; color: var(--nav-text-2); }
.ai-grid { flex: 1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px; }
.ai-item {
  display: flex; align-items: center; justify-content: center; gap: 5px;
  border: 1px solid rgba(255, 255, 255, 0.4); border-radius: 10px;
  background: rgba(255, 255, 255, 0.22); cursor: pointer; font-size: 11px; color: var(--nav-text);
}
.ai-item:hover { background: rgba(255, 255, 255, 0.42); }
.ai-icon { width: 22px; height: 22px; border-radius: 7px; display: flex; align-items: center; justify-content: center; font-size: 12px; }
.ai-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
