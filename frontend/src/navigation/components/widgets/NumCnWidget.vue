<script setup lang="ts">
/**
 * 数字大写转换（对标「数字大写转换」工具卡）：输入金额数字，
 * 实时输出人民币中文大写（12 → 壹拾贰圆整），一键复制。
 * 布局：上 = 大写结果大字 + 复制按钮，下 = 底线输入框；黑底白字金点缀。
 * medium 卡较小 → 右上角最大化按钮打开大弹窗（t-dialog 92vw）完整展示。
 */
import { computed, ref } from 'vue'
import { CheckIcon, CopyIcon, Fullscreen2Icon } from 'tdesign-icons-vue-next'
import { rmbUpper } from '../../rmbUpper.ts'
import type { NavCard, NumCnCardData } from '../../types.ts'
import NumCnLarge from './NumCnLarge.vue'

const props = defineProps<{ card: NavCard }>()
const emit = defineEmits<{ (e: 'update-data', data: NumCnCardData): void }>()

const data = computed(() => (props.card.data ?? {}) as NumCnCardData)
/** 输入金额（本地即时编辑，防抖不必要 —— 转换是纯同步轻计算）。 */
const input = ref(data.value.input ?? '')

/** 大弹窗（最大化）：medium 卡显示不全，放大到 92vw 完整展示。 */
const zoomed = ref(false)

const upper = computed(() => rmbUpper(input.value))
/** 输入非法/为空时的占位提示。 */
const placeholder = computed(() => (input.value.trim() && !upper.value ? '请输入有效金额' : '输入金额，实时转换'))

const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | null = null
async function copy(): Promise<void> {
  if (!upper.value) return
  try {
    await navigator.clipboard.writeText(upper.value)
    copied.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 1200)
  } catch { /* 剪贴板不可用时静默 */ }
}

/** 持久化输入内容（刷新后回显上次金额）。 */
function persist(): void {
  emit('update-data', { input: input.value })
}
</script>

<template>
  <div class="w-numcn">
    <button class="numcn-zoom" title="最大化" @click.stop="zoomed = true">
      <Fullscreen2Icon size="13px" />
    </button>
    <div class="numcn-out" :class="{ 'numcn-out--empty': !upper }">
      <span class="numcn-text" :title="upper">{{ upper || '壹拾贰圆整' }}</span>
      <button
        v-if="upper"
        class="numcn-copy" :class="{ 'numcn-copy--ok': copied }"
        :title="copied ? '已复制' : '复制大写结果'"
        @click.stop="copy"
      >
        <CheckIcon v-if="copied" size="14px" />
        <CopyIcon v-else size="14px" />
      </button>
    </div>
    <div class="numcn-in">
      <input
        v-model="input"
        class="numcn-input"
        type="text" inputmode="decimal"
        maxlength="16"
        placeholder="输入金额（如 12）"
        @input="persist"
      />
      <span class="numcn-hint">{{ placeholder }}</span>
    </div>

    <!-- 最大化弹窗：medium 卡显示不全，放大到 92vw 完整展示（与卡片输入实时同步）。
         必须 attach="body"：组件内卡片容器带 transform/overflow:hidden，会把弹窗的
         fixed 定位困在卡片坐标里，导致弹窗贴着卡片错乱挤出而不居中。 -->
    <t-dialog v-model:visible="zoomed" attach="body" :close-btn="false" :footer="false" width="min(720px, 92vw)" class="numcn-dialog">
      <NumCnLarge v-model="input" @update:model-value="persist" />
    </t-dialog>
  </div>
</template>

<style scoped>
.w-numcn {
  height: 100%; box-sizing: border-box;
  display: flex; flex-direction: column; justify-content: center; gap: 6px;
  background: #1b1c21; border-radius: inherit; overflow: hidden;
  padding: 8px 12px; cursor: default; user-select: none;
}
/* 右上角最大化按钮：hover 浮现，打开大弹窗完整展示 */
.numcn-zoom {
  position: absolute; top: 6px; right: 6px; z-index: 2;
  width: 20px; height: 20px; border: 0; border-radius: 6px; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  background: rgba(255, 255, 255, 0.1); color: rgba(255, 255, 255, 0.85);
  opacity: 0; transition: opacity 0.15s ease, background 0.15s ease;
}
.w-numcn:hover .numcn-zoom { opacity: 1; }
.numcn-zoom:hover { background: rgba(255, 255, 255, 0.22); }
/* 上：大写结果 + 复制 */
.numcn-out {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 26px; position: relative;
}
.numcn-text {
  font-size: 17px; font-weight: 700; color: #f2f3f5; letter-spacing: 0.06em;
  max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.numcn-out--empty .numcn-text { color: rgba(255, 255, 255, 0.28); font-weight: 500; }
.numcn-copy {
  flex: none; width: 22px; height: 22px; border: 0; border-radius: 6px; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  background: rgba(255, 255, 255, 0.1); color: rgba(255, 255, 255, 0.85);
  opacity: 0; transition: opacity 0.15s ease, background 0.15s ease;
}
.w-numcn:hover .numcn-copy, .numcn-copy--ok { opacity: 1; }
.numcn-copy:hover { background: rgba(255, 255, 255, 0.22); }
.numcn-copy--ok { color: #4ade80; }
/* 下：底线输入框（对标参考图的黄色底线样式，白底卡内弱化为亮色细线） */
.numcn-in { display: flex; flex-direction: column; align-items: center; gap: 1px; }
.numcn-input {
  width: 72%; box-sizing: border-box; border: 0; outline: 0; background: transparent;
  border-bottom: 1.5px solid rgba(240, 185, 55, 0.75);
  text-align: center; font-size: 15px; font-weight: 600; color: #fff;
  padding: 1px 4px 2px; font-variant-numeric: tabular-nums;
}
.numcn-input::placeholder { color: rgba(255, 255, 255, 0.3); font-weight: 400; font-size: 12px; }
.numcn-input:focus { border-bottom-color: #f0b937; }
.numcn-hint {
  font-size: 10px; color: rgba(255, 255, 255, 0.35); line-height: 1.4;
  max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
</style>
