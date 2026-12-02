/**
 * favicon 加载优化测试：
 *  - 失败缓存（faviconCache）：标记/查询/成功清除；
 *  - 探测竞速（resolveFavicon）：并行探测按链序取第一个成功，挂起候选超时不阻塞；
 *  - 渲染层回退（useFaviconFallback）：onerror 逐级切换、全失败回退首字母、失败写持久缓存。
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resetFailures, isRecentFailure, markFailure, markSuccess, FAIL_TTL } from '../src/navigation/faviconCache.ts'
import { resolveFavicon } from '../src/navigation/metadata.ts'
import { useFaviconFallback } from '../src/navigation/faviconRuntime.ts'

/** Image 桩：按模式模拟加载结果（链首失败其余成功 / 全部挂起永不回调）。 */
const instances: Array<{ src: string }> = []
class FakeImage {
  static mode: 'head-fails' | 'all-hang' = 'head-fails'
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  naturalWidth = 10
  #raw = ''
  constructor() { instances.push(this as never) }
  get src(): string { return this.#raw }
  set src(v: string) {
    this.#raw = v
    if (!v) return
    if (FakeImage.mode === 'all-hang') return // 挂起：模拟被墙站点连接超时，不触发 onload/onerror
    // 服务端固化源失败：模拟「host 未固化，后端 404」→ 回退聚合源链（方案 A 链首语义）
    if (v.includes('/v1/favicon')) { setTimeout(() => this.onerror?.(), 5); return }
    if (v.includes('favicon.cccyun.cc')) { setTimeout(() => this.onerror?.(), 5); return }
    setTimeout(() => this.onload?.(), 5)
  }
}

function withFakeImage(mode: FakeImage['mode'], fn: () => Promise<void> | void): Promise<void> | void {
  const real = globalThis.Image
  FakeImage.mode = mode
  globalThis.Image = FakeImage as unknown as typeof Image
  try {
    const r = fn()
    if (r instanceof Promise) return r.finally(() => { globalThis.Image = real })
    globalThis.Image = real
    return
  } catch (e) {
    globalThis.Image = real
    throw e
  }
}

test('favicon 失败缓存：标记即视为近期失败，成功后清除', () => {
  resetFailures()
  assert.equal(isRecentFailure('https://x.com/favicon.ico'), false)
  markFailure('https://x.com/favicon.ico')
  assert.equal(isRecentFailure('https://x.com/favicon.ico'), true)
  markSuccess('https://x.com/favicon.ico')
  assert.equal(isRecentFailure('https://x.com/favicon.ico'), false)
})

test('resolveFavicon 并行竞速：按链序取第一个成功者，不被挂起候选拖死', async () => {
  resetFailures()
  await withFakeImage('head-fails', async () => {
    // 链首服务端固化源（桩模拟 404）失败 → 站点 apple-touch-icon 成功即返回；cccyun 失败不影响
    const found = await resolveFavicon('https://race.example.com/', undefined, 100)
    assert.ok(found?.includes('apple-touch-icon'), `应落到站点高清图标，实际 ${found}`)
    assert.equal(isRecentFailure(found!), false, '成功候选不应留下失败记录')
  })
})

test('resolveFavicon：全部候选挂起时超时返回 undefined（不长时间阻塞）', async () => {
  resetFailures()
  await withFakeImage('all-hang', async () => {
    const t0 = Date.now()
    const found = await resolveFavicon('https://hang.example.com/', undefined, 80)
    const elapsed = Date.now() - t0
    assert.equal(found, undefined)
    assert.ok(elapsed < 1000, `竞速应在单候选超时量级返回，实际 ${elapsed}ms`)
  })
})

test('resolveFavicon：近期失败的候选被跳过，不再重复探测', async () => {
  resetFailures()
  await withFakeImage('head-fails', async () => {
    markFailure('https://favicon.cccyun.cc/skip.example.com')
    instances.length = 0
    await resolveFavicon('https://skip.example.com/', undefined, 100)
    const probed = instances.map((i) => i.src)
    assert.ok(!probed.some((s) => s.includes('favicon.cccyun.cc')), '链首近期失败应被跳过')
    assert.ok(probed.length > 0, '仍有其余候选参与探测')
  })
})

test('渲染层回退：onerror 逐级切换，全失败回退文字阶段，失败写持久缓存', () => {
  resetFailures()
  const favicon = useFaviconFallback()
  const url = 'https://render.example.com/'
  const first = favicon.view(url)
  assert.ok(first.src.includes('/v1/favicon'), '首渲染取链首候选（服务端固化源）')
  assert.equal(first.phase, 'loading', '首渲染为骨架图阶段')
  favicon.onError(url)
  const second = favicon.view(url)
  assert.ok(second.src && second.src.includes('apple-touch-icon'), '服务端未固化回退站点高清图标')
  assert.equal(second.phase, 'loading', '切换候选后仍在加载阶段')
  assert.equal(isRecentFailure(first.src), true, '失败候选写入持久缓存')
  // 连续失败直到链耗尽（每次 onError 后触发一次重渲染取新 src，对齐真实组件行为）
  for (let i = 0; i < 8; i++) {
    favicon.onError(url)
    favicon.view(url)
  }
  const exhausted = favicon.view(url)
  assert.equal(exhausted.src, '', '候选全部失败后无 src（组件显示文字图标）')
  assert.equal(exhausted.phase, 'text', '候选全部失败进入文字阶段')
  // onload 成功进入图片阶段并清除持久失败记录
  resetFailures()
  const again = useFaviconFallback()
  const okView = again.view(url)
  again.onLoad(url)
  assert.equal(again.view(url).phase, 'ok', 'load 成功进入图片展示阶段')
  assert.equal(isRecentFailure(okView.src), false, 'load 成功应清除失败记录')
})

test('渲染层三态：自定义图标也走统一视图（自定义失败回退候选链）', () => {
  resetFailures()
  const favicon = useFaviconFallback()
  const url = 'https://custom.example.com/'
  const custom = 'data:image/png;base64,broken'
  const v1 = favicon.view(url, custom)
  assert.equal(v1.src, custom, '自定义图标优先')
  favicon.onError(url)
  const v2 = favicon.view(url, custom)
  assert.ok(v2.src && !v2.src.startsWith('data:'), '自定义失败回退候选链')
})

test('失败缓存统一短 TTL（30 分钟防毒化），成功即清除', () => {
  resetFailures()
  assert.equal(FAIL_TTL, 30 * 60 * 1000, '失败缓存 TTL 为 30 分钟')
  markFailure('https://hang.example.com/f.ico')
  assert.equal(isRecentFailure('https://hang.example.com/f.ico'), true, '失败在期内被跳过')
  markSuccess('https://hang.example.com/f.ico')
  assert.equal(isRecentFailure('https://hang.example.com/f.ico'), false, '成功即清除')
})

test('初始模式：极简空状态（无图标空 Dock）与默认状态（内置分类）均可生成', async () => {
  const { createEmptyState, createDefaultState } = await import('../src/navigation/defaults.ts')
  const empty = createEmptyState()
  assert.equal(empty.boards.length, 1, '极简模式只有一个画布')
  assert.equal(empty.boards[0]!.cards.length, 0, '极简模式画布无预置图标')
  assert.equal(empty.settings.dockLinks.length, 0, '极简模式 Dock 为空')
  const full = createDefaultState()
  assert.ok(full.boards.length >= 2, '默认模式含多个分类画布')
  assert.ok(full.boards.some((b) => b.cards.length > 0), '默认模式画布有预置图标')
})

test('壁纸明暗检测：亮渐变判 light、暗渐变判 dark，蒙层压暗补偿', async () => {
  const { detectWallpaperTone, resetToneCache } = await import('../src/navigation/wallpaperTone.ts')
  resetToneCache()
  // 素纸（近白）→ 亮壁纸
  assert.equal(await detectWallpaperTone('linear-gradient(135deg,#fdfbfb 0%,#ebedee 100%)', 0), 'light')
  // 极光（深色）→ 暗壁纸
  assert.equal(await detectWallpaperTone('linear-gradient(135deg,#0f2027 0%,#2c5364 100%)', 0), 'dark')
  // 晚霞（亮）无蒙层 → light；叠加 0.4 黑蒙层后被压暗 → dark
  assert.equal(await detectWallpaperTone('linear-gradient(135deg,#ff9a9e 0%,#f6d365 100%)', 0), 'light')
  assert.equal(await detectWallpaperTone('linear-gradient(135deg,#ff9a9e 0%,#f6d365 100%)', 0.4), 'dark')
  // 未知格式回退 dark（白字历史观感）
  assert.equal(await detectWallpaperTone('not-a-wallpaper', 0), 'dark')
})

test('onLoad naturalWidth=0：占位假图（灰圈 f SVG）视为失败切下一候选', () => {
  resetFailures()
  const favicon = useFaviconFallback()
  const url = 'https://fake.example.com/'
  const first = favicon.view(url)
  assert.ok(first.src.includes('/v1/favicon'), '首候选服务端固化源')
  favicon.onError(url) // 服务端未固化（桩模拟 404）→ 回退站点高清图标
  const iconView = favicon.view(url)
  assert.ok(iconView.src.includes('apple-touch-icon'), '回退候选站点高清图标')
  favicon.onLoad(url, 0) // 占位 SVG 无固有尺寸（请求 200 onload 成功但 naturalWidth=0）
  const second = favicon.view(url)
  assert.ok(second.src.includes('/favicon.ico'), '占位假图自动切到下一候选')
  assert.equal(isRecentFailure(iconView.src), true, '占位候选写入失败缓存不再重试')
  favicon.onLoad(url, 32) // 真实图标有固有尺寸
  assert.equal(favicon.view(url).phase, 'ok', '真实图标正常进入展示阶段')
})

test('历史数据手填 favicon.im 直链即使有固有尺寸也判为占位假图，最终回退名称文字', () => {
  resetFailures()
  const favicon = useFaviconFallback()
  const url = 'https://legacy.example.com/'
  const custom = 'https://favicon.im/legacy.example.com?larger=true'
  const view = favicon.view(url, custom)
  assert.equal(view.src, custom, '历史自定义图标仍是链首')
  favicon.onLoad(url, 100) // 占位 SVG 带 width/height，naturalWidth 也能 >0
  const next = favicon.view(url, custom)
  assert.ok(!next.src.includes('favicon.im'), 'favicon.im 直链被识别为假图并跳过')
  assert.equal(isRecentFailure(custom), true, '假图写入失败缓存')
})
