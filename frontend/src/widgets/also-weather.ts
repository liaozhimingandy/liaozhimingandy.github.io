/**
 * also-weather：天气小组件（Lit 3 / Web Component）。
 *
 * 关键点（为什么这么写）：
 * 1. 组件不 import 任何 Vue / 导航应用模块，也不直接碰 localStorage、fetch、
 *    navigator.geolocation；所有能力通过宿主注入的 `context: WidgetContext` 获取。
 * 2. 根节点 100% 撑满，不写 `grid-column: span 2`。占格是宿主 Grid 的事，
 *    同一个组件放到 1x1、2x1、2x2 都能自适应。
 * 3. 样式全在 Shadow DOM，但颜色/圆角/字体通过 CSS 变量穿透：
 *    `--widget-bg`、`--widget-fg`、`--widget-muted`、`--widget-accent` 等。
 * 4. 用静态 `properties` 而不是装饰器：第三方开发者复制本文件时不需要在
 *    tsconfig 里开 experimentalDecorators，Lit 3 标准写法同样成立。
 */
import { LitElement, css, html, nothing } from 'lit'
import type { WidgetContext, WidgetGeoPoint } from './widget-context.ts'

export interface WeatherForecast {
  date: string
  code: number
  max: number
  min: number
}

/** 宿主持久化到卡片 data.cached 的结构（与 navigation/types.ts 的 WeatherCardData 对齐）。 */
export interface CachedWeather {
  temperature: number
  code: number
  city: string
  fetchedAt: number
  forecast?: WeatherForecast[]
  aqi?: number
}

/** 宿主通过 `.config` 注入的配置；用 property 而不是 attribute，避免对象被序列化。 */
export interface WeatherWidgetConfig {
  /** 用户指定的城市；为空时使用 Context.device.getLocation() */
  city?: string
  /** 云同步/上次抓取的缓存，先渲染缓存再后台刷新，避免每次开页空白 */
  cached?: CachedWeather
  /** 小尺寸卡片隐藏预报与 AQI */
  compact?: boolean
}

export interface WeatherWidgetUpdate {
  widget: 'weather'
  data: {
    city: string
    cached: CachedWeather
  }
}

const WMO: Record<number, { text: string; emoji: string }> = {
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

export function weatherDesc(code: number): string {
  return WMO[code]?.text ?? '未知天气'
}

export function weatherEmoji(code: number): string {
  return WMO[code]?.emoji ?? '🌡️'
}

function aqiText(aqi: number): string {
  return aqi <= 50 ? '优' : aqi <= 100 ? '良' : aqi <= 150 ? '轻度污染' : '中度以上'
}

/** 经纬度 → 地名；原生宿主通常已经带 city，这里只做兜底。 */
async function reverseCity(context: WidgetContext, point: WidgetGeoPoint): Promise<string> {
  if (point.city?.trim()) return point.city.trim()
  try {
    const geo = await context.http.get<{ city?: string; locality?: string; principalSubdivision?: string }>(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${point.latitude}&longitude=${point.longitude}&localityLanguage=zh`,
      { timeoutMs: 4000 },
    )
    return (geo.city || geo.locality || geo.principalSubdivision || '').trim() || '当前位置'
  } catch {
    return '当前位置'
  }
}

/**
 * 城市 → 经纬度；用户明确配置城市时优先，失败才退回设备定位。
 * 走 context.http，不直接用 fetch。
 */
async function resolvePoint(context: WidgetContext, city?: string): Promise<WidgetGeoPoint> {
  const wanted = city?.trim()
  if (wanted) {
    try {
      const geo = await context.http.get<{
        results?: Array<{ latitude: number; longitude: number; name: string }>
      }>(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(wanted)}&count=1&language=zh&format=json`,
      )
      const first = geo.results?.[0]
      if (first) return { latitude: first.latitude, longitude: first.longitude, city: first.name, source: 'native' }
    } catch {
      // 城市解析失败：继续尝试设备定位，保证组件仍有内容
    }
  }

  try {
    const point = await context.device.getLocation()
    if (!point.city?.trim()) point.city = await reverseCity(context, point)
    return point
  } catch (error) {
    // 宿主定位失败时，用上次成功的定位兜底（仍不写死城市）
    const last = await context.storage.get<WidgetGeoPoint>('last-location')
    if (last) return last
    throw error
  }
}

const CACHE_TTL_MS = 30 * 60 * 1000

