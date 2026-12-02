<script setup lang="ts">
/**
 * 全屏时钟（对标 itab「时钟」卡片）：FlipClock.js 翻页数字 HH:mm:ss + 日期行；
 * 右上角全屏按钮 / F11 一键全屏当屏保 —— 全屏态铺满整屏、字号随视口缩放，
 * Esc 或再按 F11 退出（fullscreenchange 双向同步）。
 *
 * 翻页效果由 FlipClock.js（TypeScript 重写版，框架无关）驱动：
 * - face: clock({ format: 'HH:mm:ss' }) 24 小时制，秒位每秒翻页；
 * - 主题 CSS 走静态 import（flipclock/themes/flipclock），字号用容器查询单位
 *   （cqw/cqh）随卡片/全屏容器自适应，普通卡片与屏保态共用同一公式；
 * - 组件卸载时 unmount + stop 清理由 solid 渲染的 DOM 与计时器。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { FullscreenIcon } from 'tdesign-icons-vue-next'
import { clock, flipClock, theme, type Clock, type FlipClock as FlipClockInstance } from 'flipclock'
import 'flipclock/themes/flipclock'
import type { NavCard } from '../../types.ts'

defineProps<{ card: NavCard }>()

const now = ref(new Date())
/** FlipClock 翻页钟实例（挂载在 clockHostRef 上，自驱动秒级翻页）。 */
let flip: FlipClockInstance<Clock> | null = null
const clockHostRef = ref<HTMLElement | null>(null)
/** 日期行低频刷新（翻页数字由 FlipClock 自驱动，这里只驱动日期文本）。 */
let dateTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  try {
    if (clockHostRef.value) {
      flip = flipClock({
        parent: clockHostRef.value,
        face: clock({ format: 'HH:mm:ss' }),
        theme: theme({ dividers: ':' }),
        timer: 1000,
        autoStart: true,
      })
    }
  } catch (e) {
    console.warn('[bigclock] FlipClock 初始化失败，回退纯文本时间', e)
    flip = null
  }
  dateTimer = setInterval(() => { now.value = new Date() }, 1000)
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('fullscreenchange', onFsChange)
})
onBeforeUnmount(() => {
  try {
    flip?.stop()
    flip?.unmount()
  } catch { /* 忽略销毁异常 */ }
  flip = null
  if (dateTimer) clearInterval(dateTimer)
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('fullscreenchange', onFsChange)
  if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* 忽略退出失败 */ })
})

const pad = (n: number): string => String(n).padStart(2, '0')
/** FlipClock 初始化失败时的纯文本回退显示。 */
const fallbackTime = computed(() => `${pad(now.value.getHours())}:${pad(now.value.getMinutes())}:${pad(now.value.getSeconds())}`)
/** itab 同款日期行：12/01 周二 */
const dateText = computed(() => {
  const d = now.value
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${week}`
})

/* ---------- 全屏（屏保） ---------- */
const rootRef = ref<HTMLElement | null>(null)
const isFull = ref(false)

function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => { /* 忽略 */ })
  } else {
    rootRef.value?.requestFullscreen?.().catch(() => { /* 拒绝全屏静默忽略 */ })
  }
}
/** F11 一键全屏（拦截浏览器默认全屏，对齐 itab 屏保交互）。 */
function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'F11') {
    e.preventDefault()
    toggleFullscreen()
  }
}
/** 用户 Esc 退出全屏时同步状态。 */
function onFsChange(): void {
  isFull.value = document.fullscreenElement === rootRef.value
}
</script>

<template>
  <div ref="rootRef" class="w-bigclock" :class="{ 'w-bigclock--full': isFull }" @dblclick="toggleFullscreen">
    <button class="bigclock-fs" :title="isFull ? '退出全屏（F11）' : '全屏当屏保（F11）'" @click.stop="toggleFullscreen">
      <FullscreenIcon size="14px" />
    </button>
    <!-- FlipClock 翻页钟：无 scoped 属性的 solid DOM，样式见下方全局块 -->
    <div ref="clockHostRef" class="bigclock-flip"></div>
    <div v-if="!flip" class="bigclock-time">{{ fallbackTime }}</div>
    <div class="bigclock-date">{{ dateText }}</div>
  </div>
</template>

<style scoped>
.w-bigclock {
  position: relative; height: 100%; box-sizing: border-box;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  background: #17181c; border-radius: inherit; overflow: hidden;
  cursor: pointer; user-select: none;
  /* 容器查询：.bigclock-flip 内的翻页钟字号用 cqw/cqh 随本元素自适应（卡片/全屏共用） */
  container-type: size;
}
/* 全屏态：铺满整屏（字号随视口缩放由 cqw/cqh 自动完成，屏保效果） */
.w-bigclock--full { border-radius: 0; }
.bigclock-flip { display: flex; align-items: center; justify-content: center; width: 100%; }
.bigclock-time {
  font-size: 34px; font-weight: 700; line-height: 1.1; color: #fff;
  font-variant-numeric: tabular-nums; letter-spacing: 0.02em;
}
.bigclock-date { font-size: 13px; color: rgba(255, 255, 255, 0.78); font-variant-numeric: tabular-nums; }
/* 全屏按钮：hover 浮现；全屏态右上角常驻可点 */
.bigclock-fs {
  position: absolute; top: 8px; right: 8px; z-index: 2;
  width: 24px; height: 24px; border: 0; border-radius: 7px; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  background: rgba(255, 255, 255, 0.12); color: rgba(255, 255, 255, 0.85);
  opacity: 0; transition: opacity 0.15s ease, background 0.15s ease;
}
.w-bigclock:hover .bigclock-fs, .w-bigclock--full .bigclock-fs { opacity: 1; }
.bigclock-fs:hover { background: rgba(255, 255, 255, 0.24); }

/* 全屏态日期行：按视口缩放 */
.w-bigclock--full .bigclock-date { font-size: min(5.5vw, 8vh); color: rgba(255, 255, 255, 0.85); }
.w-bigclock--full .bigclock-fs { width: 44px; height: 44px; border-radius: 12px; }
</style>

<style>
/* FlipClock 的 DOM 由 solid 渲染，不带 Vue scoped 属性 —— 用 .w-bigclock 作用域限定的全局块。
   字号公式：HH:mm:ss 共 6 卡 + 2 分隔符 ≈ 8em 宽，11cqw 保证不横向溢出；
   全屏铺满视口时 cqw/cqh 自动等于视口百分比，屏保态无需单独断点。 */
.w-bigclock .flip-clock {
  font-size: min(11cqw, 34cqh);
  font-family: "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif;
  /* width:100% 的 inline-flex 默认 flex-start 靠左聚合，显式水平居中 */
  justify-content: center;
}
/* 黑底适配：默认分隔符 #333 会被黑底吞掉，提亮；卡片底与数字微调对齐卡片主题 */
.w-bigclock .flip-clock .flip-clock-divider { color: rgba(255, 255, 255, 0.75); }
.w-bigclock .flip-clock .flip-clock-card-item-inner .top,
.w-bigclock .flip-clock .flip-clock-card-item-inner .bottom { background: #2a2b31; }
.w-bigclock .flip-clock .flip-clock-card { color: #eceef2; }
.w-bigclock--full .flip-clock { font-size: min(11cqw, 34cqh); }
</style>
