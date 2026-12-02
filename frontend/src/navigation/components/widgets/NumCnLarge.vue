<script setup lang="ts">
/**
 * 数字大写转换 · 大弹窗版（medium 卡最大化后的完整界面）。
 * 布局对齐参考工具图：顶部大写结果居中大字 + 复制按钮，底部底线输入框。
 * 输入状态由父组件（卡片）持有，弹窗与卡片实时同步。
 */
import { computed, ref, watch } from 'vue'
import { CheckIcon, CopyIcon } from 'tdesign-icons-vue-next'
import { rmbUpper } from '../../rmbUpper.ts'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

const value = computed({
  get: () => props.modelValue,
  set: (v: string) => emit('update:modelValue', v),
})

const upper = computed(() => rmbUpper(value.value))
const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | null = null
watch(upper, () => { copied.value = false })

async function copy(): Promise<void> {
  if (!upper.value) return
  try {
    await navigator.clipboard.writeText(upper.value)
    copied.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 1200)
  } catch { /* 剪贴板不可用时静默 */ }
}
</script>

<template>
  <div class="numcn-large">
    <div class="nl-badge">数字大写转换</div>
    <div class="nl-out" :class="{ 'nl-out--empty': !upper }">
      {{ upper || '在下方输入金额，实时转换' }}
    </div>
    <button class="nl-copy" :class="{ 'nl-copy--ok': copied }" :disabled="!upper" :title="copied ? '已复制' : '复制大写结果'" @click="copy">
      <CheckIcon v-if="copied" size="16px" />
      <CopyIcon v-else size="16px" />
      <span>{{ copied ? '已复制' : '复制结果' }}</span>
    </button>
    <div class="nl-in">
      <input
        v-model="value"
        class="nl-input"
        type="text" inputmode="decimal"
        maxlength="16"
        placeholder="输入金额（如 12 / 12.34 / 1,234.56）"
      />
    </div>
    <div class="nl-tip">支持整数与小数（最多两位角分），自动四舍五入 · 人民币大写规则</div>
  </div>
</template>

<style scoped>
.numcn-large {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 22px; padding: 28px 24px 18px; min-height: 320px;
  background: #1b1c21; border-radius: 10px; user-select: none;
}
.nl-badge {
  font-size: 14px; font-weight: 700; color: #1b1c21; letter-spacing: 0.12em;
  background: #f0b937; border-radius: 6px; padding: 6px 18px;
}
.nl-out {
  font-size: min(6vw, 44px); font-weight: 800; color: #f2f3f5; letter-spacing: 0.08em;
  text-align: center; line-height: 1.3; min-height: 58px;
  font-variant-numeric: tabular-nums;
  max-width: 100%; overflow-wrap: anywhere;
}
.nl-out--empty { color: rgba(255, 255, 255, 0.3); font-weight: 500; font-size: min(4vw, 26px); }
.nl-copy {
  display: flex; align-items: center; gap: 6px;
  border: 0; border-radius: 8px; cursor: pointer; padding: 8px 18px;
  background: rgba(255, 255, 255, 0.1); color: rgba(255, 255, 255, 0.9);
  font-size: 13px; font-weight: 600;
  transition: background 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}
.nl-copy:hover:not(:disabled) { background: rgba(255, 255, 255, 0.2); }
.nl-copy:disabled { opacity: 0.35; cursor: default; }
.nl-copy--ok { color: #4ade80; }
.nl-in { width: min(420px, 86%); }
.nl-input {
  width: 100%; box-sizing: border-box; border: 0; outline: 0; background: transparent;
  border-bottom: 2px solid rgba(240, 185, 55, 0.75);
  text-align: center; font-size: 26px; font-weight: 700; color: #fff;
  padding: 4px 8px 6px; font-variant-numeric: tabular-nums;
}
.nl-input::placeholder { color: rgba(255, 255, 255, 0.28); font-weight: 400; font-size: 14px; }
.nl-input:focus { border-bottom-color: #f0b937; }
.nl-tip { font-size: 11px; color: rgba(255, 255, 255, 0.35); }
</style>
