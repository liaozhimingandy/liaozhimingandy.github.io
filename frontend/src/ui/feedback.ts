/**
 * 自建 M3 toast / confirm 服务，替代 TDesign 的 MessagePlugin / DialogPlugin。
 *
 * 只依赖 DOM，不挂 Vue 实例，因此任何页面、任何异步流程都能直接调用。
 * 颜色使用 body 上的 M3 角色；暗色时自动补 .m3-dark。
 */

type Tone = 'info' | 'success' | 'warning' | 'error'

let layer: HTMLElement | null = null

function ensureLayer(): HTMLElement {
  if (layer?.isConnected) return layer
  layer = document.createElement('div')
  layer.className = 'm3-toast-layer'
  layer.setAttribute('role', 'status')
  layer.setAttribute('aria-live', 'polite')
  document.body.appendChild(layer)
  return layer
}

function toast(message: string, _tone: Tone, duration = 2200): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  const host = ensureLayer()
  const el = document.createElement('div')
  el.className = 'm3-toast'
  el.textContent = message
  host.appendChild(el)
  window.setTimeout(() => {
    el.style.opacity = '0'
    el.style.transform = 'translateY(4px)'
    el.style.transition = 'opacity .16s, transform .16s'
    window.setTimeout(() => el.remove(), 180)
  }, duration)
  return Promise.resolve()
}

function isDark(): boolean {
  return Boolean(document.querySelector('.nav-page--dark')) || document.documentElement.classList.contains('dark')
}

export const MessagePlugin = {
  success: (message: string) => toast(message, 'success'),
  info: (message: string) => toast(message, 'info'),
  warning: (message: string) => toast(message, 'warning', 2600),
  error: (message: string) => toast(message, 'error', 3000),
  loading: (message: string) => toast(message, 'info', 6000),
  closeAll: () => layer?.replaceChildren(),
}

type ConfirmButton = string | { content?: string; theme?: 'default' | 'primary' | 'danger' | 'warning' }
type ConfirmConfig = {
  header?: string
  body?: string
  confirmBtn?: ConfirmButton
  cancelBtn?: ConfirmButton
  onConfirm?: () => void | Promise<void>
  onCancel?: () => void
  closeOnOverlayClick?: boolean
}

export type DialogInstance = { hide: () => void; destroy: () => void }

function buttonText(btn: ConfirmButton | undefined, fallback: string): string {
  if (typeof btn === 'string') return btn
  return btn?.content ?? fallback
}

function confirm(config: ConfirmConfig): DialogInstance {
  const scrim = document.createElement('div')
  scrim.className = `m3-scrim${isDark() ? ' m3-dark' : ''}`
  scrim.setAttribute('role', 'dialog')
  scrim.setAttribute('aria-modal', 'true')

  const dialog = document.createElement('section')
  dialog.className = 'm3-dialog'
  dialog.style.width = 'min(520px, 92vw)'

  const header = document.createElement('header')
  header.className = 'm3-dialog__header'
  const title = document.createElement('div')
  title.className = 'm3-dialog__title'
  title.textContent = config.header ?? '确认操作'
  header.appendChild(title)

  const closeBtn = document.createElement('button')
  closeBtn.className = 'm3-dialog__close'
  closeBtn.type = 'button'
  closeBtn.setAttribute('aria-label', '关闭')
  closeBtn.textContent = '×'
  header.appendChild(closeBtn)

  const body = document.createElement('div')
  body.className = 'm3-dialog__body'
  const p = document.createElement('p')
  p.style.margin = '0'
  p.style.fontSize = '14px'
  p.style.lineHeight = '1.7'
  p.textContent = config.body ?? ''
  body.appendChild(p)

  const footer = document.createElement('footer')
  footer.className = 'm3-dialog__footer'

  let closed = false
  function hide(): void {
    if (closed) return
    closed = true
    scrim.remove()
    document.removeEventListener('keydown', onKey)
  }
  function cancel(): void {
    config.onCancel?.()
    hide()
  }
  function destroy(): void { hide() }

  const cancelBtn = document.createElement('button')
  cancelBtn.className = 'm3-btn m3-btn--sm m3-btn--outline m3-btn--square'
  cancelBtn.type = 'button'
  cancelBtn.textContent = buttonText(config.cancelBtn, '取消')
  cancelBtn.onclick = cancel

  const confirmBtn = document.createElement('button')
  const danger = typeof config.confirmBtn === 'object' && config.confirmBtn?.theme === 'danger'
  confirmBtn.className = `m3-btn m3-btn--sm m3-btn--square ${danger ? 'm3-btn--filled m3-btn--danger' : 'm3-btn--filled'}`
  confirmBtn.type = 'button'
  confirmBtn.textContent = buttonText(config.confirmBtn, '确定')
  confirmBtn.onclick = async () => {
    await config.onConfirm?.()
    if (!closed) hide()
  }

  footer.append(cancelBtn, confirmBtn)
  dialog.append(header, body, footer)
  scrim.appendChild(dialog)

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') cancel()
  }
  closeBtn.onclick = cancel
  scrim.onclick = (event) => {
    if (event.target === scrim && config.closeOnOverlayClick !== false) cancel()
  }
  document.addEventListener('keydown', onKey)
  document.body.appendChild(scrim)
  confirmBtn.focus()

  return { hide, destroy }
}

export const DialogPlugin = {
  confirm,
  alert: (config: Omit<ConfirmConfig, 'cancelBtn'>) => {
    const instance = confirm({ ...config, cancelBtn: undefined })
    return instance
  },
}
