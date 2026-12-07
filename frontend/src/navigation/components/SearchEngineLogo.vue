<script setup lang="ts">
/**
 * 搜索引擎品牌图标：复用卡片 favicon 多源回退。
 * 优先服务端 /v1/favicon 固化源；加载期间/全部失败时回退品牌色短字，避免出现破图。
 */
import { computed } from 'vue'
import { useFaviconFallback } from '../faviconRuntime.ts'
import type { SearchEngine } from '../search.ts'

const props = withDefaults(defineProps<{
  engine: SearchEngine
  size?: number
}>(), {
  size: 30,
})

const favicon = useFaviconFallback()
const logo = computed(() => favicon.view(props.engine.home))
const boxStyle = computed(() => {
  const size = props.size
  return {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: `${Math.max(6, Math.round(size * 0.3))}px`,
    padding: `${Math.max(2, Math.round(size * 0.1))}px`,
    fontSize: `${Math.max(10, Math.round(size * 0.46))}px`,
  }
})

function onLoad(event: Event): void {
  favicon.onLoad(props.engine.home, (event.target as HTMLImageElement | null)?.naturalWidth)
}
function onError(): void {
  favicon.onError(props.engine.home)
}
</script>

<template>
  <span class="engine-logo" :style="boxStyle" :title="engine.name">
    <img
      v-if="logo.phase !== 'text'"
      class="engine-logo__img"
      :class="{ 'engine-logo__img--loading': logo.phase === 'loading' }"
      :src="logo.src"
      :alt="engine.name"
      loading="lazy"
      @load="onLoad"
      @error="onError"
    />
    <span v-if="logo.phase !== 'ok'" class="engine-logo__mark" :style="{ color: engine.color }">{{ engine.mark }}</span>
  </span>
</template>

<style scoped>
.engine-logo {
  flex: none;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  overflow: hidden;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.08);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1);
}
.engine-logo__img,
.engine-logo__mark {
  grid-area: 1 / 1;
}
.engine-logo__img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.engine-logo__img--loading { opacity: 0; }
.engine-logo__mark {
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
}
</style>
