/** also-todo：待办清单（Lit）。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { emitWidgetUpdate, widgetData, createWidgetItemId, defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'

export interface TodoItem { id: string; text: string; done: boolean }
export interface TodoData { items?: TodoItem[] }
type Config = WidgetCardConfig<TodoData>

export class AlsoTodo extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: Config
  private items: TodoItem[] = []
  private draft = ''
  private signature = ''

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }
    .head { display: flex; justify-content: space-between; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }
    .count { font-size: 10.5px; }
    .list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 3px; }
    .row { display: flex; align-items: center; gap: 6px; font-size: 12px; }
    input[type='checkbox'] { accent-color: var(--widget-accent, var(--md-sys-color-primary, #0061a4)); cursor: pointer; }
    .text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .text.done { text-decoration: line-through; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }
    button { font: inherit; cursor: pointer; }
    .del { border: 0; background: transparent; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }
    .empty { font-size: 11px; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); padding: 10px 0; }
    .add { display: flex; gap: 5px; }
    .add input { flex: 1; min-width: 0; border: 1px solid var(--widget-input-border, rgba(255,255,255,.45)); border-radius: 8px; background: var(--widget-input-bg, rgba(255,255,255,.22)); padding: 5px 8px; font-size: 11.5px; outline: none; color: inherit; }
    .add input::placeholder { color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }
    .add button { border: 0; border-radius: 8px; background: var(--widget-accent, var(--md-sys-color-primary, #0061a4)); color: #fff; width: 28px; }
  `

  protected override updated(): void {
    const sig = `${this.config?.cardId ?? ''}|${this.config?.data?.items?.length ?? 0}`
    if (sig === this.signature) return
    this.signature = sig
    this.items = (widgetData(this.config).items ?? []).map((i) => ({ ...i }))
    this.requestUpdate()
  }

  private save(): void {
    emitWidgetUpdate<TodoData>(this, this.config, { items: this.items.map((i) => ({ ...i })) })
  }

  private add(): void {
    const text = this.draft.trim()
    if (!text) return
    this.items = [...this.items, { id: createWidgetItemId('todo'), text, done: false }]
    this.draft = ''
    this.requestUpdate()
    this.save()
  }

  private toggle(id: string): void {
    this.items = this.items.map((i) => i.id === id ? { ...i, done: !i.done } : i)
    this.requestUpdate()
    this.save()
  }

  private removeItem(id: string): void {
    this.items = this.items.filter((i) => i.id !== id)
    this.requestUpdate()
    this.save()
  }

  protected override render() {
    const remaining = this.items.filter((i) => !i.done).length
    return html`
      <div class="widget">
        <div class="head"><span>✅ 待办</span><span class="count">剩 ${remaining} 项</span></div>
        <div class="list">
          ${this.items.map((item) => html`
            <div class="row">
              <input type="checkbox" .checked=${item.done} @change=${() => this.toggle(item.id)} @pointerdown=${(e: Event) => e.stopPropagation()} />
              <span class=${item.done ? 'text done' : 'text'}>${item.text}</span>
              <button class="del" type="button" title="删除" @click=${() => this.removeItem(item.id)}>×</button>
            </div>
          `)}
          ${this.items.length === 0 ? html`<div class="empty">今天想完成什么？</div>` : ''}
        </div>
        <div class="add">
          <input
            .value=${this.draft}
            placeholder="添加待办，回车确认"
            @input=${(e: Event) => { this.draft = (e.target as HTMLInputElement).value }}
            @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); this.add() } }}
            @pointerdown=${(e: Event) => e.stopPropagation()}
          />
          <button type="button" @click=${this.add}>＋</button>
        </div>
      </div>
    `
  }
}

defineWidget('also-todo', AlsoTodo, officialWidgetManifest('todo'))
declare global { interface HTMLElementTagNameMap { 'also-todo': AlsoTodo } }
