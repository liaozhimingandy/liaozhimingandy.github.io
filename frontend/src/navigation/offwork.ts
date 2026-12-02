/**
 * 下班 / 休息倒计时纯逻辑（组件与编辑器共用，可 node:test 直接测）。
 *
 * 状态机（按配置的工作日 + 上下班时间判断）：
 *   before-work  工作日、尚未到上班时间 → 倒计时到今天的上班时刻
 *   working      工作日、处于上班区间   → 倒计时到今天的下班时刻
 *   rest         下班后 / 非工作日       → 倒计时到下一个工作日的上班时刻
 *
 * 关键修复：旧实现只把「下班时刻」往后滚，导致 18:00 之后仍显示
 * 「下班还有 21:37:18」。现在休息态单独识别，文案与目标时刻都切到
 * 「休息时间 · 距离上班」。
 */

import type { OffworkCardData } from './types.ts'

export const DEFAULT_WORK_START = '09:00'
export const DEFAULT_WORK_END = '18:00'
/** 0=周日 … 6=周六；默认周一至周五 */
export const DEFAULT_WORK_DAYS = [1, 2, 3, 4, 5]
/** 国家月计薪天数：月薪折算日薪的兜底口径 */
export const SALARY_DAYS_PER_MONTH = 21.75

export type OffworkPhase = 'before-work' | 'working' | 'rest'

export interface OffworkStatus {
  phase: OffworkPhase
  /** 展示用短标签：上班还有 / 下班还有 / 休息时间 */
  label: string
  /** 倒计时目标时刻 */
  target: Date
  /** 今日是否工作日 */
  isWorkday: boolean
  /** 今日上班时刻（用于收入累积） */
  startAt: Date
  /** 今日下班时刻（用于收入累积） */
  endAt: Date
}

export interface OffworkStat {
  key: string
  label: string
  value: string
  unit: string
  money?: boolean
}

/** 解析 HH:MM；非法值回落到 fallback。 */
export function parseClock(raw: string | undefined, fallback: { h: number; m: number }): { h: number; m: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((raw ?? '').trim())
  if (!match) return { ...fallback }
  const h = Number(match[1])
  const m = Number(match[2])
  if (!Number.isFinite(h) || !Number.isFinite(m) || h > 23 || m > 59) return { ...fallback }
  return { h, m }
}

/** 工作日归一：只保留 0~6 的整数、去重排序；空配置回落到周一至周五。 */
export function normalizeWorkDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_WORK_DAYS]
  const list = [...new Set(raw.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v >= 0 && v <= 6))]
    .sort((a, b) => a - b)
  return list.length ? list : [...DEFAULT_WORK_DAYS]
}

function atClock(day: Date, minutes: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes, 0, 0)
}

/** 上下班分钟数；下班 <= 上班时按 8 小时班次兜底（避免非法配置把倒计时算成负数）。 */
export function workWindow(data: OffworkCardData): { startMinutes: number; endMinutes: number } {
  const start = parseClock(data.workStartTime, { h: 9, m: 0 })
  const end = parseClock(data.offworkTime, { h: 18, m: 0 })
  const startMinutes = start.h * 60 + start.m
  let endMinutes = end.h * 60 + end.m
  if (endMinutes <= startMinutes) endMinutes = Math.min(24 * 60 - 1, startMinutes + 8 * 60)
  return { startMinutes, endMinutes }
}

/** 严格晚于 now 的下一个工作日上班时刻（最多往后找 7 天）。 */
export function nextWorkStart(
  now: Date,
  workDays: number[],
  startMinutes: number,
): Date {
  for (let offset = 0; offset <= 7; offset += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    if (!workDays.includes(day.getDay())) continue
    const candidate = atClock(day, startMinutes)
    if (candidate.getTime() > now.getTime() + 500) return candidate
  }
  // 理论上不可达（normalizeWorkDays 保证至少一天）
  return atClock(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), startMinutes)
}

/** 计算当前所处阶段与倒计时目标。 */
export function resolveOffworkStatus(now: Date, data: OffworkCardData): OffworkStatus {
  const workDays = normalizeWorkDays(data.workDays)
  const { startMinutes, endMinutes } = workWindow(data)
  const isWorkday = workDays.includes(now.getDay())
  const startAt = atClock(now, startMinutes)
  const endAt = atClock(now, endMinutes)

  if (!isWorkday) {
    return {
      phase: 'rest', label: '休息时间',
      target: nextWorkStart(now, workDays, startMinutes), isWorkday, startAt, endAt,
    }
  }
  if (now.getTime() < startAt.getTime()) {
    return { phase: 'before-work', label: '上班还有', target: startAt, isWorkday, startAt, endAt }
  }
  if (now.getTime() < endAt.getTime()) {
    return { phase: 'working', label: '下班还有', target: endAt, isWorkday, startAt, endAt }
  }
  return {
    phase: 'rest', label: '休息时间',
    target: nextWorkStart(now, workDays, startMinutes), isWorkday, startAt, endAt,
  }
}

