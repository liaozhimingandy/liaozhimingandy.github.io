/**
 * Widget SFC 单元/运行时测试：
 * - Parser 区块校验；
 * - template AST → lit-html 代码；
 * - script state/computed/methods/生命周期；
 * - clock/todo 示例真实 DOM 运行与 widget-update。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Window } from 'happy-dom'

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

const { parseWidgetSfc } = await import('../src/widget-sfc/parser.ts')
const { compileWidgetSfc } = await import('../src/widget-sfc/compiler.ts')
const { compileTemplate } = await import('../src/widget-sfc/template.ts')
const { html, nothing, render } = await import('lit')
const clockModule = await import(pathToFileURL(fileURLToPath(new URL('../src/widget-sfc/examples/clock-sfc.ts', import.meta.url))).href) as { default: CustomElementConstructor }
const todoModule = await import(pathToFileURL(fileURLToPath(new URL('../src/widget-sfc/examples/todo-sfc.ts', import.meta.url))).href) as { default: CustomElementConstructor }

function exampleSource(name: string): string {
  return readFileSync(fileURLToPath(new URL(`../src/widget-sfc/examples/${name}.widget`, import.meta.url)), 'utf8')
}

function makeConfig(widgetId: string, data: Record<string, unknown> = {}, value: Record<string, unknown> = {}) {
  return {
    cardId: 'card-sfc',
    widgetId,
    instanceId: 'wi-sfc-test',
    version: '1.0.0',
    title: 'SFC Test',
    w: 2,
    h: 2,
    size: 'medium' as const,
    layout: { tier: 'medium' as const, columns: 2, rows: 2, dimensions: { width: 300, height: 200 }, editing: false, compact: false },
    editing: false,
    compact: false,
    config: { defaults: {}, installation: {}, instance: value, value },
    data,
  }
}

function classValue(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  return Object.entries(value as Record<string, unknown>).filter(([, enabled]) => enabled).map(([key]) => key).join(' ')
}

function styleValue(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  return Object.entries(value as Record<string, unknown>)
    .map(([key, v]) => `${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${String(v)}`)
    .join(';')
}

async function renderSource(source: string, ctx: Record<string, unknown>, target: HTMLElement): Promise<void> {
  const result = compileTemplate(source, 'test.widget')
  const fn = new Function('__ctx', '__html', 'nothing', '__interp', '__class', '__style', result.code) as (
    ctx: unknown,
    htmlFn: unknown,
    nothingFn: unknown,
    interpFn: unknown,
    classFn: unknown,
    styleFn: unknown,
  ) => unknown
  const tree = fn(ctx, html, nothing, (value: unknown) => value == null ? '' : String(value), classValue, styleValue)
  render(tree as never, target)
  await new Promise((resolve) => setTimeout(resolve, 0))
}

test('Parser：正常解析 template/script/config/style/manifest', () => {
  const parsed = parseWidgetSfc(exampleSource('clock'), 'clock.widget')
  assert.equal(parsed.issues.length, 0)
  assert.ok(parsed.descriptor)
  assert.ok(parsed.descriptor.template.includes('class="clock"'))
  assert.ok(parsed.descriptor.script.includes('export default'))
  assert.ok(parsed.descriptor.config.includes('showSeconds'))
  assert.ok(parsed.descriptor.manifest.includes('also.clock-sfc'))
  assert.ok(parsed.descriptor.style.includes(':host'))
})

test('Parser：缺少 template / script、重复 config、非法 script、空文件、非法区块都能报错', () => {
  const missingTemplate = parseWidgetSfc('<script>export default {}</script>', 'missing.widget')
  assert.ok(missingTemplate.issues.some((issue) => issue.block === 'template'))

  const missingScript = parseWidgetSfc('<template><div /></template>', 'missing.widget')
  assert.ok(missingScript.issues.some((issue) => issue.block === 'script'))

  const duplicateConfig = parseWidgetSfc(
    '<template><div /></template><script>export default {}</script><config>{}</config><config>{}</config>',
    'duplicate.widget',
  )
  assert.ok(duplicateConfig.issues.some((issue) => issue.block === 'config'))

  const duplicateTemplate = parseWidgetSfc(
    '<template><div /></template><template><span /></template><script>export default {}</script>',
    'duplicate.widget',
  )
  assert.ok(duplicateTemplate.issues.some((issue) => issue.block === 'template'))

  const invalidScript = compileWidgetSfc(
    '<template><div /></template><script>export default { state( }</script>',
    { filename: 'invalid.widget', runtimeImport: '../runtime/component.ts' },
  )
  assert.ok(invalidScript.issues.some((issue) => issue.block === 'script'))

  const empty = parseWidgetSfc('  \n ', 'empty.widget')
  assert.ok(empty.issues.some((issue) => issue.block === 'file'))

  const unsupported = parseWidgetSfc(
    '<template><div /></template><script>export default {}</script><foo>bar</foo>',
    'unsupported.widget',
  )
  assert.ok(unsupported.issues.some((issue) => issue.message.includes('<foo>')))
})

test('Template：插值、v-if/v-else、v-for、:class、@click 都能生成并运行', async () => {
  const target = win.document.createElement('div')
  let clicked = 0
  await renderSource(
    `<section :class="{ active: active }" :style="{ color: color }" :data-title="title">
      <h1 v-if="show">{{ title }}</h1>
      <p v-else>hidden</p>
      <ul><li v-for="item in items">{{ item }}</li></ul>
      <button @click="handle($event)">go</button>
    </section>`,
    {
      active: true,
      color: 'red',
      show: false,
      title: 'Hello',
      items: ['A', 'B'],
      handle: () => { clicked += 1 },
    },
    target,
  )
  assert.equal(target.textContent?.includes('hidden'), true)
  assert.equal(target.textContent?.includes('Hello'), false)
  assert.deepEqual([...target.querySelectorAll('li')].map((node) => node.textContent), ['A', 'B'])
  assert.equal(target.querySelector('section')?.classList.contains('active'), true)
  assert.equal((target.querySelector('section') as HTMLElement).style.color, 'red')
  assert.equal(target.querySelector('section')?.getAttribute('data-title'), 'Hello')
  ;(target.querySelector('button') as HTMLButtonElement).click()
  assert.equal(clicked, 1)
})

test('Clock SFC：定时器只在 Create/Activate 启动，Deactivate/Unmount/Destroy 清理，多实例互不影响', async () => {
  const Clock = clockModule.default
  customElements.get('also-clock-sfc') ?? customElements.define('also-clock-sfc', Clock)
  const first = win.document.createElement('also-clock-sfc') as HTMLElement & {
    config: ReturnType<typeof makeConfig>
    state: Record<string, unknown>
    onWidgetCreate(): void
    onWidgetActivate(): void
    onWidgetDeactivate(): void
    onWidgetUnmount(): void
    onWidgetDestroy(): void
    updateComplete: Promise<boolean>
  }
  const second = win.document.createElement('also-clock-sfc') as typeof first
  first.config = makeConfig('also.clock-sfc')
  second.config = makeConfig('also.clock-sfc')
  win.document.body.append(first, second)
  await first.updateComplete
  await second.updateComplete
  first.onWidgetCreate()
  second.onWidgetCreate()
  await first.updateComplete
  const firstTimer = first.state.timer
  assert.notEqual(firstTimer, null)
  assert.match(first.shadowRoot?.textContent ?? '', /\d{2}:\d{2}/)
  assert.ok(first.shadowRoot?.querySelector('style')?.textContent.includes('var(--widget-text'))
  assert.equal(second.shadowRoot?.querySelector('.clock')?.classList.contains('compact'), false)
  assert.equal(first.shadowRoot?.querySelector('.clock')?.classList.contains('compact'), false)
  assert.equal((win.document.querySelector('style')?.textContent ?? '').includes('.clock'), false, '样式必须留在 Shadow DOM')
  first.onWidgetActivate()
  assert.equal(first.state.timer, firstTimer, '重复 Activate 不应重复创建定时器')
  first.onWidgetDeactivate()
  assert.equal(first.state.timer, null)
  assert.notEqual(second.state.timer, null, '另一个实例的定时器不应被停止')
  first.onWidgetActivate()
  assert.notEqual(first.state.timer, null)
  first.onWidgetUnmount()
  assert.equal(first.state.timer, null)
  first.onWidgetDestroy()
  assert.equal(first.state.timer, null)
  first.remove()
  second.onWidgetDestroy()
  second.remove()
})

test('Todo SFC：state 响应式、computed、methods、widget-update、data 重新注入', async () => {
  const Todo = todoModule.default
  customElements.get('also-todo-sfc') ?? customElements.define('also-todo-sfc', Todo)
  const todo = win.document.createElement('also-todo-sfc') as HTMLElement & {
    config: ReturnType<typeof makeConfig>
    state: Record<string, unknown>
    onWidgetCreate(): void
    onWidgetUpdate(changes: unknown): void
    updateComplete: Promise<boolean>
  }
  todo.config = makeConfig('also.todo-sfc', {
    items: [{ id: 'todo-1', text: '初始事项', done: false }],
  })
  win.document.body.append(todo)
  await todo.updateComplete
  todo.onWidgetCreate()
  await todo.updateComplete
  assert.match(todo.shadowRoot?.textContent ?? '', /1 项待办/)
  assert.match(todo.shadowRoot?.textContent ?? '', /初始事项/)

  const updates: Array<Record<string, unknown>> = []
  todo.addEventListener('widget-update', (event) => {
    updates.push((event as CustomEvent<{ data: Record<string, unknown> }>).detail.data)
  })
  const input = todo.shadowRoot!.querySelector('input[type="text"]') as HTMLInputElement
  input.value = '新增事项'
  input.dispatchEvent(new win.Event('input', { bubbles: true }))
  await todo.updateComplete
  const addButton = [...todo.shadowRoot!.querySelectorAll('button')].find((button) => button.textContent === '添加') as HTMLButtonElement
  addButton.click()
  await todo.updateComplete
  assert.match(todo.shadowRoot?.textContent ?? '', /2 项待办/)
  assert.match(todo.shadowRoot?.textContent ?? '', /新增事项/)
  assert.equal((updates.at(-1)?.items as Array<{ text: string }> | undefined)?.[1]?.text, '新增事项')

  const checkbox = todo.shadowRoot!.querySelector('input[type="checkbox"]') as HTMLInputElement
  checkbox.checked = true
  checkbox.dispatchEvent(new win.Event('change', { bubbles: true }))
  await todo.updateComplete
  assert.match(todo.shadowRoot?.textContent ?? '', /1 项待办/)

  todo.config = makeConfig('also.todo-sfc', {
    items: [{ id: 'todo-9', text: '外部数据', done: true }],
  })
  todo.onWidgetUpdate({ reason: 'data', config: todo.config })
  await todo.updateComplete
  assert.match(todo.shadowRoot?.textContent ?? '', /外部数据/)
  assert.match(todo.shadowRoot?.textContent ?? '', /0 项待办/)
  todo.remove()
})

test('Compiler：function 模式生成无 import/export 的可执行函数体', () => {
  const result = compileWidgetSfc(exampleSource('clock'), {
    filename: 'community-clock.widget',
    runtimeImport: '',
    format: 'function',
    tag: 'also-community-test-clock',
  })
  assert.equal(result.issues.length, 0)
  assert.ok(result.code.includes('return { widget: __Widget, manifest: __manifest }'))
  assert.ok(result.code.includes('__manifest.tag = tag'))
  assert.ok(!/^\s*import\s/m.test(result.code), '函数体不能包含静态 import')
  assert.ok(!result.code.includes('export default'), '函数体不能包含 export')
  assert.equal(
    typeof new Function('createWidgetComponent', 'tag', result.code),
    'function',
  )
  assert.ok(result.manifest?.tag === 'also-community-test-clock')

  const imported = compileWidgetSfc(
    `<template><div /></template><script>\nimport { x } from 'pkg'\nexport default { value: x }\n</script>`,
    { filename: 'imported.widget', runtimeImport: '', format: 'function' },
  )
  assert.ok(imported.issues.some((issue) => issue.block === 'script'))
})

test('Compiler：clock/todo 源文件编译无错误，生成代码与提交产物一致', () => {
  for (const name of ['clock', 'todo']) {
    const source = exampleSource(name)
    const result = compileWidgetSfc(source, {
      filename: fileURLToPath(new URL(`../src/widget-sfc/examples/${name}.widget`, import.meta.url)),
      runtimeImport: '../runtime/component.ts',
    })
    assert.equal(result.issues.length, 0)
    assert.ok(result.manifest)
    assert.ok(result.code.includes('createWidgetComponent'))
    const generated = readFileSync(fileURLToPath(new URL(`../src/widget-sfc/examples/${name}-sfc.ts`, import.meta.url)), 'utf8')
    assert.equal(result.code, generated, `${name}.widget 与生成的 ${name}-sfc.ts 不同步，请运行 npm run build:widgets`)
  }
})

test('Registry：SFC 示例通过独立 widgetId 解析、加载，且官方 12 个组件数量不变', async () => {
  const { resolveWidgetResult, loadWidget, validateWidgetRegistry, OFFICIAL_WIDGET_COUNT } = await import('../src/widgets/registry.ts')
  assert.equal(OFFICIAL_WIDGET_COUNT, 12)
  assert.deepEqual(validateWidgetRegistry(), [])
  const result = resolveWidgetResult('clock-sfc', '1.0.0')
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.widget.widgetId, 'also.clock-sfc')
  assert.equal(result.widget.tag, 'also-clock-sfc')
  assert.equal(result.widget.version, '1.0.0')
  await loadWidget(result.widget)
  assert.ok(customElements.get('also-clock-sfc'))
  const exactById = resolveWidgetResult('also.todo-sfc', '1.0.0')
  assert.equal(exactById.ok, true)
})

test('Vite 插件：.widget load 钩子返回编译后的 JS 模块并保留错误上下文', async () => {
  const { widgetSfcPlugin } = await import('../src/widget-sfc/vite-plugin.ts')
  const plugin = widgetSfcPlugin()
  const context = { error(message: string): never { throw new Error(message) } }
  const filename = fileURLToPath(new URL('../src/widget-sfc/examples/clock.widget', import.meta.url))
  const code = await (plugin.load as (id: string) => Promise<string>).call(context, filename)
  assert.ok(code.includes('createWidgetComponent'))
  assert.ok(code.includes('also-clock-sfc'))
})

