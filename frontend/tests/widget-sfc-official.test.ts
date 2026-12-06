/**
 * 官方 12 个组件已经全部由 .widget SFC 产物提供：
 * - 校验 Registry 的 loader 指向 SFC；
 * - 校验生成的 -sfc.ts 与 .widget 源文件保持同步；
 * - 在 happy-dom 里真实挂载每个组件，确认不是「只注册不渲染」。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { Window } from 'happy-dom'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { registerHooks } from 'node:module'

const win = new Window({ url: 'http://localhost/' })
const g = globalThis as unknown as Record<string, unknown>
g.window = win
g.document = win.document
g.customElements = win.customElements
g.HTMLElement = win.HTMLElement
g.SVGElement = win.SVGElement
g.Element = win.Element
g.Node = win.Node
g.CustomEvent = win.CustomEvent
g.Event = win.Event
g.localStorage = win.localStorage
g.ResizeObserver = win.ResizeObserver
g.requestAnimationFrame = win.requestAnimationFrame.bind(win)
g.cancelAnimationFrame = win.cancelAnimationFrame.bind(win)
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true })

registerHooks({
  load(url, context, nextLoad) {
    if (url.includes('.css')) return { format: 'module', source: 'export default {}', shortCircuit: true }
    return nextLoad(url, context)
  },
})

const root = new URL('../src/widget-sfc/', import.meta.url)
const { compileWidgetSfc } = await import('../src/widget-sfc/compiler.ts') as typeof import('../src/widget-sfc/compiler.ts')
const { OFFICIAL_WIDGETS } = await import('../src/widgets/official-widgets.ts') as typeof import('../src/widgets/official-widgets.ts')
const { OFFICIAL_SFC_LOADERS } = await import('../src/widget-sfc/official-sfc-widgets.ts') as typeof import('../src/widget-sfc/official-sfc-widgets.ts')

function makeConfig(index: number) {
  return {
    cardId: `card-${index}`,
    widgetId: `also.${index}`,
    instanceId: `inst-${index}`,
    version: '1.0.0',
    title: '测试',
    w: 2,
    h: 2,
    size: 'large' as const,
    layout: { tier: 'large' as const, columns: 2, rows: 2, dimensions: { width: 380, height: 380 }, editing: false, compact: false },
    editing: false,
    compact: false,
    config: { defaults: {}, installation: {}, instance: {}, value: {} },
    data: {},
  }
}

function makeContext(index: number) {
  return {
    widgetId: `also.${index}`,
    instanceId: `inst-${index}`,
    cardId: `card-${index}`,
    platform: 'web' as const,
    permissions: [],
    storage: {
      async get() { return null },
      async set() { /* noop */ },
      async remove() { /* noop */ },
    },
    http: {
      async get() { return {} },
    },
    device: {
      async getLocation() { return { latitude: 22.5, longitude: 114.0, city: '深圳', source: 'fallback' as const } },
      clipboard: { async writeText() { /* noop */ } },
    },
    router: { open() { /* noop */ } },
  }
}

test('官方 SFC 产物与 .widget 源文件同步', async () => {
  for (const [key, load] of Object.entries(OFFICIAL_SFC_LOADERS)) {
    const source = await readFile(new URL(`official/${key}.widget`, root), 'utf8')
    const result = compileWidgetSfc(source, {
      filename: `${key}.widget`,
      runtimeImport: '../runtime/component.ts',
    })
    assert.deepEqual(result.issues, [], `${key}.widget 编译无错误`)
    const generated = await readFile(new URL(`official/${key}-sfc.ts`, root), 'utf8')
    assert.equal(generated, result.code, `${key}-sfc.ts 是最新编译产物`)
    assert.equal(typeof load, 'function')
  }
  assert.equal(OFFICIAL_WIDGETS.length, 12)
})

test('社区组件从发布时预编译产物注册并挂载，旧源码版本不再现场编译', async () => {
  const { ensureCommunityWidget, communityRuntimeTag } = await import('../src/widget-sfc/community-runtime.ts') as typeof import('../src/widget-sfc/community-runtime.ts')
  const { compileWidgetSfc } = await import('../src/widget-sfc/compiler.ts') as typeof import('../src/widget-sfc/compiler.ts')
  const source = await readFile(new URL('official/quote.widget', root), 'utf8')
  const compiled = compileWidgetSfc(source, {
    filename: 'community-quote.widget',
    runtimeImport: '',
    format: 'function',
    tag: 'also-community-quote',
  })
  assert.ok(compiled.code, '发布前由 Studio 编译出函数体')
  const ref = {
    packageId: 'test-package',
    version: 3,
    slug: 'community-quote',
    name: '社区一言',
    tag: 'also-community-quote',
    permissions: [] as string[],
  }
  const runtime = await ensureCommunityWidget(ref, async () => ({
    code: compiled.code,
    format: 'function',
    sourceSha256: 'aa11bb22cc33',
  }))
  assert.ok(runtime.tag.startsWith('also-community-community-quote-v3-'))
  assert.ok(win.customElements.get(runtime.tag), '动态注册了自定义元素')

  await assert.rejects(
    () => ensureCommunityWidget({ ...ref, version: 4 }, async () => source),
    /缺少预编译运行时/,
    '只有源码的旧版本不得在导航运行时现场编译',
  )

  const element = win.document.createElement(runtime.tag) as unknown as {
    context?: unknown
    config?: unknown
    onWidgetCreate?: () => void
    onWidgetMount?: () => void
    onWidgetActivate?: () => void
    onWidgetUnmount?: () => void
    onWidgetDestroy?: () => void
  }
  element.context = makeContext(90)
  element.config = makeConfig(90)
  win.document.body.appendChild(element)
  element.onWidgetCreate?.()
  element.onWidgetMount?.()
  element.onWidgetActivate?.()
  await new Promise((resolve) => setTimeout(resolve, 30))
  const shadow = element.shadowRoot as ShadowRoot | null
  assert.ok((shadow?.childNodes.length ?? 0) > 0, '社区组件已渲染出内容')
  element.onWidgetUnmount?.()
  element.onWidgetDestroy?.()
  element.remove()
})

