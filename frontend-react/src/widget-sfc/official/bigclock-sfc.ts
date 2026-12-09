/* Generated from bigclock.widget by widget-sfc compiler. */
// @ts-nocheck -- generated artifact; source of truth is the .widget file and compiler tests.
import { createWidgetComponent } from "../runtime/component.ts"


const __script = ({
  name: 'also-bigclock',
  state() {
    return {
      now: new Date(),
      timer: null,
      full: false,
      fallbackDialog: false,
      hasFlip: false,
      closing: false,
    }
  },
  computed: {
    time() {
      const date = this.state.now
      return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`
    },
    dateText() {
      const date = this.state.now
      return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')} ${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()]}`
    },
  },
  async onWidgetMount() {
    this.startTimer()
    this.addEventListener('wheel', this.onWheel, { passive: false })
    document.addEventListener('fullscreenchange', this.onFullscreenChange)
    await this.updateComplete
    await this.initFlip()
  },
  onWidgetActivate() { this.startTimer() },
  onWidgetDeactivate() { this.stopTimer() },
  onWidgetUnmount() { this.cleanup() },
  onWidgetDestroy() { this.cleanup() },
  methods: {
    startTimer() {
      if (this.state.timer) return
      this.state.now = new Date()
      this.state.timer = setInterval(() => { this.state.now = new Date() }, 1000)
    },
    stopTimer() {
      if (this.state.timer) clearInterval(this.state.timer)
      this.state.timer = null
    },
    async initFlip() {
      if (this.flip) return
      const host = this.shadowRoot?.querySelector('.flip')
      if (!host) { this.state.hasFlip = false; return }
      try {
        const [lib, cssModule] = await Promise.all([
          import('flipclock'),
          import('../../widgets/flipclock-theme.css?raw'),
        ])
        const themeCss = cssModule.default
        if (themeCss) {
          const style = document.createElement('style')
          style.textContent = themeCss
          this.shadowRoot.prepend(style)
        }
        this.flip = lib.flipClock({
          parent: host,
          face: lib.clock({ format: 'HH:mm:ss' }),
          theme: lib.theme({ dividers: ':' }),
          timer: 1000,
          autoStart: true,
        })
        this.state.hasFlip = true
      } catch (error) {
        console.warn('[also-bigclock] FlipClock 初始化失败，回退纯文本时间', error)
        this.flip = null
        this.state.hasFlip = false
      }
    },
    stopFlip() {
      try { this.flip?.stop(); this.flip?.unmount() } catch { /* 第三方库清理失败不影响卡片 */ }
      this.flip = null
      this.state.hasFlip = false
    },
    onWheel(event) {
      if (!this.state.full) return
      event.preventDefault()
      event.stopPropagation()
    },
    stopEvent(event) { event.stopPropagation() },
    async enterFullscreen() {
      if (this.state.full) return
      this.stopFlip()
      this.state.full = true
      this.state.fallbackDialog = false
      await this.updateComplete
      let entered = false
      if (typeof this.requestFullscreen === 'function') {
        try {
          await this.requestFullscreen()
          entered = true
        } catch (error) {
          console.warn('[also-bigclock] 浏览器全屏失败，降级为组件内遮罩', error)
        }
      }
      if (!entered) await this.openFallbackDialog()
      await this.initFlip()
    },
    async openFallbackDialog() {
      this.state.fallbackDialog = true
      await this.updateComplete
      const dialog = this.shadowRoot?.querySelector('dialog')
      try {
        if (dialog && !dialog.open) dialog.showModal()
      } catch {
        await this.closeFullscreen()
      }
    },
    async exitFullscreen() {
      if (!this.state.full) return
      if (document.fullscreenElement === this) {
        try { await document.exitFullscreen(); return } catch { /* 继续恢复组件状态 */ }
      }
      const dialog = this.shadowRoot?.querySelector('dialog')
      if (dialog?.open) dialog.close()
      else await this.closeFullscreen()
    },
    async closeFullscreen() {
      if (!this.state.full || this.state.closing) return
      this.state.closing = true
      this.stopFlip()
      const dialog = this.shadowRoot?.querySelector('dialog')
      if (dialog?.open) dialog.close()
      this.state.full = false
      this.state.fallbackDialog = false
      await this.updateComplete
      await this.initFlip()
      this.state.closing = false
    },
    onFullscreenChange() {
      if (!this.state.full || this.state.fallbackDialog) return
      if (document.fullscreenElement !== this) void this.closeFullscreen()
    },
    onDialogCancel(event) { event.preventDefault(); void this.exitFullscreen() },
    onDialogClose() { void this.closeFullscreen() },
    toggleFullscreen() {
      if (this.state.full) void this.exitFullscreen()
      else void this.enterFullscreen()
    },
    cleanup() {
      this.stopFlip()
      this.stopTimer()
      this.removeEventListener('wheel', this.onWheel)
      document.removeEventListener('fullscreenchange', this.onFullscreenChange)
      if (document.fullscreenElement === this) void document.exitFullscreen().catch(() => { /* 忽略 */ })
      const dialog = this.shadowRoot?.querySelector('dialog')
      if (dialog?.open) dialog.close()
      this.state.full = false
      this.state.fallbackDialog = false
    },
  },
})
const __template = "with (__ctx) {\n    return __html`${(full && fallbackDialog) ? __html`<dialog @cancel=${(__event) => { const $event = __event;  const __value = (onDialogCancel); if (typeof __value === 'function') __value(__event); }} @close=${(__event) => { const $event = __event;  const __value = (onDialogClose); if (typeof __value === 'function') __value(__event); }} class=\"screen ${__class((''))}\"><div @dblclick=${(__event) => { const $event = __event;  const __value = (toggleFullscreen); if (typeof __value === 'function') __value(__event); }} class=\"${__class((full ? 'widget full' : 'widget'))}\"><button type=\"button\" title=\"${(full ? '退出全屏（Esc）' : '时钟组件全屏')}\" @click=${(__event) => { const $event = __event;  const __value = (toggleFullscreen); if (typeof __value === 'function') __value(__event); }} @dblclick=${(__event) => { const $event = __event;  const __value = (stopEvent); if (typeof __value === 'function') __value(__event); }} class=\"fs ${__class((''))}\">${__interp((full ? '退出全屏' : '⛶'))}</button><div class=\"flip ${__class((''))}\"></div>${(!hasFlip) ? __html`<div class=\"time ${__class((''))}\">${__interp((time))}</div>` : nothing}<div class=\"date ${__class((''))}\">${__interp((dateText))}</div></div></dialog>` : __html`<div @dblclick=${(__event) => { const $event = __event;  const __value = (toggleFullscreen); if (typeof __value === 'function') __value(__event); }} class=\"${__class((full ? 'widget full' : 'widget'))}\"><button type=\"button\" title=\"${(full ? '退出全屏（Esc）' : '时钟组件全屏')}\" @click=${(__event) => { const $event = __event;  const __value = (toggleFullscreen); if (typeof __value === 'function') __value(__event); }} @dblclick=${(__event) => { const $event = __event;  const __value = (stopEvent); if (typeof __value === 'function') __value(__event); }} class=\"fs ${__class((''))}\">${__interp((full ? '退出全屏' : '⛶'))}</button><div class=\"flip ${__class((''))}\"></div>${(!hasFlip) ? __html`<div class=\"time ${__class((''))}\">${__interp((time))}</div>` : nothing}<div class=\"date ${__class((''))}\">${__interp((dateText))}</div></div>`}\n    `;\n}"
const __style = "\n:host { display: block; width: 100%; height: 100%; }\n:host(:fullscreen) { width: 100vw; height: 100vh; background: #17181c; }\n.widget { position: relative; box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; background: #17181c; border-radius: var(--widget-radius, inherit); overflow: hidden; cursor: pointer; user-select: none; container-type: size; }\n.widget.full { border-radius: 0; cursor: default; }\n.flip { display: flex; align-items: center; justify-content: center; width: 100%; }\n.time { font-size: 34px; font-weight: 700; line-height: 1.1; color: #fff; font-variant-numeric: tabular-nums; letter-spacing: .02em; }\n.date { font-size: 13px; color: rgba(255,255,255,.78); font-variant-numeric: tabular-nums; }\n.fs { position: absolute; top: 8px; right: 8px; z-index: 2; width: 24px; height: 24px; border: 0; border-radius: 7px; cursor: pointer; display: flex; align-items: center; justify-content: center; background: rgba(255,255,255,.12); color: rgba(255,255,255,.85); opacity: 0; transition: opacity .15s ease, background .15s ease; font-size: 14px; }\n.widget:hover .fs, .widget.full .fs { opacity: 1; }\n.fs:hover { background: rgba(255,255,255,.24); }\n.widget.full .date { font-size: min(5.5vw, 8vh); color: rgba(255,255,255,.85); }\n.widget.full .fs { width: auto; min-width: 92px; height: 44px; padding: 0 14px; border-radius: 12px; font-size: 14px; font-weight: 600; }\n.flip-clock { font-size: min(6.5cqw, 20cqh); --font-family: \"Helvetica Neue\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif; justify-content: center; width: 100%; overflow: hidden; }\n.flip-clock .flip-clock-divider { color: rgba(255,255,255,.75); }\n.flip-clock .flip-clock-card-item-inner .top,\n.flip-clock .flip-clock-card-item-inner .bottom { background: #2a2b31; }\n.flip-clock .flip-clock-card { color: #eceef2; }\ndialog.screen { position: fixed; inset: 0; box-sizing: border-box; width: auto; height: auto; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: #17181c; color: inherit; overflow: hidden; }\ndialog.screen::backdrop { background: #000; }\n"
const __configDefaults = {}
const __configSchema = {}
const __manifest = {"id":"also.bigclock","name":"时钟","version":"1.0.0","sdkVersion":"1.0.0","publisherId":"also","entry":"bigclock.widget","tag":"also-bigclock","description":"全屏时钟","defaultSize":"medium","permissions":["fullscreen"],"compatibility":{"minHostVersion":"1.0.0","platforms":["web","electron","tauri"]}}

const __Widget = createWidgetComponent(__script, {
  tag: "also-bigclock",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "bigclock.widget",
})

export default __Widget