<script setup lang="ts">
/**
 * 下班 / 休息倒计时组件（对标 itab 同款卡片，支持全量自配置）：
 *  - 状态机：上班前 / 工作中 / 休息（下班后与非工作日）
 *  - 大号 HH:MM:SS 秒级倒计时，休息态文案改为「休息时间，距离上班」
 *  - 底部统计块：发薪 / 周五 / 下一个节日 / 今天赚了 / 今年已过，均可在编辑器开关
 *  - 视觉：工作日、上下班时间、背景色/图、字体颜色、字体族均可配置
 *  - 右侧吉祥物插画（内联 SVG）
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { NavCard, OffworkCardData } from '../../types.ts'
import { buildOffworkStats, formatCountdown, resolveOffworkStatus } from '../../offwork.ts'

const props = defineProps<{ card: NavCard }>()
const data = computed(() => (props.card.data ?? {}) as OffworkCardData)

const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => { now.value = new Date() }, 1000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

const status = computed(() => resolveOffworkStatus(now.value, data.value))
const countdown = computed(() => formatCountdown(status.value.target.getTime() - now.value.getTime()))
const stats = computed(() => buildOffworkStats(now.value, data.value))

/** 自定义视觉：背景 / 文字颜色 / 字体族，未配置时走 CSS 默认与暗色主题。 */
const rootStyle = computed<Record<string, string>>(() => {
  const d = data.value
  const style: Record<string, string> = {}
  if (d.bgImage) {
    style.backgroundImage = `url("${d.bgImage}")`
    style.backgroundSize = 'cover'
    style.backgroundPosition = 'center'
  } else if (d.bgColor) {
    style.background = d.bgColor
  }
  if (d.textColor) {
    style['--ow-text'] = d.textColor
    style['--ow-sub'] = d.textColor
  }
  if (d.fontFamily) style.fontFamily = d.fontFamily
  return style
})
</script>

<template>
  <div class="w-offwork" :style="rootStyle">
    <div class="offwork-main">
      <div class="offwork-label">
        {{ status.label }}<span v-if="status.phase === 'rest'">，距离上班</span>
      </div>
      <div class="offwork-clock">{{ countdown }}</div>
      <div v-if="stats.length" class="offwork-stats">
        <div v-for="s in stats" :key="s.key" class="offwork-chip" :class="{ 'offwork-chip--money': s.money }">
          <span class="chip-label">{{ s.label }}</span>
          <span class="chip-value">{{ s.value }}<i>{{ s.unit }}</i></span>
        </div>
      </div>
    </div>
    <!-- 吉祥物：举牌小仓鼠 -->
    <svg class="offwork-mascot" viewBox="0 0 64 64" aria-hidden="true">
      <!-- 身体 -->
      <ellipse cx="34" cy="40" rx="16" ry="15" fill="#f6c445" />
      <ellipse cx="34" cy="46" rx="11" ry="8" fill="#fbe6b2" />
      <!-- 耳朵 -->
      <circle cx="23" cy="22" r="7" fill="#f6c445" />
      <circle cx="45" cy="22" r="7" fill="#f6c445" />
      <circle cx="23" cy="22" r="3.4" fill="#e8a0b4" />
      <circle cx="45" cy="22" r="3.4" fill="#e8a0b4" />
      <!-- 脸 -->
      <circle cx="28" cy="32" r="2.1" fill="#3d2e1f" />
      <circle cx="40" cy="32" r="2.1" fill="#3d2e1f" />
      <ellipse cx="34" cy="36" rx="2.6" ry="1.9" fill="#3d2e1f" />
      <path d="M30 39 Q34 43 38 39" stroke="#3d2e1f" stroke-width="1.4" fill="none" stroke-linecap="round" />
      <!-- 腮红 -->
      <ellipse cx="24" cy="36" rx="2.6" ry="1.6" fill="#f4a7b9" opacity="0.75" />
      <ellipse cx="44" cy="36" rx="2.6" ry="1.6" fill="#f4a7b9" opacity="0.75" />
      <!-- 小手举牌 -->
      <rect x="46" y="30" width="15" height="11" rx="2.5" fill="#fff" stroke="#d8d8d8" />
      <text x="53.5" y="38.6" text-anchor="middle" font-size="7.5" fill="#e34d59" font-weight="700">GO</text>
      <circle cx="52" cy="45" r="2.6" fill="#e8a04c" />
      <circle cx="40" cy="47" r="2.6" fill="#e8a04c" />
    </svg>
  </div>
</template>

<style scoped>
.w-offwork {
  --ow-text: #2b2317;
  --ow-sub: #8a7a5c;
  --ow-chip: rgba(255, 255, 255, 0.85);
  height: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  background: linear-gradient(135deg, #fffdf7, #fff6e3);
  border-radius: inherit;
  overflow: hidden;
}
.offwork-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.offwork-label { font-size: 11.5px; color: var(--ow-sub); white-space: nowrap; }
.offwork-label span { color: #0a8756; font-weight: 600; }
.offwork-clock {
  font-size: 30px;
  font-weight: 800;
  line-height: 1.1;
  color: var(--ow-text);
  font-variant-numeric: tabular-nums;
  letter-spacing: 1px;
  white-space: nowrap;
}
.offwork-stats { display: flex; gap: 6px; margin-top: 2px; min-width: 0; }
.offwork-chip {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  background: var(--ow-chip);
  border-radius: 7px;
  padding: 4px 2px;
  box-shadow: 0 1px 4px rgba(120, 90, 20, 0.10);
}
.chip-label { font-size: 10px; color: var(--ow-sub); white-space: nowrap; }
.chip-value {
  font-size: 13px; font-weight: 700; color: var(--ow-text);
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
.chip-value i { font-style: normal; font-size: 9.5px; font-weight: 500; color: var(--ow-sub); margin-left: 1px; }
/* 金额块数值位数多（如 954.65¥）：占宽略大、字号略缩，避免挤压其他块 */
.offwork-chip--money { flex: 1.35; }
.offwork-chip--money .chip-value { font-size: 11.5px; letter-spacing: 0; }
.offwork-mascot { width: 74px; flex: none; align-self: flex-end; margin-right: 2px; }
/* 暗色模式：底色压暗、文字提亮（自定义颜色以内联 CSS 变量为准，可覆盖） */
.nav-page--dark .w-offwork {
  --ow-text: #f4ecd8;
  --ow-sub: #c9b98a;
  --ow-chip: rgba(255, 255, 255, 0.10);
  background: linear-gradient(135deg, #3a3223, #4a3d24);
}
</style>
