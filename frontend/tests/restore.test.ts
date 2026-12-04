/**
 * 登录配置 + 云端恢复意图的单测（node --test，无 DOM / 无网络 / 无 SDK）。
 *
 * 覆盖：
 *  - resolveLogtoConfig：内联公开默认值、VITE_* 覆盖优先级、redirectUri 无 fragment、
 *    scopes 拆分、enabled 判定；
 *  - restoreIntent：mark/consume 幂等、TTL 过期、损坏数据、清空、
 *    普通打开（无意图）不误触发。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveLogtoConfig, DEFAULT_LOGTO_ENDPOINT, DEFAULT_LOGTO_APP_ID,
} from '../src/config.ts'
import {
  markRestoreIntent, hasRestoreIntent, consumeRestoreIntent, clearRestoreIntent,
  shouldRestoreRoute, RESTORE_INTENT_TTL_MS,
} from '../src/services/auth/restoreIntent.ts'
import { oauthCallbackUrl } from '../src/services/auth/callback.ts'
import { memoryStorage } from '../src/services/safekeep/storage.ts'

// --------------------------------------------------------------------------- #
// Logto 配置解析
// --------------------------------------------------------------------------- #

test('内联 Logto 公开默认值生效（无需任何 VITE_* 即可登录配置）', () => {
  const c = resolveLogtoConfig({}, 'https://liaozhimingandy.github.io')
  assert.equal(c.endpoint, DEFAULT_LOGTO_ENDPOINT)
  assert.equal(c.appId, DEFAULT_LOGTO_APP_ID)
  assert.equal(c.endpoint, 'https://account.alsoapp.com')
  // Pages 子路径：BASE_URL 默认 '/' → 回调落站点根（hash 路由无 fragment，符合 OAuth）
  assert.equal(c.redirectUri, 'https://liaozhimingandy.github.io/')
  assert.equal(c.enabled, true)
  assert.ok(!c.redirectUri.includes('#'))
})

test('GitHub Pages 子路径部署：redirectUri 落到 /tools/，无 #', () => {
  const c = resolveLogtoConfig({ BASE_URL: '/tools/' }, 'https://liaozhimingandy.github.io')
  assert.equal(c.redirectUri, 'https://liaozhimingandy.github.io/tools/')
  assert.equal(c.postLogoutRedirectUri, c.redirectUri) // 未单独配置时同回调
  assert.ok(!c.redirectUri.includes('#'))
})

test('VITE_* 覆盖内联默认值，endpoint 去尾斜杠', () => {
  const c = resolveLogtoConfig(
    {
      VITE_LOGTO_ENDPOINT: 'https://custom.logto.app/oidc/',
      VITE_LOGTO_APP_ID: 'custom-app-id',
      VITE_LOGTO_RESOURCE: 'https://api.example.com',
      VITE_LOGTO_REDIRECT_URI: 'https://x.github.io/tools/',
      VITE_LOGTO_POST_LOGOUT_REDIRECT_URI: 'https://x.github.io/',
      VITE_LOGTO_SCOPES: 'email, profile ,custom:scope',
    },
    'https://ignored.example.com',
  )
  assert.equal(c.endpoint, 'https://custom.logto.app/oidc')
  assert.equal(c.appId, 'custom-app-id')
  assert.equal(c.resource, 'https://api.example.com')
  assert.equal(c.redirectUri, 'https://x.github.io/tools/') // 显式配置优先于拼装
  assert.equal(c.postLogoutRedirectUri, 'https://x.github.io/')
  assert.deepEqual(c.scopes, ['email', 'profile', 'custom:scope'])
  assert.equal(c.enabled, true)
})

test('无 origin 且无显式 redirectUri 时降级为未启用（Node/SSR 安全）', () => {
  const c = resolveLogtoConfig({}, '')
  assert.equal(c.redirectUri, '')
  assert.equal(c.enabled, false) // endpoint/appId 有，但缺回调 → 不可登录
})

test('VITE_LOGTO_DISABLED=1 显式关闭 Logto（本地测试后端）', () => {
  const c = resolveLogtoConfig({ VITE_LOGTO_DISABLED: '1' }, 'http://127.0.0.1:8003')
  assert.equal(c.enabled, false)
  assert.equal(c.endpoint, DEFAULT_LOGTO_ENDPOINT)
  assert.equal(c.redirectUri, 'http://127.0.0.1:8003/')
})

// --------------------------------------------------------------------------- #
// 云端恢复意图
// --------------------------------------------------------------------------- #

test('恢复意图：mark 后存在，consume 读取一次即清除（幂等/防重复拉取）', () => {
  const s = memoryStorage()
  assert.equal(hasRestoreIntent(s, 1000), false) // 普通打开：无意图
  markRestoreIntent(s, 1000)
  assert.equal(hasRestoreIntent(s, 1001), true)
  assert.equal(consumeRestoreIntent(s, 1002), true) // 第一次消费成功
  assert.equal(consumeRestoreIntent(s, 1003), false) // 再消费为空 → 不会重复覆盖
  assert.equal(hasRestoreIntent(s, 1004), false)
})

test('恢复意图：超过 TTL 视为过期，且消费时一并清理', () => {
  const s = memoryStorage()
  markRestoreIntent(s, 1000)
  assert.equal(hasRestoreIntent(s, 1000 + RESTORE_INTENT_TTL_MS), true) // 边界内有效
  assert.equal(hasRestoreIntent(s, 1000 + RESTORE_INTENT_TTL_MS + 1), false) // 过期
  assert.equal(consumeRestoreIntent(s, 1000 + RESTORE_INTENT_TTL_MS + 1), false)
  assert.equal(hasRestoreIntent(s, 1000), false) // 已被清理
})

test('恢复意图：时钟回拨（now < at）判为无效，防伪造', () => {
  const s = memoryStorage()
  markRestoreIntent(s, 5000)
  assert.equal(hasRestoreIntent(s, 4000), false)
})

test('恢复意图：损坏 / 非对象 / 缺字段的 JSON 一律拒绝并清理，不污染状态', () => {
  const s = memoryStorage()
  s.setItem('sk.cloudRestoreIntent', 'not-json')
  assert.equal(hasRestoreIntent(s, 1000), false)
  assert.equal(consumeRestoreIntent(s, 1000), false)

  s.setItem('sk.cloudRestoreIntent', JSON.stringify({ foo: 'bar' }))
  assert.equal(hasRestoreIntent(s, 1000), false) // 缺 at 字段

  s.setItem('sk.cloudRestoreIntent', JSON.stringify({ at: 'soon' }))
  assert.equal(hasRestoreIntent(s, 1000), false) // at 非数字
})

test('恢复意图：clear 直接清除（登录失败 / 取消恢复时用）', () => {
  const s = memoryStorage()
  markRestoreIntent(s, 1000)
  clearRestoreIntent(s)
  assert.equal(hasRestoreIntent(s, 1000), false)
})

// --------------------------------------------------------------------------- #
// OAuth 回调 URL：hash 路由补 fragment 后不能污染 SDK 解析的 state
// 回归根因：createWebHashHistory() 在模块导入阶段把 /tools/?code=..&state=xyz
// 补成 /tools/?code=..&state=xyz#/；@logto/js 用 split('?') 解析整段尾部，
// 于是 state='xyz#/' 校验失败 → 登录态为 false → 云端恢复链路断裂。
// --------------------------------------------------------------------------- #

/** 复刻 @logto/js parseUriParameters 的字符串切分行为，用于验证污染确实存在。 */
function sdkState(href: string): string | null {
  return new URLSearchParams(href.split('?')[1] ?? '').get('state')
}

