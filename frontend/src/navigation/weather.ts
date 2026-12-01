/**
 * 天气数据（纯 Web，免 key）：IP 定位或指定城市 -> Open-Meteo。
 * 所有 fetch 都带超时与降级，失败时组件展示上一次缓存或提示，不影响页面。
 */
import type { WeatherForecast } from './types.ts'

export interface WeatherInfo {
  temperature: number
  code: number
  city: string
  /** 未来 3 日预报 */
  forecast?: WeatherForecast[]
  /** 美国 AQI 标准，取不到时为 undefined */
  aqi?: number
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

async function getJson<T>(url: string, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json() as T
  } finally {
    clearTimeout(timer)
  }
}

/** 无城市时用 IP 粗定位；失败回退北京坐标（保证组件永远有内容）。 */
async function locate(): Promise<{ lat: number; lon: number; city: string }> {
  try {
    const ip = await getJson<{ city?: string; latitude?: number; longitude?: number }>(
      'https://ipapi.co/json/', 5000,
    )
    if (typeof ip.latitude === 'number' && typeof ip.longitude === 'number') {
      return { lat: ip.latitude, lon: ip.longitude, city: ip.city || '当前位置' }
    }
  } catch { /* 回退 */ }
  return { lat: 39.9042, lon: 116.4074, city: '北京' }
}

export async function fetchWeather(city?: string): Promise<WeatherInfo> {
  let lat: number
  let lon: number
  let name = city || ''

  if (city) {
    try {
      const geo = await getJson<{ results?: Array<{ latitude: number; longitude: number; name: string }> }>(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`,
      )
      const first = geo.results?.[0]
      if (!first) throw new Error('城市未找到')
      lat = first.latitude
      lon = first.longitude
      name = first.name
    } catch {
      const loc = await locate()
      lat = loc.lat
      lon = loc.lon
      name = loc.city
    }
  } else {
    const loc = await locate()
    lat = loc.lat
    lon = loc.lon
    name = loc.city
  }

  const data = await getJson<{
    current?: { temperature_2m: number; weather_code: number }
    daily?: {
      time: string[]
      weather_code: number[]
      temperature_2m_max: number[]
      temperature_2m_min: number[]
    }
  }>(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min` +
    `&forecast_days=4&timezone=auto`,
  )
  if (!data.current) throw new Error('天气数据为空')

  const forecast: WeatherForecast[] = (data.daily?.time ?? []).slice(1, 4).map((date, i) => ({
    date,
    code: data.daily?.weather_code[i + 1] ?? 0,
    max: Math.round(data.daily?.temperature_2m_max[i + 1] ?? 0),
    min: Math.round(data.daily?.temperature_2m_min[i + 1] ?? 0),
  }))

  // AQI 是独立端点，失败只影响空气质量展示，不影响温度与预报
  let aqi: number | undefined
  try {
    const air = await getJson<{ current?: { us_aqi?: number } }>(
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi`,
      4000,
    )
    if (typeof air.current?.us_aqi === 'number') aqi = Math.round(air.current.us_aqi)
  } catch { /* 降级为不显示 AQI */ }

  return {
    temperature: Math.round(data.current.temperature_2m),
    code: data.current.weather_code,
    city: name,
    forecast,
    aqi,
  }
}
