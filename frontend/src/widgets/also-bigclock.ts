/**
 * also-bigclock：翻页时钟（Lit）。
 *
 * 全屏策略：
 * - 优先调用组件宿主元素的 requestFullscreen()，进入整个浏览器/整块屏幕的全屏；
 *   全屏元素只有 <also-bigclock> 自身，宿主页面、导航和分类都会被浏览器隐藏。
 * - 不使用网页根元素的浏览器全屏 API。那会把整个网页一起带进全屏，用户仍能看到
 *   导航与侧栏，不是「时钟屏保」。
 * - 极少数环境（沙箱 iframe、无 Fullscreen API）会降级为组件内 dialog 覆盖视口，
 *   此时仍有明确的「退出全屏」按钮。
 * - 全屏状态拦截 wheel 事件，避免事件冒泡到 NavCanvas 触发分类切换或页面滚动。
 *
 * FlipClock 是框架无关 DOM 渲染；进入/退出全屏会重挂载节点，所以切换时先销毁
 * 旧实例再创建，避免两个时钟同时跑定时器。
 */
import { LitElement, css, html, unsafeCSS } from 'lit'
import { clock, flipClock, theme, type Clock, type FlipClock as FlipClockInstance } from 'flipclock'
import 'flipclock/themes/flipclock'
import flipTheme from './flipclock-theme.css?raw'
import type { WidgetCardConfig } from './sdk.ts'
import { defineWidget } from './sdk.ts'
import { officialWidgetManifest } from './official-widgets.ts'
import type { WidgetContext } from './widget-context.ts'

export class AlsoBigClock extends LitElement {
  static override properties = { context: { attribute: false }, config: { attribute: false } }
  declare context?: WidgetContext
  declare config?: WidgetCardConfig

  private now = new Date()
  private flip: FlipClockInstance<Clock> | null = null
  private flipHost: HTMLElement | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  /** 是否处于组件全屏（浏览器全屏或 dialog 降级）。 */
  private full = false
  /** requestFullscreen 不可用时，是否使用 dialog 顶层层兜底。 */
  private fallbackDialog = false
  /** 防止 close 事件与 fullscreenchange 重复走恢复流程。 */
  private closing = false

  static override styles = [
    // FlipClock 主题：原本由 document 全局样式提供；Shadow DOM 内必须显式注入。
    // 放在数组第一位，后面的组件样式才能覆盖主题里的默认字号/宽度。
    css`${unsafeCSS(flipTheme)}`,
    css`
      :host { display: block; width: 100%; height: 100%; }
      /* 宿主元素进入浏览器全屏时，浏览器会把它移出原卡片；这里显式铺满整屏。 */
      :host(:fullscreen) { width: 100vw; height: 100vh; background: #17181c; }
      .widget { position: relative; box-sizing: border-box; width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; background: #17181c; border-radius: var(--widget-radius, inherit); overflow: hidden; cursor: pointer; user-select: none; container-type: size; }
      .widget.full { border-radius: 0; cursor: default; }
      .flip { display: flex; align-items: center; justify-content: center; width: 100%; }
      .time { font-size: 34px; font-weight: 700; line-height: 1.1; color: #fff; font-variant-numeric: tabular-nums; letter-spacing: .02em; }
      .date { font-size: 13px; color: rgba(255,255,255,.78); font-variant-numeric: tabular-nums; }
      .fs { position: absolute; top: 8px; right: 8px; z-index: 2; width: 24px; height: 24px; border: 0; border-radius: 7px; cursor: pointer; display: flex; align-items: center; justify-content: center; background: rgba(255,255,255,.12); color: rgba(255,255,255,.85); opacity: 0; transition: opacity .15s ease, background .15s ease; font-size: 14px; }
      .widget:hover .fs, .widget.full .fs { opacity: 1; }
      .fs:hover { background: rgba(255,255,255,.24); }
      .widget.full .date { font-size: min(5.5vw, 8vh); color: rgba(255,255,255,.85); }
      .widget.full .fs { width: auto; min-width: 92px; height: 44px; padding: 0 14px; border-radius: 12px; font-size: 14px; font-weight: 600; }
      .flip-clock { font-size: min(6.5cqw, 20cqh); --font-family: "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif; justify-content: center; width: 100%; overflow: hidden; }
      .flip-clock .flip-clock-divider { color: rgba(255,255,255,.75); }
      .flip-clock .flip-clock-card-item-inner .top,
      .flip-clock .flip-clock-card-item-inner .bottom { background: #2a2b31; }
      .flip-clock .flip-clock-card { color: #eceef2; }

      /* 仅当浏览器 Fullscreen API 不可用时启用的组件内兜底层。 */
      dialog.screen {
        position: fixed;
        inset: 0;
        box-sizing: border-box;
        width: auto;
        height: auto;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 0;
        border: 0;
        background: #17181c;
        color: inherit;
        overflow: hidden;
      }
      dialog.screen::backdrop { background: #000; }
    `,
  ]

