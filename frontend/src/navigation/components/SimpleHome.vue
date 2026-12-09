<script setup lang="ts">
/**
 * 简洁模式首页（参考用户提供的简洁布局截图）：
 *  - 全屏壁纸之上一枚居中时钟（不含秒）+ 搜索框；
 *  - 页面底部居中一行每日一言（hitokoto 接口，失败降级内置语录）；
 *  - 不渲染卡片画布 / Dock / 编辑面板，右上角按钮悬停才显现，避免破坏极简观感。
 * 纯 Web 实现，不依赖任何浏览器扩展 API。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { DashboardIcon, SettingIcon } from 'tdesign-icons-vue-next'
import SearchBar from './SearchBar.vue'
import PageClock from './PageClock.vue'
import { dailyQuote, fallbackQuote, type DailyQuote } from '../quote.ts'
import { buildSearchUrl } from '../search.ts'
import type { SearchEngineId } from '../types.ts'

const props = defineProps<{ engine: SearchEngineId }>()
const emit = defineEmits<{
  (e: 'search', query: string): void
  (e: 'update:engine', value: SearchEngineId): void
  (e: 'switch-layout'): void
  (e: 'open-settings'): void
}>()

const quote = ref<DailyQuote>(fallbackQuote())
const quoteReady = ref(false)
let loaded = false

onMounted(async () => {
  if (loaded) return
  loaded = true
  const result = await dailyQuote()
  quote.value = result
  quoteReady.value = true
})
onBeforeUnmount(() => { loaded = false })

async function nextQuote(): Promise<void> {
  quoteReady.value = false
  quote.value = await dailyQuote(true)
  quoteReady.value = true
}

function onSearch(query: string): void {
  const url = buildSearchUrl(props.engine, query)
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="simple-home">
    <!-- 右上角最小工具条：悬停显现，不破坏极简观感 -->
    <div class="simple-tools">
      <button type="button" aria-label="切换到完整模式" title="切换完整模式" @click="emit('switch-layout')"><DashboardIcon size="16px" /></button>
      <button type="button" aria-label="打开设置" title="设置" @click="emit('open-settings')"><SettingIcon size="16px" /></button>
    </div>

    <div class="simple-center">
      <PageClock class="simple-clock" :show-seconds="false" :offset-top="0" :size="72" />
      <div class="simple-search">
        <SearchBar :engine="engine" @update:engine="emit('update:engine', $event)" @search="onSearch" />
      </div>
    </div>

    <footer class="simple-quote" title="点击换一句" @click="nextQuote">
      <span :class="{ 'quote-fade': quoteReady }">「 {{ quote.text }} 」</span>
    </footer>
  </div>
</template>

<style scoped>
.simple-home {
  position: relative; z-index: 2; min-height: 100vh;
  display: flex; flex-direction: column; align-items: center;
}

/* 悬停显现的工具条：M3 surfaceContainerHigh，平时透明，靠近右上角才亮起 */
.simple-tools {
  position: fixed; top: 14px; right: 18px; z-index: 40;
  display: flex; gap: 2px; padding: 4px;
  border-radius: var(--nav-shape-lg); opacity: 0;
  transition: opacity var(--md-sys-motion-standard);
  background: var(--nav-surface-high); border: 1px solid var(--nav-outline);
  box-shadow: var(--nav-elevation-1);
  backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
}
.simple-tools:hover, .simple-tools:focus-within { opacity: 1; }
.simple-tools button {
  width: 40px; height: 40px; padding: 0; border: 0; border-radius: var(--nav-shape-full); cursor: pointer;
  background: transparent; color: var(--nav-text-2);
  display: flex; align-items: center; justify-content: center;
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.simple-tools button:hover { background: var(--nav-state-hover); color: var(--nav-text); }
.simple-tools button:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }

/* 垂直居中以搜索框为基准：搜索框锚定视口正中，时钟固定在其上方一段距离 */
.simple-center {
  position: absolute; inset: 0;
}
.simple-search {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
  width: min(600px, 92vw);
}
.simple-clock {
  position: absolute; left: 50%; bottom: calc(50% + 58px);
  transform: translateX(-50%);
}

.simple-quote {
  position: fixed; bottom: 7vh; left: 0; right: 0; z-index: 3;
  display: flex; justify-content: center; padding: 0 8vw; cursor: pointer;
}
.simple-quote span {
  max-width: 680px; text-align: center; font-size: 14.5px; font-weight: 500;
  color: rgba(255, 255, 255, 0.94); text-shadow: 0 2px 12px rgba(0, 0, 0, 0.55);
  letter-spacing: 0.5px; line-height: 1.8;
  transition: opacity 0.4s ease;
}
.simple-quote span:hover { text-decoration: underline; text-underline-offset: 5px; text-decoration-color: rgba(255, 255, 255, 0.5); }
.quote-fade { animation: quote-in 0.5s ease; }
@keyframes quote-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

@media (max-width: 640px) {
  .simple-search { width: 94vw; }
  .simple-clock { bottom: calc(50% + 44px); }
  .simple-quote { bottom: 5vh; }
}

/* 触屏设备没有悬停：工具条常显，否则切到简洁模式后无法找回完整模式入口 */
@media (hover: none) {
  .simple-tools { opacity: 1; }
}
</style>