async function loadWeather(context: WidgetContext, city?: string): Promise<CachedWeather> {
  const point = await resolvePoint(context, city)
  await context.storage.set('last-location', point)
  const area = await reverseCity(context, point)

  const data = await context.http.get<{
    current?: { temperature_2m: number; weather_code: number }
    daily?: {
      time: string[]
      weather_code: number[]
      temperature_2m_max: number[]
      temperature_2m_min: number[]
    }
  }>(
    `https://api.open-meteo.com/v1/forecast?latitude=${point.latitude}&longitude=${point.longitude}` +
    `&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min` +
    `&forecast_days=4&timezone=auto`,
  )
  if (!data.current) throw new Error('天气数据为空')

  const forecast: WeatherForecast[] = (data.daily?.time ?? []).slice(1, 4).map((date, index) => ({
    date,
    code: data.daily?.weather_code[index + 1] ?? 0,
    max: Math.round(data.daily?.temperature_2m_max[index + 1] ?? 0),
    min: Math.round(data.daily?.temperature_2m_min[index + 1] ?? 0),
  }))

  // AQI 是独立端点，失败只影响空气质量，不影响温度与预报
  let aqi: number | undefined
  try {
    const air = await context.http.get<{ current?: { us_aqi?: number } }>(
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${point.latitude}&longitude=${point.longitude}&current=us_aqi`,
      { timeoutMs: 4000 },
    )
    if (typeof air.current?.us_aqi === 'number') aqi = Math.round(air.current.us_aqi)
  } catch {
    // 取不到就不显示 AQI
  }

  return {
    temperature: Math.round(data.current.temperature_2m),
    code: data.current.weather_code,
    city: area || point.city || '当前位置',
    fetchedAt: Date.now(),
    forecast,
    aqi,
  }
}

export class AlsoWeather extends LitElement {
  /**
   * attribute: false 表示只接受属性赋值（Vue 用 `:context.prop` 注入），
   * 不会尝试把对象/函数序列化到 HTML attribute 上。
   */
  static override properties = {
    context: { attribute: false },
    config: { attribute: false },
  }

  declare context?: WidgetContext
  declare config?: WeatherWidgetConfig

  private weather: CachedWeather | null = null
  private state: 'idle' | 'loading' | 'ready' | 'error' = 'idle'
  private errorText = ''
  private loadToken = 0
  private signature = ''
  private refreshTimer: ReturnType<typeof setInterval> | null = null

  static override styles = css`
    /* 根节点只负责铺满宿主给的格子；具体占几列几行由外部 Grid 决定 */
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    .widget {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: 10px 14px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow: hidden;
      /* 主题由外部 CSS 变量穿透；默认透明，避免和卡片壳叠成「卡中卡」 */
      background: var(--widget-bg, transparent);
      color: var(--widget-fg, var(--nav-text, #f8fafc));
      border-radius: var(--widget-radius, inherit);
      font-family: var(--widget-font, inherit);
    }

    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72)));
    }

    .city {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .refresh {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 0;
      padding: 2px;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      cursor: pointer;
      transition: background 0.15s ease, opacity 0.15s ease;
    }

    .refresh:hover {
      background: var(--widget-hover, rgba(148, 163, 184, 0.18));
    }

    .refresh[disabled] {
      opacity: 0.45;
      cursor: default;
    }

    .main {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin-top: auto;
      min-width: 0;
    }

    .emoji {
      font-size: 28px;
      line-height: 1;
    }

    .temp {
      font-size: 32px;
      font-weight: 700;
      line-height: 1;
      color: var(--widget-fg, var(--nav-text, #f8fafc));
      font-variant-numeric: tabular-nums;
    }

    .desc {
      font-size: 12px;
      color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72)));
      white-space: nowrap;
    }

    .extra {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 2px;
      overflow: hidden;
    }

    .aqi {
      font-size: 10.5px;
      color: var(--widget-subtle, var(--nav-text-3, rgba(248, 250, 252, 0.55)));
    }

    .forecast {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .forecast-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 10.5px;
      color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72)));
    }

    .forecast-date {
      min-width: 38px;
      font-variant-numeric: tabular-nums;
    }

    .tip {
      margin-top: auto;
      font-size: 12px;
      color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72)));
    }

    .error {
      color: var(--widget-danger, #f87171);
    }

    /* 小尺寸卡片：只保留城市、温度和天气描述 */
    .widget[data-compact='true'] .extra {
      display: none;
    }
    .widget[data-compact='true'] .temp {
      font-size: 22px;
    }
    .widget[data-compact='true'] .emoji {
      font-size: 20px;
    }
  `

  override connectedCallback(): void {
    super.connectedCallback()
    void this.hydrate(false)
    // 30 分钟自动刷新，避免页面长时间挂着显示过期温度
    this.refreshTimer = setInterval(() => { void this.hydrate(true) }, CACHE_TTL_MS)
  }

  override disconnectedCallback(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer)
    this.refreshTimer = null
    // 让还在飞的请求结果失效，避免组件卸载后 setState / dispatch
    this.loadToken += 1
    super.disconnectedCallback()
  }

  /**
   * Vue 的时序是「先创建元素、再赋属性」，所以不能只在 connectedCallback 里读配置；
   * 任何 context/config 变化都触发一次幂等 hydrate。
   */
  protected override updated(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('context') || changed.has('config')) {
      void this.hydrate(false)
    }
  }

  private currentSignature(): string {
    const config = this.config
    return [
      this.context?.widgetId ?? '-',
      this.context?.platform ?? '-',
      config?.city?.trim() ?? '',
      config?.compact ? '1' : '0',
      config?.cached?.fetchedAt ?? '-',
    ].join('|')
  }

  private async hydrate(force: boolean): Promise<void> {
    const context = this.context
    if (!context) return

    const signature = this.currentSignature()
    // 同一份配置重复触发（Vue 重新渲染）时直接返回，避免重复打外部 API
    if (!force && signature === this.signature && this.state !== 'idle') return
    this.signature = signature

    const config = this.config ?? {}
    const cachedFromCard = config.cached
    const cachedFromStorage = cachedFromCard
      ? null
      : await context.storage.get<CachedWeather>('cache')
    const cached = cachedFromCard ?? cachedFromStorage ?? null

    if (cached) {
      this.weather = cached
      this.state = 'ready'
      this.requestUpdate()
    }

    const cityChanged = Boolean(config.city?.trim() && cached?.city && config.city?.trim() !== cached.city)
    const fresh = cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS
    if (!force && fresh && !cityChanged) {
      this.state = 'ready'
      return
    }

    await this.runLoad(context, config.city, Boolean(cached))
  }

  private async runLoad(context: WidgetContext, city: string | undefined, hasCache: boolean): Promise<void> {
    const token = ++this.loadToken
    this.state = 'loading'
    this.errorText = ''
    this.requestUpdate()

    try {
      const result = await loadWeather(context, city)
      if (token !== this.loadToken) return

      this.weather = result
      this.state = 'ready'
      await context.storage.set('cache', result)

      // 把最新数据交回宿主写进卡片配置，随云同步一起保存
      const detail: WeatherWidgetUpdate = {
        widget: 'weather',
        data: {
          city: result.city,
          cached: result,
        },
      }
      this.dispatchEvent(new CustomEvent<WeatherWidgetUpdate>('widget-update', {
        detail,
        bubbles: true,
        composed: true,
      }))
    } catch (error) {
      if (token !== this.loadToken) return
      this.errorText = error instanceof Error ? error.message : '获取失败'
      this.state = hasCache && this.weather ? 'ready' : 'error'
    } finally {
      if (token === this.loadToken) this.requestUpdate()
    }
  }

  private onRefresh = (event: Event): void => {
    // 卡片壳有点击导航/选中逻辑，组件内部按钮必须阻止冒泡
    event.preventDefault()
    event.stopPropagation()
    const context = this.context
    if (!context) return
    void this.runLoad(context, this.config?.city, Boolean(this.weather))
  }

  protected override render() {
    const weather = this.weather
    const compact = Boolean(this.config?.compact)
    const city = this.config?.city?.trim() || weather?.city || '定位中'
    const loading = this.state === 'loading'
    const error = this.state === 'error'

    return html`
      <div class="widget" data-compact=${compact ? 'true' : 'false'}>
        <div class="head">
          <span class="city" title=${city}>${city}</span>
          <button
            class="refresh"
            type="button"
            title="刷新天气"
            ?disabled=${loading || !this.context}
            @click=${this.onRefresh}
          >↻</button>
        </div>

        ${weather
          ? html`
              <div class="main">
                <span class="emoji">${weatherEmoji(weather.code)}</span>
                <span class="temp">${weather.temperature}°</span>
                <span class="desc">${weatherDesc(weather.code)}</span>
              </div>
              <div class="extra">
                ${weather.aqi != null
                  ? html`<span class="aqi">AQI ${weather.aqi} · ${aqiText(weather.aqi)}</span>`
                  : nothing}
                ${weather.forecast?.length
                  ? html`
                      <div class="forecast">
                        ${weather.forecast.map((item) => html`
                          <div class="forecast-row">
                            <span class="forecast-date">${item.date.slice(5).replace('-', '/')}</span>
                            <span>${weatherEmoji(item.code)}</span>
                            <span>${item.min}°~${item.max}°</span>
                          </div>
                        `)}
                      </div>
                    `
                  : nothing}
              </div>
            `
          : nothing}

        ${!this.context
          ? html`<div class="tip">等待主应用注入 WidgetContext…</div>`
          : loading && !weather
            ? html`<div class="tip">正在获取天气…</div>`
            : loading
              ? html`<div class="tip">更新中…</div>`
              : error
                ? html`<div class="tip error">天气不可用 · ${this.errorText || '点击刷新重试'}</div>`
                : nothing}
      </div>
    `
  }
}

// 同一 tag 重复 define 会抛 NotSupportedError；动态加载/热更新时先查再注册。
if (!customElements.get('also-weather')) {
  customElements.define('also-weather', AlsoWeather)
}

declare global {
  interface HTMLElementTagNameMap {
    'also-weather': AlsoWeather
  }
}