/** 毫秒差 → HH:MM:SS（超过 24 小时仍按小时累积，周末会看到 50+ 小时）。 */
export function formatCountdown(ms: number): string {
  const diff = Math.max(0, Math.floor(ms / 1000))
  const hh = Math.floor(diff / 3600)
  const mm = Math.floor((diff % 3600) / 60)
  const ss = diff % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}`
}

/** 距最近一个周五的天数（0 = 今天）。 */
export function daysToFriday(now: Date): number {
  return (5 - now.getDay() + 7) % 7
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m + 1, 0).getDate()
}

/** 距下一个发薪日的天数（0 = 今天）；未配置或非法返回 null。 */
export function daysToPayday(now: Date, payday: number | undefined): number | null {
  if (!payday || !Number.isInteger(payday) || payday < 1 || payday > 31) return null
  const y = now.getFullYear()
  const m = now.getMonth()
  const today = new Date(y, m, now.getDate())
  let target = new Date(y, m, Math.min(payday, daysInMonth(y, m)))
  if (target < today) {
    const ny = m === 11 ? y + 1 : y
    const nm = (m + 1) % 12
    target = new Date(ny, nm, Math.min(payday, daysInMonth(ny, nm)))
  }
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

/** 日收入：显式「每天收入」优先，其次月薪 ÷ 21.75；都未配置返回 null。 */
export function dailyEarning(data: OffworkCardData): number | null {
  const daily = Number(data.dailyIncome)
  if (Number.isFinite(daily) && daily > 0) return daily
  const salary = Number(data.monthlySalary)
  if (Number.isFinite(salary) && salary > 0) return salary / SALARY_DAYS_PER_MONTH
  return null
}

/** 今天已赚金额：仅工作日计算，上班前 0、下班后满额，中间按工作时长线性累积。 */
export function todayEarned(now: Date, data: OffworkCardData): number | null {
  const daily = dailyEarning(data)
  if (daily === null) return null
  const { startMinutes, endMinutes } = workWindow(data)
  const workDays = normalizeWorkDays(data.workDays)
  if (!workDays.includes(now.getDay())) return null
  const startAt = atClock(now, startMinutes).getTime()
  const endAt = atClock(now, endMinutes).getTime()
  const progress = Math.min(1, Math.max(0, (now.getTime() - startAt) / (endAt - startAt)))
  return daily * progress
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

/** 公历固定节日（月 1~12，日）。 */
const SOLAR_FESTIVALS: ReadonlyArray<readonly [number, number, string]> = [
  [1, 1, '元旦'],
  [2, 14, '情人节'],
  [3, 8, '妇女节'],
  [4, 4, '清明'],
  [5, 1, '劳动节'],
  [6, 1, '儿童节'],
  [10, 1, '国庆'],
  [12, 21, '冬至'],
  [12, 24, '平安夜'],
  [12, 25, '圣诞节'],
]

/** 农历节日（月名:日）。 */
const LUNAR_FESTIVALS: Record<string, string> = {
  '正月:1': '春节',
  '正月:15': '元宵',
  '五月:5': '端午',
  '七月:7': '七夕',
  '八月:15': '中秋',
  '九月:9': '重阳',
}

const _lunarFormatter = (() => {
  try {
    return new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' })
  } catch {
    return null
  }
})()

function lunarMonthDay(d: Date): { month: string; day: number } | null {
  if (!_lunarFormatter) return null
  try {
    const parts = _lunarFormatter.formatToParts(d)
    const month = parts.find((p) => p.type === 'month')?.value ?? ''
    const day = Number(parts.find((p) => p.type === 'day')?.value ?? 0)
    return month && Number.isFinite(day) ? { month, day } : null
  } catch {
    return null
  }
}

interface FestivalResult { name: string; days: number; date: Date }
const _festivalCache = new Map<string, FestivalResult>()

/** 下一个节日（公历 + 主要农历节日），缓存按自然日失效。 */
export function nextFestival(now: Date): FestivalResult {
  const key = dateKey(now)
  const cached = _festivalCache.get(key)
  if (cached) return cached

  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let found: FestivalResult | null = null
  for (let offset = 0; offset <= 370; offset += 1) {
    const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset)
    const month = day.getMonth() + 1
    const date = day.getDate()
    const solar = SOLAR_FESTIVALS.find(([m, d]) => m === month && d === date)
    const lunar = lunarMonthDay(day)
    const lunarName = lunar ? LUNAR_FESTIVALS[`${lunar.month}:${lunar.day}`] ?? '' : ''
    const name = solar?.[2] || lunarName
    if (name) {
      found = { name, days: offset, date: day }
      break
    }
  }
  const result = found ?? {
    name: '元旦',
    days: Math.round((new Date(base.getFullYear() + 1, 0, 1).getTime() - base.getTime()) / 86400000),
    date: new Date(base.getFullYear() + 1, 0, 1),
  }
  _festivalCache.set(key, result)
  return result
}

/** 今年已过百分比（0~100，保留整数供调用方格式化）。 */
export function yearProgress(now: Date): number {
  const start = new Date(now.getFullYear(), 0, 1).getTime()
  const end = new Date(now.getFullYear() + 1, 0, 1).getTime()
  return ((now.getTime() - start) / (end - start)) * 100
}

/** 底部统计块：按「显示更多」开关组装，最多 4 块（收入与年进度互斥）。 */
export function buildOffworkStats(now: Date, data: OffworkCardData): OffworkStat[] {
  const list: OffworkStat[] = []
  const show = (flag: boolean | undefined): boolean => flag !== false

  if (show(data.showPayday)) {
    const days = daysToPayday(now, data.payday)
    if (days !== null) list.push({ key: 'payday', label: '发薪', value: String(days), unit: '天' })
  }
  if (show(data.showFriday)) {
    list.push({ key: 'friday', label: '周五', value: String(daysToFriday(now)), unit: '天' })
  }
  if (show(data.showFestival)) {
    const festival = nextFestival(now)
    list.push({ key: 'festival', label: festival.name, value: String(festival.days), unit: '天' })
  }
  const earned = todayEarned(now, data)
  if (show(data.showTodayIncome) && earned !== null) {
    list.push({ key: 'income', label: '今天赚了', value: earned.toFixed(2), unit: '¥', money: true })
  } else if (show(data.showYearProgress)) {
    list.push({ key: 'year', label: '今年已过', value: yearProgress(now).toFixed(1), unit: '%' })
  }
  return list
}
