<script setup lang="ts">
/**
 * 每日一言卡片：优先 hitokoto 在线接口（见 quote.ts），失败降级内置语录；
 * 「换一句」结果持久化到卡片数据，刷新后不丢。
 */
import { computed, onMounted, ref } from 'vue'
import type { NavCard, QuoteCardData } from '../../types.ts'
import { dailyQuote, fallbackQuote, type DailyQuote } from '../../quote.ts'

const props = defineProps<{ card: NavCard }>()
const emit = defineEmits<{ (e: 'update-data', data: QuoteCardData): void }>()

const cached = computed(() => (props.card.data as QuoteCardData | undefined)?.cached)
const quote = ref<DailyQuote>(
  cached.value
    ? { text: cached.value.text, author: cached.value.author, remote: false }
    : fallbackQuote(),
)
const loading = ref(false)

onMounted(async () => {
  if (cached.value?.text) return // 卡片已有持久化的语录，不重复请求
  quote.value = await dailyQuote()
})

async function next(): Promise<void> {
  loading.value = true
  try {
    const result = await dailyQuote(true)
    quote.value = result
    emit('update-data', { cached: { text: result.text, author: result.author, fetchedAt: Date.now() } })
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="w-quote">
    <div class="quote-mark">“</div>
    <div class="quote-text" :title="quote.remote ? '来源：一言 API' : '离线语录'">{{ quote.text }}</div>
    <div class="quote-foot">
      <span>— {{ quote.author }}</span>
      <button title="换一句" :disabled="loading" @click.stop="next">↻</button>
    </div>
  </div>
</template>

<style scoped>
.w-quote { height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 6px; padding: 10px 14px; }
.quote-mark { font-size: 30px; line-height: 0.8; color: var(--td-brand-color); opacity: 0.5; }
.quote-text { font-size: 14px; line-height: 1.7; color: var(--nav-text); font-weight: 500; }
.quote-foot { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: var(--nav-text-2); }
.quote-foot button { border: 0; background: rgba(255, 255, 255, 0.2); border-radius: 6px; cursor: pointer; color: var(--nav-text-2); width: 22px; height: 22px; }
.quote-foot button:disabled { opacity: 0.5; cursor: wait; }
</style>