  override connectedCallback(): void {
    super.connectedCallback()
    this.timer = setInterval(() => { this.now = new Date(); this.requestUpdate() }, 1000)
    // passive:false 才能阻止滚轮；监听在宿主上，Shadow DOM 内的 wheel 冒泡到这里后
    // 被截断，不会再传给 NavCanvas 的 window/document 监听器。
    this.addEventListener('wheel', this.onWheel, { passive: false })
    document.addEventListener('fullscreenchange', this.onFullscreenChange)
    this.updateComplete.then(() => this.initFlip())
  }

  override disconnectedCallback(): void {
    this.stopFlip()
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.removeEventListener('wheel', this.onWheel)
    document.removeEventListener('fullscreenchange', this.onFullscreenChange)
    if (document.fullscreenElement === this) void document.exitFullscreen().catch(() => { /* 忽略 */ })
    const dialog = this.shadowRoot?.querySelector('dialog')
    if (dialog?.open) dialog.close()
    this.full = false
    this.fallbackDialog = false
    super.disconnectedCallback()
  }

  /**
   * 全屏时拦住滚轮：分类切换由 NavCanvas 监听滚轮完成，这里必须阻止冒泡与默认滚动。
   * 始终用非 passive 监听，普通卡片状态下不拦截，避免影响画布正常翻页。
   */
  private onWheel = (event: WheelEvent): void => {
    if (!this.full) return
    event.preventDefault()
    event.stopPropagation()
  }

  /** FlipClock 实例只能挂在一个 DOM 节点上；切换全屏前先停掉旧节点上的实例。 */
  private stopFlip(): void {
    try { this.flip?.stop(); this.flip?.unmount() } catch { /* 第三方库清理失败不影响卡片 */ }
    this.flip = null
    this.flipHost = null
  }

  private initFlip(): void {
    this.flipHost = this.shadowRoot?.querySelector('.flip') ?? null
    if (!this.flipHost || this.flip) return
    try {
      this.flip = flipClock({
        parent: this.flipHost,
        face: clock({ format: 'HH:mm:ss' }),
        theme: theme({ dividers: ':' }),
        timer: 1000,
        autoStart: true,
      })
      // 初始化成功后再渲染一次，把「加载失败兜底文本」移除。
      this.requestUpdate()
    } catch (error) {
      console.warn('[also-bigclock] FlipClock 初始化失败，回退纯文本时间', error)
      this.flip = null
      this.requestUpdate()
    }
  }

  /** 先切出 full 模板，再请求宿主元素全屏；全屏失败时降级到 dialog 顶层层。 */
  private async enterFullscreen(): Promise<void> {
    if (this.full) return
    this.stopFlip()
    this.full = true
    this.fallbackDialog = false
    await this.requestUpdate()

    let entered = false
    if (typeof this.requestFullscreen === 'function') {
      try {
        await this.requestFullscreen()
        // Promise 成功即浏览器已接受全屏请求；不要再用 fullscreenElement 二次判定，
        // 某些浏览器在事件派发前读到的仍是旧值，会误判成失败并套一层 dialog。
        entered = true
      } catch (error) {
        console.warn('[also-bigclock] 浏览器全屏失败，降级为组件内遮罩', error)
      }
    }

    if (!entered) await this.openFallbackDialog()
    this.initFlip()
  }

