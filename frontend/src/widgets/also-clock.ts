/**
 * also-clock：时钟小组件（Lit 3 / Web Component）。
 *
 * 和天气组件一样，根节点 100% 撑满、不参与 Grid 占格；样式在 Shadow DOM 内，
 * 颜色通过 `--widget-*` 变量从宿主穿透。时钟本身不需要网络/存储能力，但依然
 * 接收同一个 `WidgetContext`，保证小组件契约统一（第三方组件可按需使用）。
 */
import { LitElement, css, html, nothing } from 'lit'
import { lunarText } from '../shared/lunar.ts'
import type { WidgetCardConfig } from './sdk.ts'
import { defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'

export type ClockWidgetConfig = WidgetCardConfig<Record<string, unknown>>

export class AlsoClock extends LitElement {
  static override properties = {
    context: { attribute: false },
    config: { attribute: false },
  }

  declare context?: WidgetContext
  declare config?: ClockWidgetConfig

  private now = new Date()
  private timer: ReturnType<typeof setInterval> | null = null

  static override styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    .widget {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow: hidden;
      background: var(--widget-bg, transparent);
      color: var(--widget-fg, var(--nav-text, #f8fafc));
      border-radius: var(--widget-radius, inherit);
      font-family: var(--widget-font, inherit);
    }

    .time {
      font-size: 30px;
      font-weight: 700;
      line-height: 1.1;
      letter-spacing: 0.01em;
      font-variant-numeric: tabular-nums;
      color: var(--widget-fg, var(--nav-text, #f8fafc));
    }

    .widget[data-compact='true'] .time {
      font-size: 20px;
    }

    .date {
      font-size: 12px;
      color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72)));
    }

    .lunar {
      font-size: 11px;
      color: var(--widget-subtle, var(--nav-text-3, rgba(248, 250, 252, 0.55)));
    }

    .calendar {
      margin-top: auto;
    }

    .calendar-head {
      font-size: 11px;
      color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72)));
      margin-bottom: 3px;
    }

    .calendar-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 2px;
      text-align: center;
      font-size: 10px;
      line-height: 1.7;
      color: var(--widget-muted, var(--nav-text-2, rgba(248, 250, 252, 0.72)));
    }

    .week {
      opacity: 0.65;
    }

    .day--empty {
      visibility: hidden;
    }

    .day--today {
      background: var(--widget-accent, var(--md-sys-color-primary, #0061a4));
      color: #fff;
      border-radius: 6px;
      font-weight: 700;
    }
  `

  override connectedCallback(): void {
    super.connectedCallback()
    this.timer = setInterval(() => {
      this.now = new Date()
      this.requestUpdate()
    }, 1000)
  }

  override disconnectedCallback(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    super.disconnectedCallback()
  }

  private pad(value: number): string {
    return String(value).padStart(2, '0')
  }

  private calendarCells(): Array<{ day: number; today: boolean }> {
    const year = this.now.getFullYear()
    const month = this.now.getMonth()
    const firstWeekday = new Date(year, month, 1).getDay()
    const days = new Date(year, month + 1, 0).getDate()
    const cells: Array<{ day: number; today: boolean }> = []
    for (let index = 0; index < firstWeekday; index += 1) cells.push({ day: 0, today: false })
    for (let day = 1; day <= days; day += 1) {
      cells.push({ day, today: day === this.now.getDate() })
    }
    return cells
  }

  protected override render() {
    const compact = Boolean(this.config?.compact)
    const time = `${this.pad(this.now.getHours())}:${this.pad(this.now.getMinutes())}:${this.pad(this.now.getSeconds())}`
    const date = `${this.now.getFullYear()} 年 ${this.now.getMonth() + 1} 月 ${this.now.getDate()} 日`
    const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][this.now.getDay()]
    const lunar = lunarText(this.now)

    return html`
      <div class="widget" data-compact=${compact ? 'true' : 'false'}>
        <div class="time">${time}</div>
        <div class="date">${date} · ${weekday}</div>
        ${lunar ? html`<div class="lunar">${lunar}</div>` : nothing}
        ${compact
          ? nothing
          : html`
              <div class="calendar">
                <div class="calendar-head">${this.now.getMonth() + 1} 月</div>
                <div class="calendar-grid">
                  ${['日', '一', '二', '三', '四', '五', '六'].map((week) => html`
                    <span class="week">${week}</span>
                  `)}
                  ${this.calendarCells().map((cell) => html`
                    <span class=${cell.day === 0 ? 'day--empty' : cell.today ? 'day--today' : ''}>${cell.day || ''}</span>
                  `)}
                </div>
              </div>
            `}
      </div>
    `
  }
}

defineWidget('also-clock', AlsoClock, officialWidgetManifest('clock'))

declare global {
  interface HTMLElementTagNameMap {
    'also-clock': AlsoClock
  }
}
