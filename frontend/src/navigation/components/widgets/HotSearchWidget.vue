<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RefreshIcon } from 'tdesign-icons-vue-next'
import { fetchHotSearch, HOT_PLATFORMS, type HotItem } from '../../hotsearch.ts'
import type { HotPlatform, HotSearchCardData, NavCard } from '../../types.ts'

const props = defineProps<{ card: NavCard }>()
const emit = defineEmits<{ (e: 'update-data', data: HotSearchCardData): void }>()

const data = computed(() => (props.card.data ?? {}) as HotSearchCardData)
const platform = ref<HotPlatform>(data.value.platform ?? 'weibo')
const items = ref<HotItem[]>(data.value.cached?.items ?? [])
const loading = ref(false)
const error = ref('')

async function refresh(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchHotSearch(platform.value)
    if (!result.length) throw new Error('热榜数据源暂不可用')
    items.value = result
    emit('update-data', {
      platform: platform.value,
      cached: { items: result, fetchedAt: Date.now() },
    })
  } catch (e) {
    error.value = e instanceof Error ? e.message : '获取失败'
  } finally {
    loading.value = false
  }
}

async function switchPlatform(next: HotPlatform): Promise<void> {
  if (next === platform.value) return
  platform.value = next
  items.value = []
  emit('update-data', { platform: next })
  await refresh()
}

onMounted(() => {
  if (!items.value.length) void refresh()
})

function open(item: HotItem): void {
  if (item.url) window.open(item.url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="w-hot">
    <div class="hot-head">
      <span>🔥 {{ HOT_PLATFORMS.find((p) => p.id === platform)?.label ?? '微博' }}热搜</span>
      <button class="hot-refresh" title="刷新" :disabled="loading" @click.stop="refresh">
        <RefreshIcon size="14px" />
      </button>
    </div>
    <div class="hot-platforms">
      <button
        v-for="p in HOT_PLATFORMS"
        :key="p.id"
        :class="{ 'hot-platforms--active': platform === p.id }"
        @click.stop="switchPlatform(p.id)"
      >{{ p.label }}</button>
    </div>
    <div class="hot-list">
      <div
        v-for="(item, i) in items.slice(0, 8)"
        :key="`${item.title}-${i}`"
        class="hot-row"
        :class="{ 'hot-row--link': !!item.url }"
        @click.stop="open(item)"
      >
        <span class="hot-rank" :class="{ 'hot-rank--top': i < 3 }">{{ i + 1 }}</span>
        <span class="hot-title">{{ item.title }}</span>
        <span v-if="item.hot" class="hot-value">{{ item.hot }}</span>
      </div>
      <div v-if="!items.length && !loading" class="hot-empty">{{ error || '暂无热搜数据' }}</div>
      <div v-if="loading" class="hot-empty">加载中…</div>
    </div>
  </div>
</template>

<style scoped>
.w-hot { height: 100%; display: flex; flex-direction: column; overflow: hidden; padding: 10px 14px; }
.hot-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--nav-text-2); margin-bottom: 4px; }
.hot-refresh { background: none; border: 0; cursor: pointer; color: var(--nav-text-2); display: flex; }
.hot-platforms { display: flex; gap: 4px; margin-bottom: 5px; flex-wrap: wrap; }
.hot-platforms button {
  border: 1px solid rgba(255, 255, 255, 0.4); background: rgba(255, 255, 255, 0.14);
  border-radius: 999px; padding: 2px 8px; font-size: 10.5px; cursor: pointer; color: var(--nav-text-2);
}
.hot-platforms--active { background: var(--td-brand-color) !important; color: #fff !important; border-color: transparent !important; }
.hot-list { flex: 1; overflow: auto; }
.hot-row { display: flex; align-items: center; gap: 8px; padding: 3px 0; font-size: 12px; color: var(--nav-text); }
.hot-row--link { cursor: pointer; }
.hot-row--link:hover .hot-title { text-decoration: underline; }
.hot-rank { width: 16px; flex: none; text-align: center; font-weight: 700; color: var(--nav-text-3); font-variant-numeric: tabular-nums; }
.hot-rank--top { color: #e34d59; }
.hot-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hot-value { font-size: 10px; color: var(--nav-text-2); flex: none; }
.hot-empty { padding: 16px 0; text-align: center; font-size: 12px; color: var(--nav-text-2); }
</style>