  /** 浏览器不支持或 iframe 禁止全屏时的兜底：dialog 进入 Top Layer，仍是组件自身铺满。 */
  private async openFallbackDialog(): Promise<void> {
    this.fallbackDialog = true
    await this.requestUpdate()
    const dialog = this.shadowRoot?.querySelector('dialog')
    try {
      if (dialog && !dialog.open) dialog.showModal()
    } catch (error) {
      console.warn('[also-bigclock] 组件全屏兜底也失败', error)
      await this.closeFullscreen()
    }
  }

  /** 只退出本组件自己的全屏；不触碰宿主页面或其他元素的全屏状态。 */
  private async exitFullscreen(): Promise<void> {
    if (!this.full) return
    if (document.fullscreenElement === this) {
      try {
        await document.exitFullscreen()
        return
      } catch {
        // 浏览器拒绝退出时继续走组件状态恢复，避免按钮点不动
      }
    }
    const dialog = this.shadowRoot?.querySelector('dialog')
    if (dialog?.open) dialog.close()
    else await this.closeFullscreen()
  }

  private async closeFullscreen(): Promise<void> {
    if (!this.full || this.closing) return
    this.closing = true
    this.stopFlip()
    const dialog = this.shadowRoot?.querySelector('dialog')
    if (dialog?.open) dialog.close()
    this.full = false
    this.fallbackDialog = false
    await this.requestUpdate()
    this.initFlip()
    this.closing = false
  }

  /** 浏览器 Esc / 系统退出全屏时同步组件状态；只处理自己的全屏元素。 */
  private onFullscreenChange = (): void => {
    if (!this.full || this.fallbackDialog) return
    if (document.fullscreenElement !== this) void this.closeFullscreen()
  }

  /** dialog 兜底层的 Esc：阻止默认关闭，统一走恢复流程。 */
  private onDialogCancel = (event: Event): void => {
    event.preventDefault()
    void this.exitFullscreen()
  }

  private onDialogClose = (): void => {
    void this.closeFullscreen()
  }

  private toggleFullscreen = (): void => {
    if (this.full) void this.exitFullscreen()
    else void this.enterFullscreen()
  }

  private renderFace(full: boolean) {
    const date = `${String(this.now.getMonth() + 1).padStart(2, '0')}/${String(this.now.getDate()).padStart(2, '0')} ${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][this.now.getDay()]}`
    const time = `${String(this.now.getHours()).padStart(2, '0')}:${String(this.now.getMinutes()).padStart(2, '0')}:${String(this.now.getSeconds()).padStart(2, '0')}`
    return html`
      <div class=${full ? 'widget full' : 'widget'} @dblclick=${this.toggleFullscreen}>
        <button
          class="fs"
          type="button"
          title=${full ? '退出全屏（Esc）' : '时钟组件全屏'}
          aria-label=${full ? '退出全屏' : '时钟组件全屏'}
          @click=${this.toggleFullscreen}
          @dblclick=${(event: Event) => event.stopPropagation()}
        >${full ? '退出全屏' : '⛶'}</button>
        <div class="flip"></div>
        ${this.flip ? '' : html`<div class="time">${time}</div>`}
        <div class="date">${date}</div>
      </div>
    `
  }

  protected override render() {
    const face = this.renderFace(this.full)
    return this.full && this.fallbackDialog
      ? html`<dialog class="screen" @cancel=${this.onDialogCancel} @close=${this.onDialogClose}>${face}</dialog>`
      : face
  }
}

defineWidget('also-bigclock', AlsoBigClock, officialWidgetManifest('bigclock'))
declare global { interface HTMLElementTagNameMap { 'also-bigclock': AlsoBigClock } }
