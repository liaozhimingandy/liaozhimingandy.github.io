/* Generated from clock.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"


const __script = ({
  name: 'clock-sfc',
  state() {
    return {
      now: new Date(),
      timer: null,
    }
  },
  computed: {
    time() {
      const date = this.state.now
      const hours = String(date.getHours()).padStart(2, '0')
      const minutes = String(date.getMinutes()).padStart(2, '0')
      return `${hours}:${minutes}`
    },
    seconds() {
      return String(this.state.now.getSeconds()).padStart(2, '0')
    },
    dateText() {
      const date = this.state.now
      return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`
    },
    weekday() {
      return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][this.state.now.getDay()]
    },
    monthLabel() {
      return `${this.state.now.getMonth() + 1} 月`
    },
    lunar() {
      try {
        return new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
          month: 'long',
          day: 'long',
        }).format(this.state.now)
      } catch {
        return ''
      }
    },
    weekdayNames() {
      return ['日', '一', '二', '三', '四', '五', '六']
    },
    calendar() {
      const now = this.state.now
      const year = now.getFullYear()
      const month = now.getMonth()
      const firstDay = new Date(year, month, 1).getDay()
      const daysInMonth = new Date(year, month + 1, 0).getDate()
      const today = now.getDate()
      const cells = []
      for (let index = 0; index < 42; index += 1) {
        const dayNumber = index - firstDay + 1
        const current = dayNumber >= 1 && dayNumber <= daysInMonth
        cells.push({
          label: current ? String(dayNumber) : '',
          current,
          today: current && dayNumber === today,
        })
      }
      const weeks = []
      for (let index = 0; index < cells.length; index += 7) {
        weeks.push(cells.slice(index, index + 7))
      }
      return weeks
    },
  },
  methods: {
    tick() {
      this.state.now = new Date()
    },
    startTimer() {
      if (this.state.timer !== null) return
      this.state.timer = setInterval(() => this.tick(), 1000)
    },
    stopTimer() {
      if (this.state.timer === null) return
      clearInterval(this.state.timer)
      this.state.timer = null
    },
  },
  onWidgetCreate() {
    this.tick()
    this.startTimer()
  },
  onWidgetActivate() {
    this.startTimer()
  },
  onWidgetDeactivate() {
    this.stopTimer()
  },
  onWidgetUnmount() {
    this.stopTimer()
  },
  onWidgetDestroy() {
    this.stopTimer()
  },
})
const __template = "with (__ctx) {\n    return __html`<div class=\"clock ${__class(({ compact: compact }))}\"><div class=\"time ${__class((''))}\">${__interp((time))}${(showSeconds) ? __html`<span class=\"seconds ${__class((''))}\">${__interp((seconds))}</span>` : nothing}</div><div class=\"date ${__class((''))}\">${__interp((dateText))} · ${__interp((weekday))}</div><div class=\"lunar ${__class((''))}\">${__interp((lunar))}</div>${(!compact && showCalendar) ? __html`<div class=\"calendar ${__class((''))}\"><div class=\"calendar-head ${__class((''))}\">${__interp((monthLabel))}</div><div class=\"weekdays ${__class((''))}\">${(weekdayNames).map((weekdayName) => __html`<span>${__interp((weekdayName))}</span>`)}</div><div class=\"weeks ${__class((''))}\">${(calendar).map((week, weekIndex) => __html`<div class=\"week ${__class((''))}\">${(week).map((day, dayIndex) => __html`<span class=\"day ${__class(({ muted: !day.current, today: day.today }))}\">${__interp((day.label))}</span>`)}</div>`)}</div></div>` : nothing}</div>\n    `;\n}"
const __style = "\n:host {\n  display: block;\n  width: 100%;\n  height: 100%;\n  min-width: 0;\n  min-height: 0;\n  color: var(--widget-fg, var(--widget-text, #1f2937));\n  font-family: var(--widget-font, system-ui, -apple-system, \"Segoe UI\", sans-serif);\n  container-type: size;\n}\n\n.clock {\n  box-sizing: border-box;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  justify-content: center;\n  gap: 6px;\n  width: 100%;\n  height: 100%;\n  padding: 12px;\n  overflow: hidden;\n  background: var(--widget-bg, var(--widget-background, transparent));\n  border-radius: var(--widget-radius, 12px);\n}\n\n.time {\n  display: flex;\n  align-items: baseline;\n  gap: 4px;\n  font-size: clamp(18px, 13cqw, 34px);\n  font-weight: 600;\n  line-height: 1;\n  letter-spacing: 0.02em;\n}\n\n.seconds {\n  font-size: 0.55em;\n  color: var(--widget-muted, #6b7280);\n}\n\n.date,\n.lunar {\n  color: var(--widget-muted, #6b7280);\n  font-size: clamp(10px, 3.4cqw, 13px);\n  text-align: center;\n}\n\n.calendar {\n  width: 100%;\n  max-width: 260px;\n  margin-top: 4px;\n}\n\n.calendar-head {\n  margin-bottom: 3px;\n  color: var(--widget-muted, #6b7280);\n  font-size: 10px;\n  text-align: center;\n}\n\n.weekdays,\n.week {\n  display: grid;\n  grid-template-columns: repeat(7, minmax(0, 1fr));\n  gap: 2px;\n}\n\n.weekdays {\n  margin-bottom: 2px;\n  color: var(--widget-muted, #6b7280);\n  font-size: 10px;\n  text-align: center;\n}\n\n.weekdays span {\n  min-width: 0;\n}\n\n.day {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  min-height: 18px;\n  border-radius: 999px;\n  font-size: 11px;\n  line-height: 1;\n}\n\n.day.muted {\n  visibility: hidden;\n}\n\n.day.today {\n  color: var(--widget-accent, #027aff);\n  background: var(--widget-accent-soft, rgba(2, 122, 255, 0.12));\n  font-weight: 700;\n}\n\n.clock.compact {\n  gap: 3px;\n  padding: 8px;\n}\n\n.clock.compact .calendar {\n  display: none;\n}\n\n.clock.compact .time {\n  font-size: 20px;\n}\n\n@container (max-width: 220px) {\n  .calendar {\n    display: none;\n  }\n}\n"
const __configDefaults = {"compact":false,"showSeconds":true,"showCalendar":true}
const __configSchema = {"compact":{"type":"boolean","label":"紧凑模式","default":false},"showSeconds":{"type":"boolean","label":"显示秒","default":true},"showCalendar":{"type":"boolean","label":"显示日历","default":true}}
const __manifest = {"id":"also.clock","name":"时钟日历","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"clock.widget","tag":"also-clock","description":"实时时间、农历与月历","defaultSize":"medium","permissions":[],"configSchema":{"compact":{"type":"boolean","label":"紧凑模式","default":false},"showSeconds":{"type":"boolean","label":"显示秒","default":true},"showCalendar":{"type":"boolean","label":"显示日历","default":true}},"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-clock",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "clock.widget",
})

export default __Widget