/** also-note：备忘录（Lit）。数据变更通过 widget-update 回传，宿主负责保存与云同步。 */
import { LitElement, css, html } from 'lit'
import type { WidgetCardConfig } from './sdk.ts'
import { emitWidgetUpdate, widgetData, createWidgetItemId, defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'

export interface NoteItem { id: string; text: string; createdAt: number }
export interface NoteData { notes?: NoteItem[]; updatedAt?: number }
type Config = WidgetCardConfig<NoteData>

export class AlsoNote extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: Config
  private notes: NoteItem[] = []
  private signature = ''

  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .widget { box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; overflow: hidden; background: var(--widget-bg, transparent); color: var(--widget-fg, var(--nav-text, #f8fafc)); border-radius: var(--widget-radius, inherit); }
    .head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--widget-muted, var(--nav-text-2, rgba(248,250,252,.72))); }
    button { font: inherit; cursor: pointer; }
    .add { border: 0; background: var(--widget-button-bg, rgba(255,255,255,.3)); color: inherit; border-radius: 6px; width: 20px; height: 20px; line-height: 1; }
    .list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
    .row { display: flex; align-items: flex-start; gap: 4px; border-bottom: 1px dashed rgba(120,130,145,.24); padding-bottom: 4px; }
    textarea { flex: 1; min-height: 34px; resize: none; border: 0; outline: none; background: transparent; color: inherit; font: inherit; font-size: 12.5px; line-height: 1.5; }
    textarea::placeholder { color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); }
    .del { border: 0; background: transparent; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); font-size: 14px; padding: 0 2px; }
    .empty { font-size: 11px; color: var(--widget-subtle, var(--nav-text-3, rgba(248,250,252,.55))); padding: 12px 0; text-align: center; }
  `

  protected override updated(): void {
    const sig = `${this.config?.cardId ?? ''}|${this.config?.data?.updatedAt ?? ''}|${this.config?.data?.notes?.length ?? 0}`
    if (sig === this.signature) return
    this.signature = sig
    this.notes = (widgetData(this.config).notes ?? []).map((n) => ({ ...n }))
    this.requestUpdate()
  }

  private save(): void {
    emitWidgetUpdate<NoteData>(this, this.config, {
      notes: this.notes.map((n) => ({ ...n })),
      updatedAt: Date.now(),
    })
  }

  private addNote(): void {
    this.notes = [...this.notes, { id: createWidgetItemId('note'), text: '', createdAt: Date.now() }]
    this.requestUpdate()
    this.save()
  }

  private removeNote(id: string): void {
    this.notes = this.notes.filter((n) => n.id !== id)
    this.requestUpdate()
    this.save()
  }

  private onInput(id: string, value: string): void {
    const target = this.notes.find((n) => n.id === id)
    if (target) target.text = value
  }

  protected override render() {
    return html`
      <div class="widget">
        <div class="head"><span>📝 备忘录</span><button class="add" type="button" title="新增笔记" @click=${this.addNote}>＋</button></div>
        <div class="list">
          ${this.notes.map((note) => html`
            <div class="row">
              <textarea
                .value=${note.text}
                placeholder="写点什么…（失焦自动保存）"
                @input=${(e: Event) => this.onInput(note.id, (e.target as HTMLTextAreaElement).value)}
                @blur=${() => this.save()}
                @pointerdown=${(e: Event) => e.stopPropagation()}
              ></textarea>
              <button class="del" type="button" title="删除这条" @click=${() => this.removeNote(note.id)}>×</button>
            </div>
          `)}
          ${this.notes.length === 0 ? html`<div class="empty">还没有笔记，点右上角 ＋ 添加</div>` : ''}
        </div>
      </div>
    `
  }
}

defineWidget('also-note', AlsoNote, officialWidgetManifest('note'))
declare global { interface HTMLElementTagNameMap { 'also-note': AlsoNote } }
