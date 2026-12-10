import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AddRounded, CloseRounded, DeleteOutlineRounded, DownloadRounded, ImageRounded, InfoOutlined,
  PaletteRounded, ScheduleRounded, TuneRounded, UploadRounded,
} from '@mui/icons-material'
import { BUILTIN_WALLPAPERS } from './defaults'
import { SEARCH_ENGINES, type NavSettings, type SearchEngineId } from './types'
import { NavClock } from './NavClock'
import { fetchBingWallpapers, type BingWallpaper } from './bing'
import type { Navigation } from './useNavigation'

type SettingsTab = 'general' | 'theme' | 'wallpaper' | 'datetime' | 'about'

interface Props {
  open: boolean
  initialTab?: string
  settings: NavSettings
  onClose: () => void
  onMinimize?: (tab: SettingsTab) => void
  update: (patch: Partial<NavSettings>) => void
  onRefreshBing: () => void
  nav: Navigation
  accountName?: string
  cloudStatus?: string
  onAccount?: () => void
  onSignOut?: () => void
  onAddDock?: () => void
}

const MENU: Array<{ id: SettingsTab; label: string; icon: typeof TuneRounded }> = [
  { id: 'general', label: '常规设置', icon: TuneRounded },
  { id: 'theme', label: '主题标签', icon: PaletteRounded },
  { id: 'wallpaper', label: '壁纸设置', icon: ImageRounded },
  { id: 'datetime', label: '时间日期', icon: ScheduleRounded },
  { id: 'about', label: '关于我们', icon: InfoOutlined },
]

const COLUMN_OPTIONS = [4, 6, 8, 10, 12, 14]
const DATE_COLORS = ['', '#ffffff', '#93c5fd', '#fca5a5', '#fbbf24', '#86efac', '#d8b4fe']
const ICON_COLORS = ['', '#ffffff', '#027aff', '#0a8756', '#e34d59', '#f5c542', '#6b6f76']
const ICON_BG_COLORS = ['', '#ffffff', '#e8f1ff', '#e6f7ef', '#fdeaea', '#fff7dc', '#eef0f4']

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}

function normalizeTab(tab?: string): SettingsTab {
  if (tab === 'theme' || tab === 'wallpaper' || tab === 'datetime' || tab === 'about' || tab === 'general') return tab
  if (tab === 'icons') return 'theme'
  if (tab === 'data' || tab === 'clock') return 'general'
  return 'general'
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (value: boolean) => void; label?: string }) {
  return <button className={`ios-switch${on ? ' ios-switch--on' : ''}`} type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
}

