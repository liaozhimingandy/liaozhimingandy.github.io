/* Generated from weather.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"
const WMO = {
  0: { text: '晴', emoji: '☀️' },
  1: { text: '大致晴', emoji: '🌤️' },
  2: { text: '局部多云', emoji: '⛅' },
  3: { text: '阴', emoji: '☁️' },
  45: { text: '雾', emoji: '🌫️' },
  48: { text: '冻雾', emoji: '🌫️' },
  51: { text: '小毛毛雨', emoji: '🌦️' },
  53: { text: '毛毛雨', emoji: '🌦️' },
  55: { text: '大毛毛雨', emoji: '🌧️' },
  61: { text: '小雨', emoji: '🌧️' },
  63: { text: '中雨', emoji: '🌧️' },
  65: { text: '大雨', emoji: '🌧️' },
  71: { text: '小雪', emoji: '🌨️' },
  73: { text: '中雪', emoji: '🌨️' },
  75: { text: '大雪', emoji: '❄️' },
  80: { text: '阵雨', emoji: '🌦️' },
  81: { text: '强阵雨', emoji: '🌧️' },
  82: { text: '暴阵雨', emoji: '⛈️' },
  95: { text: '雷阵雨', emoji: '⛈️' },
  96: { text: '雷暴伴冰雹', emoji: '⛈️' },
  99: { text: '强雷暴冰雹', emoji: '⛈️' },
}

const CACHE_TTL_MS = 30 * 60 * 1000

function weatherDesc(code) { return WMO[code]?.text ?? '未知天气' }
function weatherEmoji(code) { return WMO[code]?.emoji ?? '🌡️' }
function aqiText(aqi) { return aqi <= 50 ? '优' : aqi <= 100 ? '良' : aqi <= 150 ? '轻度污染' : '中度以上' }

function localDateKey(date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

const __script = ({
  name: 'also-weather',
  state() {
    return {
      weather: null,
      status: 'idle',
      errorText: '',
      loadToken: 0,
      signature: '',
      refreshTimer: null,
    }
  },
  computed: {
    compact() { return Boolean(this.props?.compact) },
    detailed() { return (this.layout?.rows ?? 1) >= 2 },
    city() { return this.props?.city?.trim() || this.state.weather?.city || '定位中' },
    loading() { return this.state.status === 'loading' },
    error() { return this.state.status === 'error' },
    emoji() { return this.state.weather ? weatherEmoji(this.state.weather.code) : '🌡️' },
    description() { return this.state.weather ? weatherDesc(this.state.weather.code) : '' },
    aqiLabel() { return this.state.weather?.aqi != null ? aqiText(this.state.weather.aqi) : '' },
  },
  methods: {
    forecastEmoji(code) { return weatherEmoji(code) },
    async reverseCity(point) {
      if (point.city?.trim()) return point.city.trim()
      try {
        const geo = await this.context.http.get(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${point.latitude}&longitude=${point.longitude}&localityLanguage=zh`,
          { timeoutMs: 4000 },
        )
        return (geo.city || geo.locality || geo.principalSubdivision || '').trim() || '当前位置'
      } catch {
        return '当前位置'
      }
    },
    async resolvePoint(city) {
      const wanted = city?.trim()
      if (wanted) {
        try {
          const geo = await this.context.http.get(
            `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(wanted)}&count=1&language=zh&format=json`,
          )
          const first = geo.results?.[0]
          if (first) return { latitude: first.latitude, longitude: first.longitude, city: first.name, source: 'native' }
        } catch { /* 继续设备定位 */ }
      }
      try {
        const point = await this.context.device.getLocation()
        if (!point.city?.trim()) point.city = await this.reverseCity(point)
        return point
      } catch (error) {
        const last = await this.context.storage.get('last-location')
        if (last) return last
        throw error
      }
    },
    async loadWeather(city) {
      const point = await this.resolvePoint(city)
      await this.context.storage.set('last-location', point)
      const area = await this.reverseCity(point)
      const data = await this.context.http.get(
        `https://api.open-meteo.com/v1/forecast?latitude=${point.latitude}&longitude=${point.longitude}` +
        `&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min` +
        `&forecast_days=4&timezone=auto`,
      )
      if (!data.current) throw new Error('天气数据为空')
      const forecast = (data.daily?.time ?? []).slice(1, 4).map((date, index) => ({
        date,
        code: data.daily?.weather_code[index + 1] ?? 0,
        max: Math.round(data.daily?.temperature_2m_max[index + 1] ?? 0),
        min: Math.round(data.daily?.temperature_2m_min[index + 1] ?? 0),
      }))
      let aqi
      try {
        const air = await this.context.http.get(
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${point.latitude}&longitude=${point.longitude}&current=us_aqi`,
          { timeoutMs: 4000 },
        )
        if (typeof air.current?.us_aqi === 'number') aqi = Math.round(air.current.us_aqi)
      } catch { /* 空气质量失败不影响天气 */ }
      return {
        temperature: Math.round(data.current.temperature_2m),
        code: data.current.weather_code,
        city: area || point.city || '当前位置',
        fetchedAt: Date.now(),
        forecast,
        aqi,
      }
    },
    currentSignature() {
      const config = this.props ?? {}
      return [
        this.context?.widgetId ?? '-',
        this.context?.platform ?? '-',
        config.city?.trim() ?? '',
        config.compact ? '1' : '0',
        config.cached?.fetchedAt ?? '-',
      ].join('|')
    },
    async hydrate(force) {
      const context = this.context
      if (!context) return
      const signature = this.currentSignature()
      if (!force && signature === this.state.signature && this.state.status !== 'idle') return
      this.state.signature = signature
      const cachedFromCard = this.props?.cached
      const cachedFromStorage = cachedFromCard ? null : await context.storage.get('cache')
      const cached = cachedFromCard ?? cachedFromStorage ?? null
      if (cached) {
        this.state.weather = cached
        this.state.status = 'ready'
      }
      const cityChanged = Boolean(this.props?.city?.trim() && cached?.city && this.props.city.trim() !== cached.city)
      const fresh = cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS
      if (!force && fresh && !cityChanged) {
        this.state.status = 'ready'
        return
      }
      await this.runLoad(this.props?.city, Boolean(cached))
    },
    async runLoad(city, hasCache) {
      const token = ++this.state.loadToken
      this.state.status = 'loading'
      this.state.errorText = ''
      try {
        const result = await this.loadWeather(city)
        if (token !== this.state.loadToken) return
        this.state.weather = result
        this.state.status = 'ready'
        await this.context.storage.set('cache', result)
        this.emitUpdate({ cached: result }, { operation: 'merge' })
      } catch (error) {
        if (token !== this.state.loadToken) return
        this.state.errorText = error instanceof Error ? error.message : '获取失败'
        this.state.status = hasCache && this.state.weather ? 'ready' : 'error'
      }
    },
    refresh(event) {
      event?.preventDefault?.()
      event?.stopPropagation?.()
      if (!this.context) return
      void this.runLoad(this.props?.city, Boolean(this.state.weather))
    },
    startTimer() {
      if (this.state.refreshTimer) return
      this.state.refreshTimer = setInterval(() => { void this.hydrate(true) }, CACHE_TTL_MS)
    },
    stopTimer() {
      if (this.state.refreshTimer) clearInterval(this.state.refreshTimer)
      this.state.refreshTimer = null
    },
  },
  onWidgetMount() { void this.hydrate(false); this.startTimer() },
  onWidgetActivate() { this.startTimer() },
  onWidgetUpdate() { void this.hydrate(false) },
  onWidgetDeactivate() { this.stopTimer() },
  onWidgetUnmount() { this.stopTimer(); this.state.loadToken += 1 },
  onWidgetDestroy() { this.stopTimer(); this.state.loadToken += 1 },
})
const __template = "with (__ctx) {\n    return __html`<div data-compact=\"${(compact ? 'true' : 'false')}\" class=\"widget ${__class((''))}\"><div class=\"head ${__class((''))}\"><span title=\"${(city)}\" class=\"city ${__class((''))}\">${__interp((city))}</span><button type=\"button\" title=\"刷新天气\" .disabled=${(loading || !context)} @click=${(__event) => { const $event = __event;  const __value = (refresh); if (typeof __value === 'function') __value(__event); }} class=\"refresh ${__class((''))}\">↻</button></div>${(weather) ? __html`<div class=\"main ${__class((''))}\"><span class=\"emoji ${__class((''))}\">${__interp((emoji))}</span><span class=\"temp ${__class((''))}\">${__interp((weather.temperature))}°</span><span class=\"desc ${__class((''))}\">${__interp((description))}</span></div>` : nothing}${(weather) ? __html`<div class=\"extra ${__class((''))}\">${(weather.aqi != null) ? __html`<span class=\"aqi ${__class((''))}\">AQI ${__interp((weather.aqi))} · ${__interp((aqiLabel))}</span>` : nothing}${(weather.forecast?.length && detailed) ? __html`<div class=\"forecast ${__class((''))}\">${(weather.forecast).map((item) => __html`<div class=\"forecast-row ${__class((''))}\"><span class=\"forecast-date ${__class((''))}\">${__interp((item.date.slice(5).replace('-', '/')))}</span><span>${__interp((forecastEmoji(item.code)))}</span><span>${__interp((item.min))}°~${__interp((item.max))}°</span></div>`)}</div>` : nothing}</div>` : nothing}${(!context) ? __html`<div class=\"tip ${__class((''))}\">等待主应用注入 WidgetContext…</div>` : (loading && !weather) ? __html`<div class=\"tip ${__class((''))}\">正在获取天气…</div>` : (loading) ? __html`<div class=\"tip ${__class((''))}\">更新中…</div>` : (error) ? __html`<div class=\"tip error ${__class((''))}\">天气不可用 · ${__interp((errorText || '点击刷新重试'))}</div>` : nothing}</div>\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n.widget { box-sizing: border-box; width: 100%; height: 100%; padding: 10px 14px 12px; display: flex; flex-direction: column; gap: 6px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); font-family: var(--widget-font, inherit); }\n.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72))); }\n.city { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.refresh { flex: none; display: flex; align-items: center; justify-content: center; border: 0; padding: 2px; border-radius: 6px; background: transparent; color: inherit; cursor: pointer; transition: background 0.15s ease, opacity 0.15s ease; }\n.refresh:hover { background: var(--widget-hover, rgba(148, 163, 184, 0.18)); }\n.refresh:disabled { opacity: 0.45; cursor: default; }\n.main { display: flex; align-items: baseline; gap: 8px; margin-top: auto; min-width: 0; }\n.emoji { font-size: 28px; line-height: 1; }\n.temp { font-size: 32px; font-weight: 700; line-height: 1; color: var(--widget-fg, var(--nav-text, #f8fafc)); font-variant-numeric: tabular-nums; }\n.desc { font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72))); white-space: nowrap; }\n.extra { display: flex; flex-direction: column; gap: 4px; margin-top: 2px; overflow: hidden; }\n.widget[data-compact='false'] .extra { margin-bottom: auto; }\n.aqi { font-size: 10.5px; color: var(--widget-subtle, var(--nav-text-3, rgba(248, 250, 252, 0.55))); }\n.forecast { display: flex; flex-direction: column; gap: 2px; }\n.forecast-row { display: flex; align-items: center; gap: 8px; font-size: 10.5px; color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72))); }\n.forecast-date { min-width: 38px; font-variant-numeric: tabular-nums; }\n.tip { margin-top: auto; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72))); }\n.error { color: var(--widget-danger, #f87171); }\n.widget[data-compact='true'] .extra { display: none; }\n.widget[data-compact='true'] .temp { font-size: 22px; }\n.widget[data-compact='true'] .emoji { font-size: 20px; }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.weather","name":"天气预报","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"weather.widget","tag":"also-weather","description":"城市天气、未来预报与 AQI","defaultSize":"large","permissions":["http","location","storage"],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-weather",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "weather.widget",
})

export default __Widget