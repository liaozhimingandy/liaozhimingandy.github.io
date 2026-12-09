import { useContext, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  ListItemIcon,  Menu,
  MenuItem,
  Paper,
  Slider,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import EditRoundedIcon from '@mui/icons-material/EditRounded'
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded'
import AppsRoundedIcon from '@mui/icons-material/AppsRounded'
import HomeRoundedIcon from '@mui/icons-material/HomeRounded'
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded'
import SportsEsportsRoundedIcon from '@mui/icons-material/SportsEsportsRounded'
import WorkRoundedIcon from '@mui/icons-material/WorkRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import CloudRoundedIcon from '@mui/icons-material/CloudRounded'
import WbSunnyRoundedIcon from '@mui/icons-material/WbSunnyRounded'
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded'
import NoteAltRoundedIcon from '@mui/icons-material/NoteAltRounded'
import ChecklistRoundedIcon from '@mui/icons-material/ChecklistRounded'
import FolderRoundedIcon from '@mui/icons-material/FolderRounded'
import FormatQuoteRoundedIcon from '@mui/icons-material/FormatQuoteRounded'
import TimerRoundedIcon from '@mui/icons-material/TimerRounded'
import SmartToyRoundedIcon from '@mui/icons-material/SmartToyRounded'
import KeyboardArrowRightRoundedIcon from '@mui/icons-material/KeyboardArrowRightRounded'
import KeyboardArrowLeftRoundedIcon from '@mui/icons-material/KeyboardArrowLeftRounded'
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded'
import { BrandMark } from '@/components/BrandMark'
import { ColorModeContext } from '@/theme/ThemeProvider'
import { useNavigation } from '@/navigation/useNavigation'
import type { NavCard, WidgetKind } from '@/navigation/types'
import { BUILTIN_WALLPAPERS, wallpaperCss } from '@/navigation/defaults'
import { WIDGET_LABEL, SEARCH_ENGINES } from '@/navigation/types'
import { currentSub } from '@/core/services/auth/logto'

const BOARD_ICONS: Record<string, React.ReactNode> = {
  home: <HomeRoundedIcon fontSize="small" />,
  auto_awesome: <AutoAwesomeRoundedIcon fontSize="small" />,
  sports_esports: <SportsEsportsRoundedIcon fontSize="small" />,
  work: <WorkRoundedIcon fontSize="small" />,
  star: <StarRoundedIcon fontSize="small" />,
  folder: <FolderRoundedIcon fontSize="small" />,
}

function hostOf(url: string): string {
  try { return new URL(url).hostname } catch { return '' }
}
function faviconOf(card: NavCard): string {
  const data = card.data ?? {}
  return typeof data.favicon === 'string' ? data.favicon : ''
}

/** 导航首页：照片/渐变壁纸 + 卡片画布 + 玻璃侧栏与 Dock。 */
export function NavHomePage() {
  const nav = useNavigation()
  const colorMode = useContext(ColorModeContext)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [now, setNow] = useState(new Date())
  const [cols, setCols] = useState(10)
  const [sidebarOpen, setSidebarOpen] = useState(nav.settings.sidebarExpanded)
  const [addOpen, setAddOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [marketOpen, setMarketOpen] = useState(false)
  const [folderCard, setFolderCard] = useState<NavCard | null>(null)
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [menuAnchor, setMenuAnchor] = useState<{ el: HTMLElement; card: NavCard } | null>(null)
  const [userSub, setUserSub] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  // 主题：跟随 navigation.mode，并同步 MUI 全局主题。
  useEffect(() => {
    if (!colorMode) return
    if (nav.settings.mode === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      const apply = () => colorMode.setMode(mq.matches ? 'dark' : 'light')
      apply()
      mq.addEventListener('change', apply)
      return () => mq.removeEventListener('change', apply)
    }
    colorMode.setMode(nav.settings.mode)
  }, [nav.settings.mode, colorMode])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    void currentSub().then((sub) => {
      setUserSub(sub)
      nav.setUserScope(sub)
    })
    // 仅在首次挂载时切换本地作用域
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const resize = () => {
      const fixed = nav.settings.deskColumns
      if (fixed > 0) { setCols(fixed); return }
      const width = window.innerWidth
      const unit = nav.settings.iconSize + nav.settings.deskGap + 14
      setCols(Math.max(4, Math.min(14, Math.floor((width - nav.settings.deskMargin * 2) / unit))))
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [nav.settings.deskColumns, nav.settings.iconSize, nav.settings.deskGap, nav.settings.deskMargin])

  useEffect(() => {
    if (nav.settings.autoFocusSearch) searchRef.current?.focus()
  }, [nav.settings.autoFocusSearch])

  const scheme = nav.settings.mode === 'system'
    ? (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : nav.settings.mode
  const isDark = scheme === 'dark'

  const wallpaper = nav.settings.wallpaperId === 'custom'
    ? wallpaperCss('custom', nav.settings.customWallpaper)
    : nav.settings.bingWallpaper
      ? nav.background
      : wallpaperCss(nav.settings.wallpaperId)

  function search() {
    const q = query.trim()
    if (!q) return
    if (/^(https?:\/\/|www\.)/i.test(q)) {
      window.open(q.startsWith('www.') ? `https://${q}` : q, '_blank', 'noopener,noreferrer')
      return
    }
    const engine = SEARCH_ENGINES.find((e) => e.id === nav.settings.searchEngine) ?? SEARCH_ENGINES[0]
    window.open(engine.url + encodeURIComponent(q), '_blank', 'noopener,noreferrer')
  }

  function openLink(url: string) {
    if (!url) return
    if (nav.settings.openLinkNewTab) window.open(url, '_blank', 'noopener,noreferrer')
    else window.location.href = url
  }

  const cardOpacity = Math.max(0.35, nav.settings.cardOpacity)
  const radius = nav.settings.cardRadius

  return (
    <Box
      sx={{
        minHeight: '100dvh',
        position: 'relative',
        overflow: 'hidden',
        color: isDark ? '#f1f5f9' : '#0f172a',
        bgcolor: isDark ? '#0b1015' : '#eef3f9',
      }}
    >
      <Box
        aria-hidden
        sx={{
          position: 'fixed',
          inset: -24,
          background: wallpaper,
          filter: `blur(${nav.settings.wallpaperBlur}px)`,
          transform: nav.settings.wallpaperBlur ? 'scale(1.05)' : 'none',
          zIndex: 0,
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          bgcolor: isDark ? `rgba(2,6,14,${0.45 + nav.settings.overlay})` : `rgba(255,255,255,${nav.settings.overlay * 0.35})`,
          backgroundImage: isDark
            ? 'linear-gradient(180deg,rgba(0,0,0,.38),rgba(0,0,0,.18))'
            : 'linear-gradient(180deg,rgba(255,255,255,.10),rgba(240,246,255,.28))',
        }}
      />

      <Box sx={{ position: 'relative', zIndex: 1, minHeight: '100dvh', display: 'flex' }}>
        {/* 左侧玻璃导航栏 */}
        <Box
          component="aside"
          sx={{
            position: 'sticky',
            top: 0,
            height: '100dvh',
            width: sidebarOpen ? 208 : 68,
            flexShrink: 0,
            m: { xs: 0, sm: 1.5 },
            ml: { xs: 0, sm: 1.5 },
            p: 1.25,
            display: { xs: 'none', md: 'flex' },
            flexDirection: 'column',
            borderRadius: { sm: 4 },
            bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 52%, transparent)',
            color: 'text.primary',
            border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent)',
            backdropFilter: 'blur(24px) saturate(180%)',
            WebkitBackdropFilter: 'blur(24px) saturate(180%)',
            boxShadow: '0 12px 40px rgba(15,23,42,.12)',
            transition: 'width .24s cubic-bezier(.2,0,0,1)',
            overflow: 'hidden',
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 0.5, py: 1 }}>
            <BrandMark size={34} />
            {sidebarOpen && (
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography sx={{ fontWeight: 700, lineHeight: 1.1 }} noWrap>Also Apps</Typography>
                <Typography variant="caption" color="text.secondary">你的导航首页</Typography>
              </Box>
            )}
            <IconButton size="small" aria-label={sidebarOpen ? '收起侧栏' : '展开侧栏'} onClick={() => {
              setSidebarOpen((v) => !v)
              nav.updateSettings({ sidebarExpanded: !sidebarOpen })
            }}>
              {sidebarOpen ? <KeyboardArrowLeftRoundedIcon fontSize="small" /> : <KeyboardArrowRightRoundedIcon fontSize="small" />}
            </IconButton>
          </Stack>

          <Divider sx={{ my: 1 }} />
          {sidebarOpen && <Typography variant="caption" color="text.secondary" sx={{ px: 1, py: 0.5, fontWeight: 700, letterSpacing: 1 }}>画布</Typography>}
          <Stack spacing={0.25} sx={{ overflowY: 'auto', flex: 1 }}>
            {nav.state.boards.map((board) => {
              const active = board.id === nav.state.activeBoardId
              return (
                <Box
                  component="button"
                  key={board.id}
                  onClick={() => nav.setActiveBoard(board.id)}
                  sx={{
                    border: 0,
                    cursor: 'pointer',
                    font: 'inherit',
                    textAlign: 'left',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    width: '100%',
                    justifyContent: sidebarOpen ? 'flex-start' : 'center',
                    px: sidebarOpen ? 1.25 : 0.5,
                    py: 1,
                    borderRadius: 2.5,
                    minHeight: 42,
                    color: active ? 'var(--md-sys-color-on-primary-container)' : 'text.primary',
                    bgcolor: active ? 'var(--md-sys-color-primary-container)' : 'transparent',
                    '&:hover': { bgcolor: active ? 'var(--md-sys-color-primary-container)' : 'action.hover' },
                  }}
                >
                  <Box sx={{ display: 'flex', width: 20, justifyContent: 'center' }}>
                    {BOARD_ICONS[board.icon ?? 'folder'] ?? <FolderRoundedIcon fontSize="small" />}
                  </Box>
                  {sidebarOpen && <Typography variant="body2" noWrap sx={{ fontWeight: active ? 650 : 500, flex: 1 }}>{board.name}</Typography>}
                  {sidebarOpen && nav.editing && (
                    <IconButton
                      size="small"
                      aria-label={`重命名 ${board.name}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        const name = window.prompt('重命名画布', board.name)
                        if (name) nav.renameBoard(board.id, name)
                      }}
                    >
                      <EditRoundedIcon sx={{ fontSize: 15 }} />
                    </IconButton>
                  )}
                </Box>
              )
            })}
          </Stack>

          {nav.editing && (
            <Button size="small" startIcon={<AddRoundedIcon />} onClick={() => {
              const name = window.prompt('新画布名称', `画布 ${nav.state.boards.length + 1}`)
              if (name) nav.addBoard(name, 'folder')
            }} sx={{ mt: 1, justifyContent: sidebarOpen ? 'flex-start' : 'center', borderRadius: 2 }}>
              {sidebarOpen ? '新建画布' : <AddRoundedIcon fontSize="small" />}
            </Button>
          )}

          <Divider sx={{ my: 1 }} />
          <Stack spacing={0.25}>
            <SideItem open={sidebarOpen} icon={<AppsRoundedIcon fontSize="small" />} label="应用中心" onClick={() => navigate('/apps-home/')} />
            <SideItem open={sidebarOpen} icon={<AutoAwesomeRoundedIcon fontSize="small" />} label="工具集" onClick={() => navigate('/tools-home/')} />
            <SideItem open={sidebarOpen} icon={<SettingsRoundedIcon fontSize="small" />} label="个性化" onClick={() => setSettingsOpen(true)} />
            <SideItem
              open={sidebarOpen}
              icon={userSub ? <Avatar sx={{ width: 22, height: 22, fontSize: 11 }}>{userSub.slice(0, 1).toUpperCase()}</Avatar> : <StarRoundedIcon fontSize="small" />}
              label={userSub ? '已登录' : '未登录'}
              onClick={() => navigate('/apps-home/')}
            />
          </Stack>
        </Box>

        {/* 主内容 */}
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {/* 顶部玻璃工具条 */}
          <Box
            sx={{
              position: 'sticky',
              top: 0,
              zIndex: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: { xs: 1.5, sm: 3 },
              py: 1.25,
              mx: { xs: 1, sm: 2 },
              mt: 1.5,
              borderRadius: 4,
              bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 48%, transparent)',
              color: 'text.primary',
              border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 44%, transparent)',
              backdropFilter: 'blur(22px) saturate(180%)',
              WebkitBackdropFilter: 'blur(22px) saturate(180%)',
              boxShadow: '0 8px 30px rgba(15,23,42,.10)',
            }}
          >
            <Typography variant="h6" sx={{ fontWeight: 700, display: { xs: 'none', md: 'block' }, mr: 1 }} noWrap>
              {nav.activeBoard?.name ?? '首页'}
            </Typography>
            <Paper
              component="form"
              elevation={0}
              onSubmit={(e) => { e.preventDefault(); search() }}
              sx={{
                display: 'flex',
                alignItems: 'center',
                flex: 1,
                maxWidth: 520,
                height: 42,
                px: 1.75,
                borderRadius: 999,
                bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-high) 72%, transparent)',
                border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent)',
                '&:focus-within': { borderColor: 'var(--md-sys-color-primary)', boxShadow: '0 0 0 3px var(--md-sys-color-primary-container)' },
              }}
            >
              <SearchRoundedIcon fontSize="small" sx={{ color: 'text.secondary', mr: 1 }} />
              <Box
                component="input"
                ref={searchRef}
                value={query}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
                placeholder={`在${SEARCH_ENGINES.find((e) => e.id === nav.settings.searchEngine)?.name ?? '百度'}搜索，或输入网址`}
                aria-label="搜索或输入网址"
                sx={{ border: 0, outline: 0, flex: 1, minWidth: 0, bgcolor: 'transparent', color: 'inherit', font: 'inherit', fontSize: 14 }}
              />
              <IconButton type="submit" size="small" aria-label="搜索">
               <SearchRoundedIcon fontSize="small" />
              </IconButton>
            </Paper>
            <Box sx={{ flex: 1 }} />
            {nav.editing && (
              <>
                <Tooltip title="添加链接">
                  <IconButton size="small" onClick={() => setAddOpen(true)} aria-label="添加链接"><AddRoundedIcon /></IconButton>
                </Tooltip>
                <Tooltip title="组件市场">
                  <IconButton size="small" onClick={() => setMarketOpen(true)} aria-label="组件市场"><AppsRoundedIcon /></IconButton>
                </Tooltip>
              </>
            )}
            <Button
              size="small"
              variant={nav.editing ? 'contained' : 'outlined'}
              onClick={() => nav.setEditing(!nav.editing)}
              sx={{ borderRadius: 999, display: { xs: 'none', md: 'inline-flex' } }}
            >
              {nav.editing ? '完成' : '整理'}
            </Button>
            <Tooltip title="个性化设置">
              <IconButton size="small" aria-label="个性化设置" onClick={() => setSettingsOpen(true)}><SettingsRoundedIcon /></IconButton>
            </Tooltip>
            <Tooltip title="应用中心">
              <IconButton size="small" aria-label="应用中心" onClick={() => navigate('/apps-home/')}><AppsRoundedIcon /></IconButton>
            </Tooltip>
          </Box>

          {/* 时钟 + 搜索 + 卡片 */}
          <Box sx={{ flex: 1, px: { xs: 1.5, sm: 3 }, pb: 14 }}>
            {nav.settings.clockShow && (
              <Box sx={{ textAlign: 'center', pt: `${nav.settings.clockOffset}px`, pb: { xs: 3, sm: 4 }, color: '#fff' }}>
                <Typography
                  sx={{
                    fontSize: { xs: '3rem', sm: '4.4rem' },
                    fontWeight: nav.settings.clockBold ? 800 : 300,
                    letterSpacing: '-0.04em',
                    lineHeight: 1,
                    textShadow: '0 6px 30px rgba(0,0,0,.28)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {now.toLocaleTimeString('zh-CN', {
                    hour: '2-digit', minute: '2-digit', second: nav.settings.clockShowSeconds ? '2-digit' : undefined,
                    hour12: false,
                  })}
                </Typography>
                {nav.settings.clockShowDate && (
                  <Typography sx={{ mt: 1, opacity: .9, textShadow: '0 2px 12px rgba(0,0,0,.35)', color: nav.settings.clockDateColor || '#fff' }}>
                    {now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}
                    {nav.settings.clockShowWeek && ` · ${now.toLocaleDateString('zh-CN', { weekday: 'long' })}`}
                  </Typography>
                )}
              </Box>
            )}

            {nav.error && <Alert severity="warning" sx={{ mb: 2 }}>{nav.error}</Alert>}

            {nav.activeBoard?.cards.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 10, color: '#fff' }}>
                <Typography variant="h5" sx={{ fontWeight: 650 }}>这块画布还是空的</Typography>
                <Typography sx={{ mt: 1, opacity: .82 }}>添加第一个常用网站，或从组件市场挑一个小组件。</Typography>
                <Stack direction="row" spacing={1.5} sx={{ mt: 3, justifyContent: 'center' }}>
                  <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setAddOpen(true)}>添加链接</Button>
                  <Button variant="outlined" onClick={() => setMarketOpen(true)} sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.55)' }}>组件市场</Button>
                </Stack>
              </Box>
            ) : (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  gap: `${nav.settings.deskGap}px`,
                  px: `${nav.settings.deskMargin / 2}px`,
                }}
              >
                {nav.activeBoard?.cards.map((card, index) => (
                  <Box
                    key={card.id}
                    draggable={nav.editing}
                    onDragStart={() => setDragFrom(index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => { if (dragFrom !== null) nav.reorderCards(dragFrom, index); setDragFrom(null) }}
                    sx={{ gridColumn: `span ${card.w}`, gridRow: `span ${card.h}`, minWidth: 0, position: 'relative' }}
                  >
                    <NavCardView
                      card={card}
                      now={now}
                      settings={nav.settings}
                      opacity={cardOpacity}
                      radius={radius}
                      editing={nav.editing}
                      onOpen={(c) => {
                        if (c.widget === 'folder') setFolderCard(c)
                        else if (c.kind === 'link') openLink(String(c.data?.url ?? ''))
                      }}
                      onMenu={(el) => setMenuAnchor({ el, card })}
                    />
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </Box>
      </Box>

      {/* 底部玻璃 Dock */}
      {nav.settings.bottomDockEnabled && nav.settings.dockMode !== 'off' && (
        <Paper
          elevation={0}
          sx={{
            position: 'fixed',
            left: '50%',
            bottom: { xs: 12, sm: 18 },
            transform: 'translateX(-50%)',
            zIndex: 30,
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            px: 1,
            py: 0.75,
            borderRadius: 999,
            bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 46%, transparent)',
            border: '1px solid rgba(255,255,255,.28)',
            backdropFilter: 'blur(24px) saturate(190%)',
            WebkitBackdropFilter: 'blur(24px) saturate(190%)',
            boxShadow: '0 10px 36px rgba(0,0,0,.22)',
          }}
        >
          <Tooltip title="添加 Dock 入口">
            <IconButton size="small" aria-label="添加 Dock 入口" onClick={() => setAddOpen(true)}>
              <AddRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {nav.settings.dockLinks.map((link) => (
            <Tooltip key={link.url} title={link.title} arrow>
              <Box
                component="button"
                onClick={() => openLink(link.url)}
                sx={{
                  width: 42, height: 42, border: 0, borderRadius: 3, cursor: 'pointer',
                  display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,255,255,.18)',
                  transition: 'transform .18s, background .18s',
                  '&:hover': { transform: 'translateY(-4px) scale(1.04)', bgcolor: 'rgba(255,255,255,.30)' },
                }}
              >
                {link.favicon ? (
                  <Box component="img" src={link.favicon} alt="" sx={{ width: 24, height: 24, borderRadius: 1 }} />
                ) : (
                  <Typography sx={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{link.title.slice(0, 1)}</Typography>
                )}
              </Box>
            </Tooltip>
          ))}
        </Paper>
      )}

      {/* 编辑菜单 */}
      <Menu anchorEl={menuAnchor?.el} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
        <MenuItem onClick={() => {
          if (!menuAnchor) return
          const title = window.prompt('卡片标题', menuAnchor.card.title)
          if (title) nav.updateCard(menuAnchor.card.id, { title })
          setMenuAnchor(null)
        }}>
          <ListItemIcon><EditRoundedIcon fontSize="small" /></ListItemIcon>重命名
        </MenuItem>
        <MenuItem onClick={() => { if (menuAnchor) nav.duplicateCard(menuAnchor.card.id); setMenuAnchor(null) }}>
          <ListItemIcon><ContentCopyRoundedIcon fontSize="small" /></ListItemIcon>复制卡片
        </MenuItem>
        <MenuItem onClick={() => { if (menuAnchor) nav.removeCard(menuAnchor.card.id); setMenuAnchor(null) }} sx={{ color: 'error.main' }}>
          <ListItemIcon><DeleteRoundedIcon fontSize="small" color="error" /></ListItemIcon>删除
        </MenuItem>
      </Menu>

      <AddDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAddLink={(url, title, dock) => {
          nav.addLink(url, title)
          if (dock) nav.addDock({ title: title || hostOf(url), url })
        }}
        onAddWidget={(kind) => nav.addWidget(kind)}
      />

      <MarketDialog
        open={marketOpen}
        onClose={() => setMarketOpen(false)}
        onAdd={(kind) => { nav.addWidget(kind); setMarketOpen(false) }}
      />

      <FolderDialog card={folderCard} onClose={() => setFolderCard(null)} onOpen={(url) => openLink(url)} />

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        nav={nav}
      />
    </Box>
  )
}

function SideItem({ open, icon, label, onClick }: { open: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <Box
      component="button"
      onClick={onClick}
      sx={{
        border: 0, cursor: 'pointer', font: 'inherit', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 1,
        width: '100%', justifyContent: open ? 'flex-start' : 'center', px: open ? 1.25 : 0.5, py: 0.75,
        borderRadius: 2.5, minHeight: 38, color: 'text.primary', bgcolor: 'transparent', '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      <Box sx={{ display: 'flex', width: 20, justifyContent: 'center' }}>{icon}</Box>
      {open && <Typography variant="body2" noWrap>{label}</Typography>}
    </Box>
  )
}

function NavCardView({
  card, now, settings, opacity, radius, editing, onOpen, onMenu,
}: {
  card: NavCard
  now: Date
  settings: ReturnType<typeof useNavigation>['settings']
  opacity: number
  radius: number
  editing: boolean
  onOpen: (card: NavCard) => void
  onMenu: (el: HTMLElement) => void
}) {
  const isLink = card.kind === 'link'
  const glass = {
    bgcolor: `color-mix(in srgb, var(--md-sys-color-surface-container-lowest) ${Math.round(opacity * 100)}%, transparent)`,
    border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent)',
    backdropFilter: 'blur(14px) saturate(160%)',
    WebkitBackdropFilter: 'blur(14px) saturate(160%)',
    borderRadius: `${radius}px`,
    boxShadow: '0 6px 22px rgba(15,23,42,.10)',
  } as const

  if (isLink) {
    return (
      <Box
        sx={{
          ...glass,
          height: '100%',
          minHeight: settings.iconSize + 20,
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 0.75,
          p: 1,
          cursor: 'pointer',
          color: 'text.primary',
          transition: 'transform .18s, box-shadow .18s',
          '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 12px 30px rgba(15,23,42,.18)', borderColor: 'var(--md-sys-color-primary)' },
        }}
        onClick={() => !editing && onOpen(card)}
      >
        {editing && (
          <IconButton size="small" sx={{ position: 'absolute', top: 2, right: 2 }} onClick={(e) => { e.stopPropagation(); onMenu(e.currentTarget) }}>
            <MoreHorizRoundedIcon fontSize="small" />
          </IconButton>
        )}
        <Box sx={{ width: Math.min(settings.iconSize, 64), height: Math.min(settings.iconSize, 64), borderRadius: 3, overflow: 'hidden', display: 'grid', placeItems: 'center', bgcolor: 'var(--md-sys-color-primary-container)' }}>
          {faviconOf(card) ? (
            <Box component="img" src={faviconOf(card)} alt="" sx={{ width: '72%', height: '72%', objectFit: 'contain' }} />
          ) : (
            <Typography sx={{ fontWeight: 700, color: 'var(--md-sys-color-on-primary-container)' }}>{card.title.slice(0, 1)}</Typography>
          )}
        </Box>
        <Typography variant="caption" noWrap sx={{ maxWidth: '100%', fontWeight: 550 }}>{card.title}</Typography>
      </Box>
    )
  }

  return (
    <Box
      sx={{
        ...glass,
        height: '100%',
        minHeight: 120,
        position: 'relative',
        p: card.w >= 2 && card.h >= 2 ? 1.75 : 1.25,
        overflow: 'hidden',
        cursor: card.widget === 'folder' ? 'pointer' : 'default',
      }}
      onClick={() => !editing && card.widget === 'folder' && onOpen(card)}
    >
      {editing && (
        <IconButton size="small" sx={{ position: 'absolute', top: 4, right: 4, zIndex: 2 }} onClick={(e) => { e.stopPropagation(); onMenu(e.currentTarget) }}>
          <MoreHorizRoundedIcon fontSize="small" />
        </IconButton>
      )}
      <WidgetBody card={card} now={now} />
    </Box>
  )
}

function WidgetBody({ card, now }: { card: NavCard; now: Date }) {
  const kind = card.widget
  const data = card.data ?? {}
  if (kind === 'clock') {
    return (
      <Box sx={{ textAlign: 'center', display: 'grid', placeItems: 'center', height: '100%' }}>
        <Typography sx={{ fontSize: 30, fontWeight: 650, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
          {now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}
        </Typography>
        <Typography variant="caption" color="text.secondary">{now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}</Typography>
      </Box>
    )
  }
  if (kind === 'weather') {
    return (
      <Stack spacing={1.25} sx={{ height: '100%', justifyContent: 'space-between' }}>
        <Stack direction="row" spacing={1}>
          <WbSunnyRoundedIcon sx={{ color: '#f59e0b', fontSize: 30 }} />
          <Box>
            <Typography variant="body2" color="text.secondary">{typeof data.city === 'string' ? data.city : '深圳'}</Typography>
            <Typography sx={{ fontSize: 32, fontWeight: 700, lineHeight: 1 }}>24°</Typography>
          </Box>
        </Stack>
        <Typography variant="body2" color="text.secondary">多云 · 东南风 2 级</Typography>
        <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
          {['今天 24°', '明天 26°', '周五 23°'].map((t) => <Chip key={t} size="small" label={t} sx={{ bgcolor: 'rgba(255,255,255,.28)' }} />)}
        </Stack>
      </Stack>
    )
  }
  if (kind === 'offwork') {
    const off = typeof data.offworkTime === 'string' ? data.offworkTime : '18:00'
    const [h, m] = off.split(':').map(Number)
    const target = new Date(now)
    target.setHours(h || 18, m || 0, 0, 0)
    let diff = target.getTime() - now.getTime()
    if (diff < 0) diff += 24 * 3600 * 1000
    const hours = Math.floor(diff / 3600000)
    const minutes = Math.floor((diff % 3600000) / 60000)
    const seconds = Math.floor((diff % 60000) / 1000)
    return (
      <Stack spacing={1} sx={{ height: '100%', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
        <ScheduleRoundedIcon sx={{ color: 'var(--md-sys-color-primary)' }} />
        <Typography variant="caption" color="text.secondary">距离下班</Typography>
        <Typography sx={{ fontSize: 28, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
        </Typography>
        <Typography variant="caption" color="text.secondary">下班 {off}</Typography>
      </Stack>
    )
  }
  if (kind === 'note') {
    return (
      <Stack spacing={0.5}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}><NoteAltRoundedIcon fontSize="small" /><Typography variant="caption" sx={{ fontWeight: 650 }}>备忘录</Typography></Stack>
        <Typography variant="body2" color="text.secondary" noWrap>{typeof data.text === 'string' ? data.text : '点击编辑，写下一句话…'}</Typography>
      </Stack>
    )
  }
  if (kind === 'todo') {
    return (
      <Stack spacing={0.5}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}><ChecklistRoundedIcon fontSize="small" /><Typography variant="caption" sx={{ fontWeight: 650 }}>待办</Typography></Stack>
        {['整理本周资料', '回复未读邮件', '预约体检'].map((t, i) => (
          <Stack key={t} direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Box sx={{ width: 6, height: 6, borderRadius: 99, bgcolor: i === 0 ? 'success.main' : 'outline' }} />
            <Typography variant="caption" color="text.secondary" noWrap>{t}</Typography>
          </Stack>
        ))}
      </Stack>
    )
  }
  if (kind === 'folder') {
    const links = Array.isArray(data.links) ? data.links as Array<{ title: string; url: string; favicon?: string }> : []
    return (
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', height: '100%', flexWrap: 'wrap', overflow: 'hidden' }}>
        {links.slice(0, 4).map((l) => (
          <Box key={l.url} sx={{ width: 24, height: 24, borderRadius: 1.5, display: 'grid', placeItems: 'center', bgcolor: 'var(--md-sys-color-primary-container)', color: 'var(--md-sys-color-on-primary-container)', fontSize: 11, fontWeight: 700 }}>{l.title.slice(0, 1)}</Box>
        ))}
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 650, display: 'block' }}>{card.title}</Typography>
          <Typography variant="caption" color="text.secondary">{links.length} 个链接</Typography>
        </Box>
      </Stack>
    )
  }
  if (kind === 'quote') {
    return <Box sx={{ height: '100%', display: 'grid', placeItems: 'center' }}><FormatQuoteRoundedIcon color="primary" /><Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>把日子过成自己喜欢的样子。</Typography></Box>
  }
  if (kind === 'ai') {
    return (
      <Stack spacing={0.5}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}><SmartToyRoundedIcon fontSize="small" /><Typography variant="caption" sx={{ fontWeight: 650 }}>AI 工具箱</Typography></Stack>
        {['写作', 'PPT', '思维导图'].map((t) => <Typography key={t} variant="caption" color="text.secondary">{t} · 快捷入口</Typography>)}
      </Stack>
    )
  }
  if (kind === 'hotsearch') {
    return (
      <Stack spacing={0.5}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}><CloudRoundedIcon fontSize="small" /><Typography variant="caption" sx={{ fontWeight: 650 }}>热搜</Typography></Stack>
        {['今日热点', '行业动态', '科技新品'].map((t, i) => <Typography key={t} variant="caption" color="text.secondary" noWrap>{i + 1}. {t}</Typography>)}
      </Stack>
    )
  }
  if (kind === 'bigclock') {
    return <Box sx={{ display: 'grid', placeItems: 'center', height: '100%' }}><TimerRoundedIcon color="primary" /><Typography sx={{ fontSize: 22, fontWeight: 700 }}>{now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}</Typography></Box>
  }
  return (
    <Stack spacing={0.5} sx={{ height: '100%', justifyContent: 'center' }}>
      <Typography variant="caption" sx={{ fontWeight: 650 }}>{kind ? WIDGET_LABEL[kind] : card.title}</Typography>
      <Typography variant="caption" color="text.secondary">组件已就绪</Typography>
    </Stack>
  )
}

function AddDialog({ open, onClose, onAddLink, onAddWidget }: {
  open: boolean
  onClose: () => void
  onAddLink: (url: string, title: string, dock: boolean) => void
  onAddWidget: (kind: WidgetKind) => void
}) {
  const [tab, setTab] = useState<'link' | 'widget'>('link')
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [dock, setDock] = useState(false)

  function submit() {
    if (!url.trim()) return
    onAddLink(url.trim(), title.trim(), dock)
    setUrl('')
    setTitle('')
    setDock(false)
    onClose()
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>添加内容</DialogTitle>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 3 }}>
        <Tab value="link" label="网址链接" />
        <Tab value="widget" label="小组件" />
      </Tabs>
      <DialogContent dividers>
        {tab === 'link' ? (
          <Stack spacing={2} component="form" onSubmit={(e) => { e.preventDefault(); submit() }}>
            <TextField autoFocus label="网址" placeholder="https://example.com" value={url} onChange={(e) => setUrl(e.target.value)} fullWidth />
            <TextField label="标题（可选）" placeholder="留空自动使用网址" value={title} onChange={(e) => setTitle(e.target.value)} fullWidth />
            <FormControlLabel control={<Switch checked={dock} onChange={(e) => setDock(e.target.checked)} />} label="同时固定到底部 Dock" />
            <Typography variant="caption" color="text.secondary">图标会自动从站点抓取；抓不到时显示标题首字母。</Typography>
          </Stack>
        ) : (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3,1fr)' }, gap: 1.25 }}>
            {(Object.keys(WIDGET_LABEL) as WidgetKind[]).map((kind) => (
              <Button key={kind} variant="outlined" onClick={() => { onAddWidget(kind); onClose() }} sx={{ py: 1.75, borderRadius: 3 }}>
                {WIDGET_LABEL[kind]}
              </Button>
            ))}
          </Box>
        )}
      </DialogContent>
      {tab === 'link' && (
        <DialogActions>
          <Button onClick={onClose}>取消</Button>
          <Button variant="contained" onClick={submit} disabled={!url.trim()}>添加</Button>
        </DialogActions>
      )}
    </Dialog>
  )
}

function MarketDialog({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (kind: WidgetKind) => void }) {
  const kinds: WidgetKind[] = ['clock', 'weather', 'offwork', 'note', 'todo', 'folder', 'quote', 'hotsearch', 'ai', 'bigclock', 'anniversary', 'numcn']
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>组件市场</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3,1fr)' }, gap: 1.5 }}>
          {kinds.map((kind) => (
            <Paper key={kind} variant="outlined" sx={{ p: 2, borderRadius: 3 }}>
              <Typography sx={{ fontWeight: 650 }}>{WIDGET_LABEL[kind]}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, minHeight: 32 }}>
                {kind === 'weather' ? '城市天气、未来预报与空气质量。' : kind === 'offwork' ? '距下班倒计时，附周末与年进度。' : kind === 'folder' ? '把一组网址收进一个文件夹。' : '添加到当前画布，随时可调整大小。'}
              </Typography>
              <Button size="small" sx={{ mt: 1 }} onClick={() => onAdd(kind)} startIcon={<AddRoundedIcon />}>添加</Button>
            </Paper>
          ))}
        </Box>
      </DialogContent>
    </Dialog>
  )
}

function FolderDialog({ card, onClose, onOpen }: { card: NavCard | null; onClose: () => void; onOpen: (url: string) => void }) {
  const links = Array.isArray(card?.data?.links)
    ? card?.data?.links as Array<{ title: string; url: string; favicon?: string }>
    : []
  return (
    <Dialog open={!!card} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{card?.title ?? '文件夹'}</DialogTitle>
      <DialogContent dividers>
        {links.length === 0 ? <Typography color="text.secondary">文件夹还是空的。</Typography> : (
          <Stack spacing={1}>
            {links.map((l) => (
              <Button key={l.url} onClick={() => { onOpen(l.url); onClose() }} startIcon={<Box sx={{ width: 18, height: 18, borderRadius: 1, display: 'grid', placeItems: 'center', bgcolor: 'var(--md-sys-color-primary-container)', fontSize: 10, fontWeight: 700 }}>{l.title.slice(0, 1)}</Box>} sx={{ justifyContent: 'flex-start' }}>
                {l.title}
              </Button>
            ))}
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>关闭</Button></DialogActions>
    </Dialog>
  )
}

function SettingsDialog({ open, onClose, nav }: { open: boolean; onClose: () => void; nav: ReturnType<typeof useNavigation> }) {
  const [tab, setTab] = useState<'look' | 'layout' | 'general'>('look')
  const fileRef = useRef<HTMLInputElement>(null)
  const s = nav.settings
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>个性化设置</DialogTitle>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 3 }}>
        <Tab value="look" label="外观" />
        <Tab value="layout" label="布局" />
        <Tab value="general" label="常规" />
      </Tabs>
      <DialogContent dividers sx={{ minHeight: 360 }}>
        {tab === 'look' && (
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 650, mb: 1 }}>壁纸</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 1 }}>
                {BUILTIN_WALLPAPERS.map((w) => (
                  <Box key={w.id} onClick={() => nav.updateSettings({ wallpaperId: w.id })}
                    sx={{
                      height: 52, borderRadius: 2, cursor: 'pointer', background: w.css,
                      outline: s.wallpaperId === w.id ? '2px solid var(--md-sys-color-primary)' : '1px solid transparent',
                      outlineOffset: 2,
                    }}
                    title={w.name}
                  />
                ))}
              </Box>
              <Button component="label" size="small" sx={{ mt: 1 }}>
                上传自定义壁纸
                <Box component="input" type="file" accept="image/*" hidden onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  const reader = new FileReader()
                  reader.onload = () => nav.updateSettings({ wallpaperId: 'custom', customWallpaper: String(reader.result) })
                  reader.readAsDataURL(file)
                }} />
              </Button>
            </Box>
            <SliderRow label="蒙层" value={s.overlay} min={0} max={1} step={0.01} onChange={(v) => nav.updateSettings({ overlay: v })} />
            <SliderRow label="壁纸模糊" value={s.wallpaperBlur} min={0} max={16} step={1} onChange={(v) => nav.updateSettings({ wallpaperBlur: v })} />
            <SliderRow label="卡片透明度" value={s.cardOpacity} min={0.35} max={1} step={0.01} onChange={(v) => nav.updateSettings({ cardOpacity: v })} />
            <SliderRow label="卡片圆角" value={s.cardRadius} min={8} max={32} step={1} onChange={(v) => nav.updateSettings({ cardRadius: v })} />
            <TextField select size="small" label="明暗模式" value={s.mode} onChange={(e) => nav.updateSettings({ mode: e.target.value as typeof s.mode })} sx={{ maxWidth: 220 }}>
              <MenuItem value="system">跟随系统</MenuItem>
              <MenuItem value="light">浅色</MenuItem>
              <MenuItem value="dark">深色</MenuItem>
            </TextField>
          </Stack>
        )}

        {tab === 'layout' && (
          <Stack spacing={2.5}>
            <SliderRow label="列数（0 为自动）" value={s.deskColumns} min={0} max={14} step={1} onChange={(v) => nav.updateSettings({ deskColumns: v })} />
            <SliderRow label="格子间距" value={s.deskGap} min={6} max={24} step={1} onChange={(v) => nav.updateSettings({ deskGap: v })} />
            <SliderRow label="内容留白" value={s.deskMargin} min={0} max={160} step={2} onChange={(v) => nav.updateSettings({ deskMargin: v })} />
            <SliderRow label="图标大小" value={s.iconSize} min={32} max={80} step={2} onChange={(v) => nav.updateSettings({ iconSize: v })} />
            <SliderRow label="时钟下移" value={s.clockOffset} min={0} max={200} step={2} onChange={(v) => nav.updateSettings({ clockOffset: v })} />
            <FormControlLabel control={<Switch checked={s.bottomDockEnabled} onChange={(e) => nav.updateSettings({ bottomDockEnabled: e.target.checked })} />} label="显示底部 Dock" />
            <FormControlLabel control={<Switch checked={s.clockShow} onChange={(e) => nav.updateSettings({ clockShow: e.target.checked })} />} label="显示顶部时钟" />
          </Stack>
        )}

        {tab === 'general' && (
          <Stack spacing={1.5}>
            <TextField select size="small" label="默认搜索引擎" value={s.searchEngine} onChange={(e) => nav.updateSettings({ searchEngine: e.target.value as typeof s.searchEngine })} sx={{ maxWidth: 240 }}>
              {SEARCH_ENGINES.map((engine) => <MenuItem key={engine.id} value={engine.id}>{engine.name}</MenuItem>)}
            </TextField>
            <FormControlLabel control={<Switch checked={s.openLinkNewTab} onChange={(e) => nav.updateSettings({ openLinkNewTab: e.target.checked })} />} label="链接在新标签页打开" />
            <FormControlLabel control={<Switch checked={s.showTooltip} onChange={(e) => nav.updateSettings({ showTooltip: e.target.checked })} />} label="显示名称提示" />
            <FormControlLabel control={<Switch checked={s.autoFocusSearch} onChange={(e) => nav.updateSettings({ autoFocusSearch: e.target.checked })} />} label="进入时自动聚焦搜索框" />
            <Divider />
            <Typography variant="caption" color="text.secondary">本地存储作用域：{nav.state.activeBoardId ? '当前账号' : '匿名'}。清理浏览器数据会丢失布局，请定期备份。</Typography>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
              <Button size="small" variant="outlined" onClick={() => nav.backup()}>导出备份</Button>
              <Button size="small" variant="outlined" onClick={() => fileRef.current?.click()}>导入备份</Button>
              <Box
                component="input"
                type="file"
                accept="application/json"
                ref={fileRef}
                hidden
                onChange={async (e: React.ChangeEvent<HTMLInputElement>) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  const text = await file.text()
                  nav.restore(text)
                }}
              />
              <Button size="small" color="warning" variant="outlined" onClick={() => { if (window.confirm('恢复默认布局？当前数据会被覆盖。')) nav.resetAll() }}>恢复默认</Button>
              <Button size="small" color="error" variant="outlined" onClick={() => { if (window.confirm('清空全部卡片并重新开始？')) nav.clearAll() }}>清空画布</Button>
            </Stack>
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>完成</Button></DialogActions>
    </Dialog>
  )
}

function SliderRow({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant="body2">{label}</Typography>
        <Typography variant="caption" color="text.secondary">{value}</Typography>
      </Stack>
      <Slider size="small" value={value} min={min} max={max} step={step} onChange={(_, v) => onChange(Number(v))} />
    </Box>
  )
}