function Seg({ value, options, onChange }: { value: string | number; options: Array<{ v: string | number; label: string }>; onChange: (v: string | number) => void }) {
  return (
    <div className="mode-switch">
      {options.map((o) => (
        <button key={o.v} type="button" className={value === o.v ? 'active' : ''} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  )
}

function SliderRow({ label, value, min, max, step, unit = 'px', onChange }: {
  label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void
}) {
  return (
    <div className="slider-row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <em>{unit === '%' ? `${Math.round(value * 100)}%` : `${value}${unit}`}</em>
    </div>
  )
}

function ColorDots({ colors, value, fallback, onChange }: { colors: string[]; value: string; fallback: string; onChange: (c: string) => void }) {
  return (
    <div className="color-dots">
      {colors.map((c) => (
        <button key={c || 'default'} className={`color-dot${value === c ? ' color-dot--active' : ''}`} type="button" title={c || '默认'} style={c ? { background: c } : undefined} onClick={() => onChange(c)} />
      ))}
      <input className="color-picker" type="color" title="自定义颜色" value={value || fallback} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function SwitchRow({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="set-row set-row--switch">
      <span className="switch-label">{label}</span>
      <Toggle on={on} onChange={onChange} label={label} />
    </div>
  )
}

export function NavSettings({
  open, initialTab, settings, onClose, onMinimize, update, onRefreshBing, nav,
  accountName, cloudStatus, onAccount, onSignOut, onAddDock,
}: Props) {
  const [tab, setTab] = useState<SettingsTab>(normalizeTab(initialTab))
  const [zoomed, setZoomed] = useState(false)
  const [onlineOpen, setOnlineOpen] = useState(false)
  const [bingList, setBingList] = useState<BingWallpaper[]>([])
  const [bingLoading, setBingLoading] = useState(false)
  const [feedback, setFeedback] = useState('')
  const wallpaperInput = useRef<HTMLInputElement | null>(null)
  const importInput = useRef<HTMLInputElement | null>(null)

  useEffect(() => { if (open) { setTab(normalizeTab(initialTab)); setFeedback('') } }, [open, initialTab])

  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, onClose])

  const loadBingList = useCallback(async () => {
    if (bingLoading || bingList.length) return
    setBingLoading(true)
    try { setBingList(await fetchBingWallpapers()) } catch (e) { setFeedback(e instanceof Error ? e.message : 'Bing 壁纸获取失败') } finally { setBingLoading(false) }
  }, [bingLoading, bingList.length])

  useEffect(() => { if (onlineOpen) void loadBingList() }, [onlineOpen, loadBingList])

  if (!open) return null

  const isSignedIn = String(cloudStatus ?? '').includes('已登录')
  const userInitial = (accountName?.trim()?.[0] ?? '游').toUpperCase()
  const statusText = cloudStatus || (accountName ? `已登录：${accountName}` : '游客（未登录，仅本机保存）')

  const previewStyle: React.CSSProperties = settings.wallpaperId === 'custom' && settings.customWallpaper
    ? { backgroundImage: `url(${settings.customWallpaper})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : settings.wallpaperId === 'bing' && settings.bingWallpaper
      ? { backgroundImage: `url(${settings.bingWallpaper})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : { background: BUILTIN_WALLPAPERS.find((w) => w.id === settings.wallpaperId)?.css ?? BUILTIN_WALLPAPERS[0]?.css ?? '#dbe4f0' }

  const applyBingWallpaper = (index = 0, autoDaily = false) => {
    const bing = bingList[index]
    if (!bing) { void loadBingList(); return }
    update({ wallpaperId: 'bing', bingWallpaper: bing.url, bingWallpaperDate: bing.date ?? '', wallpaperAutoDaily: autoDaily })
    setFeedback(autoDaily ? '已开启每天自动更新 Bing 壁纸' : `已固定 ${bing.date || '今天'} 壁纸：${bing.title}`)
    if (autoDaily) onRefreshBing()
  }

  const toggleAutoDaily = () => {
    if (settings.wallpaperAutoDaily) {
      update({ wallpaperAutoDaily: false })
      setFeedback('已关闭自动更新，当前壁纸保持不变')
    } else {
      update({ wallpaperAutoDaily: true, wallpaperId: 'bing' })
      onRefreshBing()
      setFeedback('已开启每天自动更新 Bing 壁纸')
    }
  }

  const uploadWallpaper = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const maxW = 1600
        const scale = Math.min(1, maxW / img.width)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        update({ wallpaperId: 'custom', customWallpaper: canvas.toDataURL('image/jpeg', 0.8), wallpaperAutoDaily: false })
        setFeedback('自定义壁纸已应用')
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="set-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`set-window${zoomed ? ' set-window--zoom' : ''}`} role="dialog" aria-label="个性化设置">
        <div className="set-lights">
          <div className="mac-lights">
            <button className="mac-light mac-light--min" type="button" title="最小化" onClick={() => (onMinimize ? onMinimize(tab) : onClose())}><span>—</span></button>
            <button className="mac-light mac-light--zoom" type="button" title={zoomed ? '还原' : '放大'} onClick={() => setZoomed(!zoomed)}><span>{zoomed ? '−' : '⤢'}</span></button>
            <button className="mac-light mac-light--close" type="button" title="关闭" onClick={onClose}><span>✕</span></button>
          </div>
        </div>
        <button className="set-close" type="button" aria-label="关闭设置" onClick={onClose}><CloseRounded sx={{ fontSize: 18 }} /></button>

        <div className="set-layout">
          <aside className="set-menu">
            <div className="set-user" title={accountName || '游客（未登录）'}>
              <span className={`set-user__avatar${isSignedIn ? ' set-user__avatar--signed' : ''}`}>{userInitial}</span>
              <span className="set-user__name">{accountName || '游客'}</span>
            </div>
            {MENU.map((m) => {
              const Icon = m.icon
              return (
                <button key={m.id} className={`set-menu__item${tab === m.id ? ' set-menu__item--active' : ''}`} type="button" onClick={() => setTab(m.id)}>
                  <Icon sx={{ fontSize: 16 }} /><span>{m.label}</span>
                </button>
              )
            })}
          </aside>

          <div className="settings-body">
            {tab === 'general' && (
              <>
                <section className="set-section">
                  <div className="set-title">账号与云同步</div>
                  <div className="account-card">
                    <div className={`account-status${isSignedIn ? ' account-status--on' : ''}`}>
                      <span className="account-dot" /><span className="account-text">{statusText}</span>
                    </div>
                    <button className={`ghost-btn${isSignedIn ? ' ghost-btn--danger' : ''}`} type="button" onClick={isSignedIn ? onSignOut : onAccount}>
                      {isSignedIn ? '退出登录' : '登录账户中心'}
                    </button>
                  </div>
                  <div className="set-hint">登录后布局与设置自动云端同步（无操作 5 秒自动推送，跨设备一致）；退出登录仅登出本系统，不影响其它应用的登录状态。</div>
                </section>

                <section className="set-section">
                  <div className="set-title">常规设置</div>
                  <div className="slider-row">
                    <span>布局模式</span>
                    <Seg value={settings.layout} onChange={(v) => update({ layout: v as NavSettings['layout'] })} options={[{ v: 'full', label: '◫ 完整模式' }, { v: 'simple', label: '○ 简洁模式' }]} />
                    <em />
                  </div>
                  <div className="slider-row">
                    <span>默认引擎</span>
                    <Seg value={settings.searchEngine} onChange={(v) => update({ searchEngine: v as SearchEngineId })} options={SEARCH_ENGINES.map((e) => ({ v: e.id, label: e.name }))} />
                    <em />
                  </div>
                  <SliderRow label="时钟下移" value={settings.clockOffset} min={0} max={200} step={2} onChange={(v) => update({ clockOffset: v })} />
                  <div className="set-label set-label--group">搜索和标签打开方式</div>
                  <SwitchRow label="标签新页面打开" on={!!settings.openLinkNewTab} onChange={(v) => update({ openLinkNewTab: v })} />
                  <SwitchRow label="进入程序自动聚焦搜索" on={!!settings.autoFocusSearch} onChange={(v) => update({ autoFocusSearch: v })} />
                </section>

                <section className="set-section">
                  <div className="set-label">Dock 应用管理</div>
                  <div className="dock-list">
                    {settings.dockLinks.map((link, i) => (
                      <div className="dock-row" key={link.url + i}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={link.favicon || `/v1/favicon?host=${encodeURIComponent(hostOf(link.url))}`} alt={link.title} onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden' }} />
                        <span className="dock-row__title">{link.title}</span>
                        <span className="dock-row__host">{hostOf(link.url)}</span>
                        <button className="dock-row__del" type="button" title="移除" onClick={() => update({ dockLinks: settings.dockLinks.filter((_, j) => j !== i) })}><DeleteOutlineRounded sx={{ fontSize: 15 }} /></button>
                      </div>
                    ))}
                  </div>
                  <div className="dock-add">
                    <button className="ghost-btn" type="button" onClick={onAddDock}><AddRounded sx={{ fontSize: 14 }} /> 从组件中心添加（在线选站 / 手工填写）</button>
                  </div>
                  <div className="set-row">
                    <button className="ghost-btn" type="button" onClick={() => nav.backup()}><DownloadRounded sx={{ fontSize: 14 }} /> 导出 JSON 备份</button>
                    <button className="ghost-btn" type="button" onClick={() => importInput.current?.click()}><UploadRounded sx={{ fontSize: 14 }} /> 导入恢复</button>
                    <input ref={importInput} hidden type="file" accept="application/json,.json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setFeedback(nav.restore(await f.text()) ? '已恢复备份' : '备份文件无效'); e.target.value = '' }} />
                    <button className="ghost-btn" type="button" onClick={() => { nav.clearAll(); setFeedback('已切换极简模式') }}>切换极简单模式</button>
                    <button className="ghost-btn ghost-btn--danger" type="button" onClick={() => { if (confirm('恢复默认布局？当前数据会被覆盖。')) { nav.resetAll(); setFeedback('已恢复默认布局') } }}>恢复默认布局</button>
                  </div>
                </section>
              </>
            )}

            {tab === 'theme' && (
              <section className="set-section">
                <div className="set-title">主题标签</div>
                <div className="slider-row">
                  <span>主题模式</span>
                  <Seg value={settings.mode} onChange={(v) => update({ mode: v as NavSettings['mode'] })} options={[{ v: 'light', label: '☀ 亮色' }, { v: 'dark', label: '🌙 暗黑' }, { v: 'system', label: '🖥 跟随系统' }]} />
                  <em />
                </div>
                <SliderRow label="卡片透明度" value={settings.cardOpacity} min={0.35} max={1} step={0.01} unit="%" onChange={(v) => update({ cardOpacity: v })} />
                <SliderRow label="卡片圆角" value={settings.cardRadius} min={8} max={32} step={1} onChange={(v) => update({ cardRadius: v })} />

                <div className="set-label set-label--group">Dock栏和侧栏</div>
                <div className="set-row set-row--switch">
                  <span className="switch-label">开启Dock栏</span>
                  <Seg value={settings.dockMode} onChange={(v) => update({ dockMode: v as NavSettings['dockMode'] })} options={[{ v: 'off', label: '关闭' }, { v: 'linked', label: '联动' }, { v: 'independent', label: '独立' }]} />
                </div>
                <div className="set-row set-row--switch">
                  <span className="switch-label">Dock和侧边背景色</span>
                  <ColorDots colors={['', '#11151c96', '#ffffff96', '#0f172ab0']} value={settings.dockSideBg} fallback="#11151c" onChange={(c) => update({ dockSideBg: c })} />
                </div>
                <SwitchRow label="垃圾桶" on={!!settings.trashEnabled} onChange={(v) => update({ trashEnabled: v })} />
                <SwitchRow label="保留上次查看的分类" on={!!settings.rememberBoard} onChange={(v) => update({ rememberBoard: v })} />
                <SwitchRow label="页面首尾循环滚动" on={!!settings.loopScroll} onChange={(v) => update({ loopScroll: v })} />
                <SwitchRow label="侧栏开关" on={!!settings.sidebarExpanded} onChange={(v) => update({ sidebarExpanded: v })} />
                <SwitchRow label="侧栏自动隐藏" on={!!settings.sidebarAutoHide} onChange={(v) => update({ sidebarAutoHide: v })} />
                <div className="set-row set-row--switch">
                  <span className="switch-label">侧栏位置</span>
                  <div className="mode-switch mode-switch--lr">
                    <span className="lr-label">左侧</span>
                    <Toggle on={settings.sidebarPosition === 'right'} onChange={(v) => update({ sidebarPosition: v ? 'right' : 'left' })} label="侧栏位置" />
                    <span className="lr-label">右侧</span>
                  </div>
                </div>
                <div className="set-row set-row--switch">
                  <span className="switch-label">个人中心位置</span>
                  <div className="mode-switch mode-switch--lr">
                    <span className="lr-label">左侧</span>
                    <Toggle on={settings.profilePosition === 'right'} onChange={(v) => update({ profilePosition: v ? 'right' : 'left' })} label="个人中心位置" />
                    <span className="lr-label">右侧</span>
                  </div>
                </div>
                <div className="layout-hint">鼠标滚轮上下翻页切换分类：滚到底自动进入下一个分类；开启循环后最后一个分类再往下会回到第一个。</div>

                <div className="set-label set-label--group">图标和字体</div>
                <div className="set-row set-row--switch">
                  <span className="switch-label">图标字体颜色</span>
                  <ColorDots colors={ICON_COLORS} value={settings.iconFontColor} fallback="#027aff" onChange={(c) => update({ iconFontColor: c })} />
                </div>
                <SwitchRow label="图标背景" on={!!settings.iconBgEnabled} onChange={(v) => update({ iconBgEnabled: v })} />
                {settings.iconBgEnabled && (
                  <div className="set-row set-row--switch">
                    <span className="switch-label">图标背景颜色</span>
                    <ColorDots colors={ICON_BG_COLORS} value={settings.iconBgColor} fallback="#e8f1ff" onChange={(c) => update({ iconBgColor: c })} />
                  </div>
                )}
                <SliderRow label="图标大小" value={settings.iconSize} min={32} max={80} step={1} onChange={(v) => update({ iconSize: v })} />
                <SliderRow label="图标圆角" value={settings.iconRadius} min={4} max={24} step={1} onChange={(v) => update({ iconRadius: v })} />
                <SliderRow label="图标列距" value={settings.deskGap} min={6} max={40} step={1} onChange={(v) => update({ deskGap: v })} />
                <SliderRow label="两侧留白" value={settings.deskMargin} min={0} max={160} step={2} onChange={(v) => update({ deskMargin: v })} />
                <div className="slider-row">
                  <span>图标最大列数</span>
                  <Seg value={settings.deskColumns} onChange={(v) => update({ deskColumns: Number(v) })} options={[{ v: 0, label: '自动' }, ...COLUMN_OPTIONS.map((n) => ({ v: n, label: String(n) }))]} />
                  <em />
                </div>
                <SwitchRow label="标签Tooltip文字提示" on={!!settings.showTooltip} onChange={(v) => update({ showTooltip: v })} />
                <div className="layout-hint">列数「自动」按窗口宽度自适应；固定列数即 4×N、12×N 等网格密度；图标列距控制卡片之间的留白。</div>
              </section>
            )}

            {tab === 'wallpaper' && (
              <section className="set-section">
                <div className="wallpaper-preview" style={previewStyle} />
                <div className="wallpaper-actions">
                  <button className={`wallpaper-btn wallpaper-btn--primary${onlineOpen ? ' wallpaper-btn--open' : ''}`} type="button" onClick={() => setOnlineOpen(!onlineOpen)}>在线壁纸</button>
                  <button className="wallpaper-btn" type="button" onClick={() => { update({ wallpaperId: 'bing', wallpaperAutoDaily: true, wallpaperBlur: 0, overlay: 0.2 }); onRefreshBing(); setFeedback('已恢复默认：每天自动更新 Bing 壁纸') }}>恢复默认</button>
                </div>
                <div className="set-row set-row--switch">
                  <span className="switch-label">每天自动换 Bing 壁纸</span>
                  <Toggle on={!!settings.wallpaperAutoDaily} onChange={toggleAutoDaily} label="每天自动换 Bing 壁纸" />
                </div>
                <div className="layout-hint">默认每天自动更新；点选内置渐变、某一天的 Bing 图或上传自定义壁纸后，自动关闭并保持你的选择。</div>

                {onlineOpen && (
                  <>
                    <div className="wallpaper-grid">
                      {BUILTIN_WALLPAPERS.map((w) => (
                        <button key={w.id} className={`wallpaper-item${settings.wallpaperId === w.id && !settings.wallpaperAutoDaily ? ' wallpaper-item--active' : ''}`} type="button" style={{ background: w.css }} title={w.name} onClick={() => update({ wallpaperId: w.id, wallpaperAutoDaily: false })}><span>{w.name}</span></button>
                      ))}
                    </div>
                    <div className="set-row">
                      <button className={`ghost-btn${settings.wallpaperAutoDaily ? ' ghost-btn--active' : ''}`} type="button" disabled={bingLoading} onClick={() => applyBingWallpaper(0, true)}><ImageRounded sx={{ fontSize: 14 }} /> {bingLoading ? '获取中…' : settings.wallpaperAutoDaily ? '每日自动更新中' : '开启 Bing 每日壁纸'}</button>
                      <button className="ghost-btn" type="button" onClick={() => wallpaperInput.current?.click()}><UploadRounded sx={{ fontSize: 14 }} /> 上传自定义壁纸</button>
                      <input ref={wallpaperInput} hidden type="file" accept="image/*" onChange={(e) => { uploadWallpaper(e.target.files?.[0]); e.target.value = '' }} />
                    </div>
                    {!!bingList.length && (
                      <div className="wallpaper-grid wallpaper-grid--bing">
                        {bingList.map((w, i) => (
                          <button key={w.date || w.url} className={`wallpaper-item wallpaper-item--photo${settings.wallpaperId === 'bing' && settings.bingWallpaper === w.url ? ' wallpaper-item--active' : ''}`} type="button" style={{ backgroundImage: `url('${w.thumb || w.url}')` }} title={`${w.date ?? ''} ${w.title}（${w.copyright}）`} onClick={() => applyBingWallpaper(i, false)}>
                            <span>{i === 0 ? '今天' : String(w.date ?? '').slice(5)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                <SliderRow label="背景模糊值" value={settings.wallpaperBlur} min={0} max={16} step={1} onChange={(v) => update({ wallpaperBlur: v })} />
                <SliderRow label="遮罩透明度" value={settings.overlay} min={0} max={1} step={0.01} unit="%" onChange={(v) => update({ overlay: v })} />
              </section>
            )}

            {tab === 'datetime' && (
              <section className="set-section">
                <div className="set-title">时间日期</div>
                <div className="clock-preview">
                  <NavClock showSeconds={!!settings.clockShowSeconds} offsetTop={0} size={44} use24h={!!settings.clockUse24h} showDate={!!settings.clockShowDate} showWeek={!!settings.clockShowWeek} showLunar={!!settings.clockShowLunar} bold={!!settings.clockBold} dateColor={settings.clockDateColor} />
                </div>
                <SwitchRow label="显示时间" on={!!settings.clockShow} onChange={(v) => update({ clockShow: v })} />
                <div className="set-row set-row--switch">
                  <span className="switch-label">日期字体颜色</span>
                  <ColorDots colors={DATE_COLORS} value={settings.clockDateColor} fallback="#ffffff" onChange={(c) => update({ clockDateColor: c })} />
                </div>
                <SwitchRow label="加粗" on={!!settings.clockBold} onChange={(v) => update({ clockBold: v })} />
                <div className="set-label set-label--group">内容展示</div>
                <SwitchRow label="年月" on={!!settings.clockShowDate} onChange={(v) => update({ clockShowDate: v })} />
                <SwitchRow label="秒" on={!!settings.clockShowSeconds} onChange={(v) => update({ clockShowSeconds: v })} />
                <SwitchRow label="24小时制" on={!!settings.clockUse24h} onChange={(v) => update({ clockUse24h: v })} />
                <SwitchRow label="周" on={!!settings.clockShowWeek} onChange={(v) => update({ clockShowWeek: v })} />
                <SwitchRow label="农历" on={!!settings.clockShowLunar} onChange={(v) => update({ clockShowLunar: v })} />
                <SwitchRow label="干支" on={!!settings.clockShowGanzhi} onChange={(v) => update({ clockShowGanzhi: v })} />
              </section>
            )}

            {tab === 'about' && (
              <section className="set-section">
                <div className="set-title">关于我们</div>
                <div className="about-card">
                  <div className="about-logo">Y</div>
                  <div className="about-name">alsoapp 导航</div>
                  <div className="about-desc">自定义起始页：多画布标签、小组件、在线标签仓库。</div>
                  <div className="about-meta">
                    <span>前端版本 v0.1.0</span>
                    <span>粤ICP备2026175415号-1</span>
                    <span>联系邮箱：support@alsoapp.com</span>
                    <a href="/widget-studio/" target="_blank" rel="noopener noreferrer">开发小组件</a>
                  </div>
                </div>
              </section>
            )}

            {!!feedback && <div className="feedback">{feedback}</div>}
          </div>
        </div>
      </div>
    </div>
  )
}

export default NavSettings
