/**
 * P1 真实运行时集成测试：
 * - happy-dom 提供浏览器 DOM；
 * - Vite SSR 加载真实 LitWidgetCell.vue / 官方 Lit 组件；
 * - Vue createApp 真实挂载；
 * - 覆盖挂载、Context/Config 注入、来源校验、多实例隔离、生命周期与卸载。
 */
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { Window } from 'happy-dom'
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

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

const { createApp, defineComponent, h, nextTick } = await import('vue')
const { registerHooks } = await import('node:module')
registerHooks({
  load(url, context, nextLoad) {
    if (url.includes('.css')) {
      return { format: 'module', source: 'export default {}', shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})
const { parse, compileScript } = await import('@vue/compiler-sfc')
const hostSourcePath = fileURLToPath(new URL('../src/navigation/components/LitWidgetCell.vue', import.meta.url))
const generatedHostPath = fileURLToPath(new URL('../src/navigation/components/.LitWidgetCell.p1-generated.ts', import.meta.url))
const hostSource = readFileSync(hostSourcePath, 'utf8')
const { descriptor, errors } = parse(hostSource, { filename: 'LitWidgetCell.vue' })
assert.deepEqual(errors, [], 'SFC 必须可解析')
const compiledHost = compileScript(descriptor, { id: 'lit-widget-cell-p1', inlineTemplate: true })
writeFileSync(generatedHostPath, compiledHost.content, 'utf8')

const noteModule = await import(pathToFileURL(fileURLToPath(new URL('../src/widgets/also-note.ts', import.meta.url))).href) as { AlsoNote: any }
const hostModule = await import(pathToFileURL(generatedHostPath).href + `?p1=${Date.now()}`) as { default: any }
const LitWidgetCell = hostModule.default
const AlsoNote = noteModule.AlsoNote

const lifecycle = {
  create: 0,
  mount: 0,
  activate: 0,
  update: 0,
  deactivate: 0,
  unmount: 0,
  destroy: 0,
  sequence: [] as string[],
}
function lifecycleHook(name: string, hook: string): void {
  const handler = function handler(this: any): void {
    lifecycle[name as keyof typeof lifecycle] = (lifecycle[name as keyof typeof lifecycle] as number) + 1
    lifecycle.sequence.push(hook)
    if (name === 'mount') this.setAttribute('data-lifecycle-mounted', 'true')
    if (name === 'unmount') this.setAttribute('data-lifecycle-mounted', 'false')
  }
  AlsoNote.prototype[hook] = handler
}
lifecycleHook('create', 'onWidgetCreate')
lifecycleHook('mount', 'onWidgetMount')
lifecycleHook('activate', 'onWidgetActivate')
AlsoNote.prototype.onWidgetUpdate = function onWidgetUpdate(): void {
  lifecycle.update += 1
  lifecycle.sequence.push('onWidgetUpdate')
}
lifecycleHook('deactivate', 'onWidgetDeactivate')
lifecycleHook('unmount', 'onWidgetUnmount')
lifecycleHook('destroy', 'onWidgetDestroy')

function noteCard(id: string, notes: Array<{ id: string; text: string; createdAt: number }> = []) {
  return {
    id,
    kind: 'widget' as const,
    widget: 'note' as const,
    widgetId: 'also.note',
    widgetVersion: '1.0.0',
    title: `备忘录 ${id}`,
    w: 2,
    h: 1,
    size: 'medium' as const,
    data: { notes },
  }
}

function mountHost(cards: ReturnType<typeof noteCard>[]): {
  container: any
  app: any
  updates: Map<string, Record<string, unknown>>
} {
  const container = win.document.createElement('div')
  win.document.body.appendChild(container)
  const updates = new Map<string, Record<string, unknown>>()
  const Root = defineComponent({
    setup: () => () => h('div', cards.map((card) => h(LitWidgetCell, {
      key: card.id,
      card,
      onUpdateData: (data: Record<string, unknown>) => updates.set(card.id, data),
    }))),
  })
  const app = createApp(Root)
  app.mount(container)
  return { container, app, updates }
}

function resetLifecycle(): void {
  lifecycle.create = 0
  lifecycle.mount = 0
  lifecycle.activate = 0
  lifecycle.update = 0
  lifecycle.deactivate = 0
  lifecycle.unmount = 0
  lifecycle.destroy = 0
  lifecycle.sequence.length = 0
}

async function waitFor(check: () => boolean, timeoutMs = 5000): Promise<void> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (check()) return
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error('waitFor timeout')
}

after(async () => {
  try {
    unlinkSync(generatedHostPath)
  } catch {
    // 生成文件可能已被清理
  }
  await win.happyDOM.close()
})

test('Vue + Lit 真实挂载：Context/Config/Data 注入与卸载', async () => {
  resetLifecycle()
  const card = noteCard('card-a', [{ id: 'n1', text: 'hello', createdAt: 1 }])
  const { container, app } = mountHost([card])
  await waitFor(() => !!container.querySelector('also-note'))
  const element = container.querySelector('also-note') as any
  assert.ok(element, 'Lit Custom Element 已渲染')
  assert.ok(element.context, 'Context 已注入')
  assert.equal(element.context.widgetId, 'also.note')
  assert.equal(element.context.cardId, 'card-a')
  assert.ok(element.context.instanceId.startsWith('wi-'), 'Host 创建实例身份')
  assert.equal(element.config.cardId, 'card-a')
  assert.equal(element.config.widgetId, 'also.note')
  assert.equal(element.config.instanceId, element.context.instanceId)
  assert.equal(element.config.version, '1.0.0')
  assert.deepEqual(element.config.data.notes.map((n: any) => n.text), ['hello'])
  assert.equal(lifecycle.create, 1, 'onWidgetCreate 被 Host 调用')
  assert.equal(lifecycle.mount, 1, 'onWidgetMount 被 Host 调用')
  assert.equal(lifecycle.activate, 1, 'onWidgetActivate 被 Host 调用')
  assert.equal(element.getAttribute('data-lifecycle-mounted'), 'true')

  app.unmount()
  await nextTick()
  assert.deepEqual(lifecycle.sequence, [
    'onWidgetCreate', 'onWidgetMount', 'onWidgetActivate',
    'onWidgetDeactivate', 'onWidgetUnmount', 'onWidgetDestroy',
  ], '生命周期顺序符合 P1 契约')
  assert.equal(lifecycle.unmount, 1, 'onWidgetUnmount 被 Host 调用')
  assert.equal(lifecycle.destroy, 1, 'onWidgetDestroy 被 Host 调用')
  assert.equal(container.querySelector('also-note'), null)
})

test('多实例隔离：instanceId/cardId 不同，更新只落到来源卡片', async () => {
  resetLifecycle()
  const cardA = noteCard('card-a', [{ id: 'a', text: 'A', createdAt: 1 }])
  const cardB = noteCard('card-b', [{ id: 'b', text: 'B', createdAt: 1 }])
  const { container, app, updates } = mountHost([cardA, cardB])
  await waitFor(() => container.querySelectorAll('also-note').length === 2)
  const elements = [...container.querySelectorAll('also-note')] as any[]
  const a = elements.find((el) => el.context?.cardId === 'card-a')
  const b = elements.find((el) => el.context?.cardId === 'card-b')
  assert.ok(a && b)
  assert.notEqual(a.context.instanceId, b.context.instanceId, '同组件不同实例 instanceId 不同')

  a.dispatchEvent(new win.CustomEvent('widget-update', {
    bubbles: true,
    composed: true,
    detail: {
      protocolVersion: 1,
      widgetId: 'also.note',
      instanceId: a.context.instanceId,
      cardId: 'card-a',
      version: '1.0.0',
      operation: 'merge',
      data: { notes: [{ id: 'a2', text: 'A2', createdAt: 2 }] },
    },
  }))
  await nextTick()
  assert.deepEqual((updates.get('card-a')?.notes as any[]).map((n) => n.text), ['A2'])
  assert.equal(updates.has('card-b'), false)

  b.dispatchEvent(new win.CustomEvent('widget-update', {
    bubbles: true,
    composed: true,
    detail: {
      protocolVersion: 1,
      widgetId: 'also.note',
      instanceId: 'wi-forged',
      cardId: 'card-b',
      version: '1.0.0',
      operation: 'merge',
      data: { notes: [{ id: 'forged', text: 'FORGED', createdAt: 3 }] },
    },
  }))
  await nextTick()
  assert.equal(updates.has('card-b'), false, '伪造 instanceId 被 Host 拒绝')

  app.unmount()
})

test('Data patch：嵌套对象/数组整体替换、remove 删除顶层字段', async () => {
  const card = noteCard('card-a', [{ id: 'a', text: 'A', createdAt: 1 }])
  ;(card.data as Record<string, unknown>).extra = { nested: { keep: 1 } }
  ;(card.data as Record<string, unknown>).removeMe = true
  const { container, app, updates } = mountHost([card])
  await waitFor(() => !!container.querySelector('also-note'))
  const element = container.querySelector('also-note') as any
  element.dispatchEvent(new win.CustomEvent('widget-update', {
    bubbles: true,
    composed: true,
    detail: {
      protocolVersion: 1,
      widgetId: 'also.note',
      instanceId: element.context.instanceId,
      cardId: 'card-a',
      version: '1.0.0',
      operation: 'merge',
      data: { extra: { nested: { replaced: true } }, notes: [{ id: 'b', text: 'B', createdAt: 2 }] },
      remove: ['removeMe'],
    },
  }))
  await nextTick()
  const next = updates.get('card-a')
  assert.deepEqual(next?.extra, { nested: { replaced: true } })
  assert.equal(next?.removeMe, undefined)
  assert.deepEqual((next?.notes as any[]).map((n) => n.text), ['B'])
  app.unmount()
})

test('12 个官方组件全部通过 Registry 加载并登记统一 Manifest', async () => {
  const { OFFICIAL_WIDGETS } = await import('../src/widgets/official-widgets.ts')
  const { loadWidget, resolveWidgetResult } = await import('../src/widgets/registry.ts')
  const { getRegisteredWidgetManifest } = await import('../src/widgets/sdk.ts')
  for (const definition of OFFICIAL_WIDGETS) {
    const resolved = resolveWidgetResult(definition.key)
    assert.equal(resolved.ok, true, `${definition.key} 可解析`)
    if (!resolved.ok) continue
    await loadWidget(resolved.widget)
    assert.ok(win.customElements.get(definition.tag), `${definition.tag} 已注册`)
    const registered = getRegisteredWidgetManifest(definition.tag)
    assert.equal(registered?.id, definition.id, `${definition.tag} 登记 widgetId`)
    assert.equal(registered?.version, '1.0.0', `${definition.tag} 登记 SemVer`)
  }
})

test('Registry 端到端：旧数字版本与新 SemVer 都能加载，未知版本显示占位', async () => {
  const legacy = noteCard('legacy-card')
  legacy.widgetVersion = 1 as unknown as string
  const invalid = noteCard('invalid-card')
  invalid.widgetVersion = 'bad-version'
  const { container, app } = mountHost([legacy, invalid])
  await waitFor(() => !!container.querySelector('also-note'))
  const element = container.querySelector('also-note') as any
  assert.equal(element.context.cardId, 'legacy-card')
  assert.equal(element.config.version, '1.0.0')
  await waitFor(() => !!container.querySelector('.widget-fallback'))
  assert.match(container.querySelector('.widget-fallback')?.textContent ?? '', /非法 SemVer/)
  app.unmount()
})