test('oauthCallbackUrl：剥掉 fragment，state 与 code 保持原值', () => {
  const href = 'http://localhost:5173/tools/?code=abc123&state=xyz789#/'
  const clean = oauthCallbackUrl(href)
  assert.equal(clean, 'http://localhost:5173/tools/?code=abc123&state=xyz789')
  assert.ok(!clean.includes('#'))
  assert.equal(sdkState(clean), 'xyz789')
  assert.equal(new URLSearchParams(clean.split('?')[1]).get('code'), 'abc123')
})

test('oauthCallbackUrl：未污染的 href 反例（证明修复不是空操作）', () => {
  const href = 'http://localhost:5173/tools/?code=abc123&state=xyz789#/'
  assert.equal(sdkState(href), 'xyz789#/') // 直接传 window.location.href 必然 state_mismatched
  assert.notEqual(sdkState(href), 'xyz789')
})

test('oauthCallbackUrl：回调带 #/safekeep、带额外 query、线上 Pages 均正确', () => {
  const cases: Array<[string, string]> = [
    ['http://localhost:5173/tools/?code=c&state=s#/safekeep', 'http://localhost:5173/tools/?code=c&state=s'],
    ['https://liaozhimingandy.github.io/tools/?code=c&state=s&iss=x#/', 'https://liaozhimingandy.github.io/tools/?code=c&state=s&iss=x'],
    ['http://localhost:5173/tools/?state=s&code=c#/', 'http://localhost:5173/tools/?state=s&code=c'],
  ]
  for (const [href, expected] of cases) {
    assert.equal(oauthCallbackUrl(href), expected)
    assert.equal(sdkState(oauthCallbackUrl(href)), 's')
  }
})

// --------------------------------------------------------------------------- #
// 回调落地后的路由归位判定
// 回归：回调 URL 的 hash 形态不稳定（router 会补 '#/'、Logto 可能保留原 hash），
// 因此只要不在锦囊页，一律归位到锦囊，避免停在门户导致续做视图根本没挂载。
// --------------------------------------------------------------------------- #

test('shouldRestoreRoute：回调落在站点根 / 门户时需要归位', () => {
  assert.equal(shouldRestoreRoute(''), true)
  assert.equal(shouldRestoreRoute('/'), true)
  assert.equal(shouldRestoreRoute('#/'), true)
})

test('shouldRestoreRoute：其它子页也要归位，已在锦囊页则跳过', () => {
  assert.equal(shouldRestoreRoute('#/safekeep'), false)
  assert.equal(shouldRestoreRoute('#/safekeep?tab=x'), false)
  assert.equal(shouldRestoreRoute('#/404'), true)
  assert.equal(shouldRestoreRoute('#/'), true)
})