test('预编译产物：运行时直接执行，不再进入 SFC 编译器', async () => {
  const { ensureCommunityWidget, communityRuntimeTag } = await import('../src/widget-sfc/community-runtime.ts') as typeof import('../src/widget-sfc/community-runtime.ts')
  const source = await readFile(new URL('official/quote.widget', root), 'utf8')
  const compiledResult = compileWidgetSfc(source, {
    filename: 'precompiled-quote.widget',
    runtimeImport: '',
    format: 'function',
  })
  assert.equal(compiledResult.issues.length, 0)
  assert.ok(compiledResult.code)

  const ref = {
    packageId: 'test-precompiled-package',
    version: 7,
    slug: 'precompiled-quote',
    name: '预编译一言',
    tag: 'also-precompiled-quote',
    permissions: [] as string[],
  }
  const runtime = await ensureCommunityWidget(ref, async () => ({
    code: compiledResult.code,
    format: 'function' as const,
  }))
  assert.equal(runtime.tag, communityRuntimeTag(ref, compiledResult.code))
  assert.ok(win.customElements.get(runtime.tag), '预编译产物注册了自定义元素')
  assert.equal(runtime.manifest.tag, runtime.tag, '运行时会覆盖为安装级唯一 tag')
  const element = win.document.createElement(runtime.tag) as unknown as {
    context?: unknown
    config?: unknown
    onWidgetCreate?: () => void
    onWidgetMount?: () => void
  }
  element.context = makeContext(91)
  element.config = makeConfig(91)
  win.document.body.appendChild(element)
  element.onWidgetCreate?.()
  element.onWidgetMount?.()
  await new Promise((resolve) => setTimeout(resolve, 30))
  assert.ok((element.shadowRoot?.childNodes.length ?? 0) > 0, '预编译组件已渲染')
  element.remove()
})

test('后台系统组件种子：9 个 .widget 源码都能动态编译并注册', async () => {
  const { ensureCommunityWidget } = await import('../src/widget-sfc/community-runtime.ts') as typeof import('../src/widget-sfc/community-runtime.ts')
  const catalogPath = fileURLToPath(new URL('../../backend/src/app/widgets/system_widgets.json', import.meta.url))
  const payload = JSON.parse(await readFile(catalogPath, 'utf8')) as {
    items: Array<{
      id: string
      slug: string
      name: string
      tag: string
      permissions: string[]
      source: string
      compiled?: string
    }>
  }
  assert.equal(payload.items.length, 9)
  for (const item of payload.items) {
    assert.ok(item.compiled, `${item.slug} 已预编译`)
    const runtime = await ensureCommunityWidget({
      packageId: item.id,
      version: 1,
      slug: item.slug,
      name: item.name,
      tag: item.tag,
      permissions: item.permissions,
    }, async () => item.compiled
      ? { code: item.compiled, format: 'function' as const }
      : item.source)
    assert.ok(runtime.manifest.name, '后台组件 Manifest 有名称')
    assert.ok(runtime.tag.startsWith(`also-community-${item.slug}-v1-`))
  }
})

test('官方 12 个组件真实挂载并渲染（bigclock 除外：依赖 flipclock 浏览器主题）', async () => {
  const { loadWidget, resolveWidgetResult } = await import('../src/widgets/registry.ts') as typeof import('../src/widgets/registry.ts')
  for (const [index, definition] of OFFICIAL_WIDGETS.entries()) {
    if (definition.key === 'bigclock') continue
    const resolved = resolveWidgetResult(definition.key)
    assert.equal(resolved.ok, true, `${definition.key} 可解析`)
    if (!resolved.ok) continue
    await loadWidget(resolved.widget)
    const element = win.document.createElement(definition.tag) as unknown as Record<string, unknown> & {
      context?: unknown
      config?: unknown
      onWidgetCreate?: () => void
      onWidgetMount?: () => void
      onWidgetActivate?: () => void
      onWidgetUnmount?: () => void
      onWidgetDestroy?: () => void
    }
    element.context = makeContext(index)
    element.config = makeConfig(index)
    win.document.body.appendChild(element)
    element.onWidgetCreate?.()
    element.onWidgetMount?.()
    element.onWidgetActivate?.()
    await new Promise((resolve) => setTimeout(resolve, 30))
    const shadow = element.shadowRoot as ShadowRoot | null
    assert.ok(shadow, `${definition.key} 有 shadowRoot`)
    assert.ok((shadow?.childNodes.length ?? 0) > 0, `${definition.key} 已渲染出内容`)
    element.onWidgetUnmount?.()
    element.onWidgetDestroy?.()
    element.remove()
  }
})
