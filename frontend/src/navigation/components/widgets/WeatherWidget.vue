<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RefreshIcon } from 'tdesign-icons-vue-next'
import { fetchWeather, weatherDesc, weatherEmoji, type WeatherInfo } from '../../weather.ts'
import type { NavCard, WeatherCardData } from '../../types.ts'

const props = defineProps<{ card: NavCard }>()
const emit = defineEmits<{ (e: 'update-data', data: WeatherCardData): void }>()

const data = computed(() => (props.card.data ?? {}) as WeatherCardData)
const weather = ref<WeatherInfo | null>(data.value.cached
  ? {
      temperature: data.value.cached.temperature,
      code: data.value.cached.code,
      city: data.value.cached.city,
      forecast: data.value.cached.forecast,
      aqi: data.value.cached.aqi,
    }
  : null)
const loading = ref(false)
const error = ref('')
const compact = computed(() => (props.card.size ?? 'medium') === 'small')
const aqiText = computed(() => {
  const aqi = weather.value?.aqi
  if (aqi == null) return ''
  return aqi <= 50 ? '优' : aqi <= 100 ? '良' : aqi <= 150 ? '轻度污染' : '中度以上'
})

async function refresh(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchWeather(data.value.city)
    weather.value = result
    emit('update-data', {
      ...data.value,
      cached: { ...result, fetchedAt: Date.now() },
    })
  } catch (e) {
    error.value = e instanceof Error ? e.message : '获取失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  const cached = data.value.cached
  // 缓存 30 分钟内直接用，避免每次刷新都打 API
  if (!cached || Date.now() - cached.fetchedAt > 30 * 60 * 1000) void refresh()
})
</script>

<template>
  <div class="w-weather">
    <div class="weather-head">
      <span class="weather-city">{{ data.city || weather?.city || '定位中' }}</span>
      <button class="weather-refresh" title="刷新天气" :disabled="loading" @click.stop="refresh">
        <RefreshIcon size="14px" />
      </button>
    </div>
    <div v-if="weather" class="weather-main">
      <span class="weather-emoji">{{ weatherEmoji(weather.code) }}</span>
      <span class="weather-temp">{{ weather.temperature }}°</span>
      <span class="weather-desc">{{ weatherDesc(weather.code) }}</span>
    </div>
    <div v-if="weather && !compact" class="weather-extra">
      <span v-if="aqiText" class="weather-aqi">AQI {{ weather.aqi }} · {{ aqiText }}</span>
      <div v-if="weather.forecast?.length" class="weather-forecast">
        <div v-for="f in weather.forecast" :key="f.date" class="forecast-item">
          <span>{{ f.date.slice(5).replace('-', '/') }}</span>
          <span>{{ weatherEmoji(f.code) }}</span>
          <span>{{ f.min }}°~{{ f.max }}°</span>
        </div>
      </div>
    </div>
    <div v-if="loading" class="weather-tip">正在获取天气…</div>
    <div v-if="!weather && !loading" class="weather-tip">天气不可用 · {{ error || '点击刷新重试' }}</div>
  </div>
</template>

<style scoped>
.w-weather { height: 100%; display: flex; flex-direction: column; gap: 6px; padding: 10px 14px 12px; }
.weather-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--nav-text-2); }
.weather-refresh { background: none; border: 0; cursor: pointer; color: var(--nav-text-2); padding: 2px; display: flex; }
.weather-main { display: flex; align-items: baseline; gap: 8px; margin-top: auto; }
.weather-emoji { font-size: 28px; }
.weather-temp { font-size: 32px; font-weight: 700; line-height: 1; color: var(--nav-text); font-variant-numeric: tabular-nums; }
.weather-desc { font-size: 12px; color: var(--nav-text-2); }
.weather-extra { display: flex; flex-direction: column; gap: 4px; margin-top: 2px; overflow: hidden; }
.weather-aqi { font-size: 10.5px; color: var(--nav-text-3); }
.weather-forecast { display: flex; flex-direction: column; gap: 2px; }
.forecast-item { display: flex; align-items: center; gap: 8px; font-size: 10.5px; color: var(--nav-text-2); }
.weather-tip { margin-top: auto; font-size: 12px; color: var(--nav-text-2); }
</style>
