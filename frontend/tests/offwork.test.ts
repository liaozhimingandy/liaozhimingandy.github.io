/**
 * 下班 / 休息倒计时纯逻辑测试。
 *
 * 重点回归：旧实现在 18:00 之后仍显示「下班还有」，现在必须切到休息态，
 * 并倒计时到下一个工作日上班时刻。
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildOffworkStats,
  daysToPayday,
  formatCountdown,
  nextFestival,
  normalizeWorkDays,
  resolveOffworkStatus,
  todayEarned,
} from '../src/navigation/offwork.ts'

const at = (y: number, m: number, d: number, hh = 0, mm = 0, ss = 0): Date =>
  new Date(y, m - 1, d, hh, mm, ss)

test('休息态：工作日下班后 → 休息时间，倒计时到明天上班', () => {
  const now = at(2026, 12, 2, 21, 37, 0) // 周三 21:37
  const status = resolveOffworkStatus(now, { workStartTime: '09:00', offworkTime: '18:00' })
  assert.equal(status.phase, 'rest')
  assert.equal(status.label, '休息时间')
  assert.equal(status.target.getTime(), at(2026, 12, 3, 9, 0, 0).getTime())
  assert.equal(formatCountdown(status.target.getTime() - now.getTime()), '11:23:00')
})

test('上班前 / 工作中：文案与目标时刻正确', () => {
  const before = resolveOffworkStatus(at(2026, 12, 2, 8, 0), {})
  assert.equal(before.phase, 'before-work')
  assert.equal(before.target.getTime(), at(2026, 12, 2, 9, 0).getTime())

  const working = resolveOffworkStatus(at(2026, 12, 2, 10, 0), {})
  assert.equal(working.phase, 'working')
  assert.equal(working.label, '下班还有')
  assert.equal(working.target.getTime(), at(2026, 12, 2, 18, 0).getTime())
})

test('周末休息：倒计时滚动到下周一上班', () => {
  const now = at(2026, 12, 5, 12, 0) // 周六
  const status = resolveOffworkStatus(now, {})
  assert.equal(status.phase, 'rest')
  assert.equal(status.target.getTime(), at(2026, 12, 7, 9, 0).getTime())
  assert.equal(formatCountdown(status.target.getTime() - now.getTime()), '45:00:00')
})

test('自定义工作日：只休周日时，周日上班、周一休息', () => {
  const sunday = resolveOffworkStatus(at(2026, 12, 6, 10, 0), { workDays: [0] })
  assert.equal(sunday.phase, 'working')
  assert.equal(sunday.target.getTime(), at(2026, 12, 6, 18, 0).getTime())

  const monday = resolveOffworkStatus(at(2026, 12, 7, 10, 0), { workDays: [0] })
  assert.equal(monday.phase, 'rest')
  assert.equal(monday.target.getTime(), at(2026, 12, 13, 9, 0).getTime())
})

test('工作日归一：去重、钳制，空配置回落周一至周五', () => {
  assert.deepEqual(normalizeWorkDays([5, 1, 1, 7, -1, 3]), [1, 3, 5])
  assert.deepEqual(normalizeWorkDays([]), [1, 2, 3, 4, 5])
  assert.deepEqual(normalizeWorkDays('bad'), [1, 2, 3, 4, 5])
})

test('下一个节日：12 月 2 日 → 冬至 19 天', () => {
  const festival = nextFestival(at(2026, 12, 2, 12, 0))
  assert.equal(festival.name, '冬至')
  assert.equal(festival.days, 19)
})

test('今天收入：下班后满额；每天收入优先于月薪折算', () => {
  const data = { dailyIncome: 1000, workStartTime: '09:00', offworkTime: '18:00' }
  assert.equal(todayEarned(at(2026, 12, 2, 21, 37), data), 1000)
  const noon = todayEarned(at(2026, 12, 2, 12, 0), data)
  assert.ok(noon !== null && Math.abs(noon - 1000 / 3) < 0.01)

  assert.equal(todayEarned(at(2026, 12, 2, 21, 37), { monthlySalary: 21750 }), 1000)
  assert.equal(todayEarned(at(2026, 12, 5, 12, 0), data), null, '非工作日不算今天收入')
})

test('统计块：开关生效、收入与年进度互斥、发薪日计算', () => {
  const now = at(2026, 12, 2, 21, 37)
  const stats = buildOffworkStats(now, {
    dailyIncome: 1000, payday: 10,
    showFriday: false, showFestival: false, showYearProgress: true,
  })
  assert.deepEqual(stats.map((s) => s.key), ['payday', 'income'])
  assert.equal(stats[0].value, String(daysToPayday(now, 10)))

  const fallback = buildOffworkStats(now, { showFriday: false, showFestival: false })
  assert.deepEqual(fallback.map((s) => s.key), ['year'], '无收入配置时回退年进度')
})
