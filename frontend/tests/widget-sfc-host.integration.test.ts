/**
 * Widget SFC 与现有 Host/Registry 的真实集成：
 * - 编译真实 LitWidgetCell.vue；
 * - Vue createApp 挂载；
 * - 通过显式 widgetId（also.clock-sfc / also.todo-sfc）走现有 Registry；
 * - 验证 Host 创建 SFC 编译的 Lit 组件、注入 Config/Data/Context、转发 widget-update。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { Window } from 'happy-dom'
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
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
    if (url.includes('.css')) {
      return { format: 'module', source: 'export default {}', shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})

const { createApp, defineComponent, h, nextTick } = await import('vue')
const { parse, compileScript } = await import('@vue/compiler-sfc')
const hostSourcePath = fileURLToPath(new URL('../src/navigation/components/LitWidgetCell.vue', import.meta.url))
const generatedHostPath = fileURLToPath(new URL('../src/navigation/components/.LitWidgetCell.sfc-generated.ts', import.meta.url))
const source = readFileSync(hostSourcePath, 'utf8')
const parsed = parse(source, { filename: 'LitWidgetCell.vue' })
assert.deepEqual(parsed.errors, [])
writeFileSync(generatedHostPath, compileScript(parsed.descriptor, { id: 'lit-widget-cell-sfc', inlineTemplate: true }).content, 'utf8')

const hostModule = await import(pathToFileURL(generatedHostPath).href + `?sfc=${Date.now()}`) as { default: any }
const LitWidgetCell = hostModule.default
await import(pathToFileURL(fileURLToPath(new URL('../src/widget-sfc/examples/clock-sfc.ts', import.meta.url))).href)
await import(pathToFileURL(fileURLToPath(new URL('../src/widget-sfc/examples/todo-sfc.ts', import.meta.url))).href)

function card(widget: 'clock' | 'todo', widgetId: string, data: Record<string, unknown> = {}) {
  return {
    id: `card-${widget}-sfc`,
    kind: 'widget' as const,
    widget,
    widgetId,
    widgetVersion: '1.0.0',
    title: `SFC ${widget}`,
    w: 2,
    h: 2,
    size: 'medium' as const,
    data,
  }
}

async function settle(): Promise<void> {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 40))
}

function mount(cards: ReturnType<typeof card>[]) {
  const container = win.document.createElement('div')
  win.document.body.appendChild(container)
  const updates = new Map<string, Record<string, unknown>>()
  const Root = defineComponent({
    setup: () => () => h('div', cards.map((item) => h(LitWidgetCell, {
      key: item.id,
      card: item,
      onUpdateData: (data: Record<string, unknown>) => updates.set(item.id, data),
    }))),
  })
  const app = createApp(Root)
  app.mount(container)
  return { container, app, updates }
}

test.after(() => {
  try { unlinkSync(generatedHostPath) } catch { /* ignore */ }
})

test('SFC 时钟通过现有 Registry/Host 挂载并完成生命周期', async () => {
  const { container, app } = mount([card('clock', 'also.clock-sfc')])
  await settle()
  const host = container.querySelector('[data-widget-id="also.clock-sfc"]')
  assert.ok(host, 'Host 应识别显式 SFC widgetId')
  const element = container.querySelector('also-clock-sfc') as HTMLElement & { state: Record<string, unknown> } | null
  assert.ok(element, 'Host 应创建 SFC 编译的自定义元素')
  assert.match(element.shadowRoot?.textContent ?? '', /\d{2}:\d{2}/)
  assert.notEqual(element.state.timer, null, 'Host 调用 onWidgetCreate/Activate 后时钟应运行')
  app.unmount()
  assert.equal(element.state.timer, null, '卸载应触发 Deactivate/Unmount 清理定时器')
})

test('SFC 待办通过现有 Host 回写 widget-update，并应用 Data patch', async () => {
  const { container, app, updates } = mount([card('todo', 'also.todo-sfc', {
    items: [{ id: 'todo-1', text: '来自 Host 的数据', done: false }],
  })])
  await settle()
  const element = container.querySelector('also-todo-sfc') as HTMLElement | null
  assert.ok(element)
  assert.match(element.shadowRoot?.textContent ?? '', /来自 Host 的数据/)
  const input = element.shadowRoot!.querySelector('input[type="text"]') as HTMLInputElement
  input.value = 'Host 新增事项'
  input.dispatchEvent(new win.Event('input', { bubbles: true }))
  await settle()
  const addButton = [...element.shadowRoot!.querySelectorAll('button')].find((button) => button.textContent === '添加') as HTMLButtonElement
  addButton.click()
  await settle()
  const data = updates.get('card-todo-sfc')
  assert.ok(data, 'Host 应收到 widget-update')
  assert.equal((data?.items as Array<{ text: string }>)[1]?.text, 'Host 新增事项')
  app.unmount()
})
