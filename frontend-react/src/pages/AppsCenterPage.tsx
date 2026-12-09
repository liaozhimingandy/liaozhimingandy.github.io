import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Grid,
  IconButton,
  InputBase,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded'
import AppsRoundedIcon from '@mui/icons-material/AppsRounded'
import BottomNavigation from '@mui/material/BottomNavigation'
import BottomNavigationAction from '@mui/material/BottomNavigationAction'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { AppCard } from '@/components/AppCard'
import { AppGridSkeleton } from '@/components/AppGridSkeleton'
import { EmptyState } from '@/components/EmptyState'
import { useLaunchApp } from '@/components/useLaunchApp'
import {
  getMyCapabilities,
  type PortalApp,
} from '@/core/services/portal/api'
import { displayUser, isAuthenticated, signIn, signOut } from '@/core/services/auth/logto'
import {
  loadCatalog,
  loadUserData,
  searchRemote,
  toggleFavorite,
  usePortalStore,
} from '@/core/services/portal/store'

type ViewMode = 'all' | 'favorites' | 'recent'

const VIEW_TITLES: Record<ViewMode, string> = {
  all: '全部应用',
  favorites: '我的收藏',
  recent: '最近使用',
}

function normalizeView(value: string | null): ViewMode {
  return value === 'favorites' || value === 'recent' ? value : 'all'
}

export function AppsCenterPage() {
  const state = usePortalStore()
  const navigate = useNavigate()
  const launch = useLaunchApp()
  const [params, setParams] = useSearchParams()

  const [keyword, setKeyword] = useState(params.get('q') ?? '')
  const [category, setCategory] = useState(params.get('category') ?? 'all')
  const [view, setView] = useState<ViewMode>(normalizeView(params.get('view')))
  const [remoteResults, setRemoteResults] = useState<PortalApp[] | null>(null)
  const [canManage, setCanManage] = useState(false)
  const [authenticated, setAuthenticated] = useState(false)
  const [userLabel, setUserLabel] = useState('')

  const loadUserContext = useCallback(async () => {
    const authed = await isAuthenticated().catch(() => false)
    setAuthenticated(authed)
    if (authed) {
      const user = await displayUser().catch(() => null)
      setUserLabel(user?.name || user?.email || '')
    }
    await loadUserData(authed)
    const caps = await getMyCapabilities()
      .then((c) => c.can_manage_apps)
      .catch(() => false)
    setCanManage(caps)
  }, [])

  useEffect(() => {
    void loadCatalog()
    void loadUserContext()
  }, [loadUserContext])

  // 筛选状态 → URL，支持分享和刷新。
  useEffect(() => {
    const next = new URLSearchParams()
    if (keyword.trim()) next.set('q', keyword.trim())
    if (category !== 'all') next.set('category', category)
    if (view !== 'all') next.set('view', view)
    setParams(next, { replace: true })
  }, [keyword, category, view, setParams])

  // 关键词走后端搜索；失败静默退回本地过滤。
  useEffect(() => {
    const q = keyword.trim()
    if (!q) {
      setRemoteResults(null)
      return
    }
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const rows = await searchRemote(q, category === 'all' ? '' : category)
        if (!cancelled) setRemoteResults(rows)
      } catch {
        if (!cancelled) setRemoteResults(null)
      }
    }, 280)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [keyword, category])

  const filterCategories = useMemo(
    () => state.categories.filter((c) => c.code !== 'all'),
    [state.categories],
  )

  const source = useMemo(() => {
    if (remoteResults !== null) return remoteResults
    if (view === 'favorites') return state.favorites
    if (view === 'recent') return state.recent
    return state.apps
  }, [remoteResults, state.apps, state.favorites, state.recent, view])

  const filtered = useMemo(() => {
    let rows = source
    if (view === 'all' && category !== 'all') {
      rows = rows.filter((a) => a.categories.includes(category))
    }
    if (keyword.trim() && remoteResults === null) {
      const q = keyword.trim().toLowerCase()
      rows = rows.filter((a) =>
        `${a.name} ${a.code} ${a.subtitle} ${a.description}`.toLowerCase().includes(q),
      )
    }
    return rows
  }, [source, view, category, keyword, remoteResults])

  const grouped = view === 'all' && !keyword.trim() && category === 'all'

  const groups = useMemo(() => {
    if (!grouped) {
      const title =
        category !== 'all'
          ? (state.categories.find((c) => c.code === category)?.name ?? '筛选结果')
          : keyword.trim()
            ? '搜索结果'
            : VIEW_TITLES[view]
      return [{ title, badge: '', apps: filtered }]
    }
    const out: { title: string; badge: string; apps: PortalApp[] }[] = []
    const fresh = state.apps.filter((a) => a.is_new)
    if (fresh.length) out.push({ title: '新上线', badge: '最新', apps: fresh })
    for (const cat of filterCategories) {
      const rows = state.apps.filter((a) => a.categories.includes(cat.code))
      if (rows.length) out.push({ title: cat.name, badge: '', apps: rows })
    }
    const rest = state.apps.filter((a) => !a.categories.length)
    if (rest.length) out.push({ title: '其他', badge: '', apps: rest })
    return out
  }, [grouped, category, keyword, filtered, state.categories, state.apps, filterCategories, view])

  function clearFilters() {
    setKeyword('')
    setCategory('all')
    setView('all')
    setRemoteResults(null)
  }

  function openApp(app: PortalApp) {
    if (app.launch_url) {
      void launch(app)
    } else {
      navigate(`/apps/${encodeURIComponent(app.code)}`)
    }
  }

  return (
    <AppShell userLabel={userLabel} authenticated={authenticated} canManage={canManage} onLogin={() => void signIn()} onLogout={() => void signOut()}>
      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pb: { xs: 16, md: 10 } }}>
        <Box component="main">
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={{ xs: 2.5, md: 4 }}
            sx={{
              alignItems: { md: 'flex-end' },
              pt: { xs: 5, md: 8 },
              pb: { xs: 3, md: 4 },
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                variant="overline"
                sx={{ color: 'var(--md-sys-color-primary)', fontWeight: 700 }}
              >
                ALSO APPS · 应用与工具
              </Typography>
              <Typography
                variant="h1"
                sx={{ mt: 0.75, fontSize: { xs: '1.75rem', sm: '2.1rem' }, fontWeight: 700 }}
              >
                应用中心
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1, maxWidth: 560 }}>
                发现 Alsoapp 生态的全部应用与工具，收藏常用入口，随时继续上次的工作。
              </Typography>
            </Box>

            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.25}
              sx={{ flexShrink: 0, alignItems: { xs: 'stretch', sm: 'center' }, minWidth: 0 }}
            >
              {canManage && (
                <Button
                  variant="outlined"
                  startIcon={<SettingsRoundedIcon />}
                  onClick={() => navigate('/admin/apps')}
                  sx={{ flexShrink: 0, alignSelf: { xs: 'flex-start', sm: 'auto' } }}
                >
                  后台维护
                </Button>
              )}
              <Paper
                component="form"
                onSubmit={(e) => e.preventDefault()}
                elevation={0}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  width: { xs: '100%', sm: 'auto' },
                  flex: { sm: '1 1 auto', md: '0 0 340px' },
                  maxWidth: { sm: 340 },
                  px: 2,
                  height: 44,
                  borderRadius: 999,
                  border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 70%, transparent)',
                  bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 82%, transparent)',
                  backdropFilter: 'blur(14px)',
                  transition: 'border-color 220ms, box-shadow 220ms',
                  '&:focus-within': {
                    borderColor: 'var(--md-sys-color-primary)',
                    boxShadow: '0 0 0 3px var(--md-sys-color-primary-container)',
                  },
                }}
              >
                <SearchRoundedIcon sx={{ color: 'text.secondary', mr: 1, fontSize: 21 }} />
                <InputBase
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索名称、编码或功能"
                  inputProps={{ 'aria-label': '搜索应用' }}
                  sx={{ flex: 1, fontSize: 14 }}
                />
                {keyword && (
                  <IconButton size="small" aria-label="清除搜索" onClick={() => setKeyword('')}>
                    <CloseRoundedIcon fontSize="small" />
                  </IconButton>
                )}
              </Paper>
            </Stack>
          </Stack>

          {state.error && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {state.error}，当前展示本地已缓存内容。
            </Alert>
          )}

          <Paper
            elevation={0}
            sx={{
              display: 'inline-flex',
              p: 0.5,
              borderRadius: 999,
              bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-low) 82%, transparent)',
              border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent)',
            }}
          >
            <Tabs
              value={view}
              onChange={(_, value: ViewMode) => {
                setView(value)
                setRemoteResults(null)
              }}
              aria-label="应用视图"
              sx={{
                minHeight: 40,
                '& .MuiTabs-indicator': { display: 'none' },
                '& .MuiTab-root': { minHeight: 40, px: 2, py: 0.75 },
                '& .Mui-selected': {
                  bgcolor: 'var(--md-sys-color-primary-container)',
                  color: 'var(--md-sys-color-on-primary-container) !important',
                },
              }}
            >
              <Tab value="all" label="全部应用" icon={<AppsRoundedIcon fontSize="small" />} iconPosition="start" />
              <Tab value="favorites" label="我的收藏" icon={<StarRoundedIcon fontSize="small" />} iconPosition="start" />
              <Tab value="recent" label="最近使用" icon={<HistoryRoundedIcon fontSize="small" />} iconPosition="start" />
            </Tabs>
          </Paper>

          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1,
              py: 2,
              borderBottom: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent)',
            }}
          >
            {filterCategories.map((cat) => {
              const active = category === cat.code
              return (
                <Chip
                  key={cat.code}
                  clickable
                  label={cat.name}
                  aria-pressed={active}
                  onClick={() => setCategory(active ? 'all' : cat.code)}
                  variant={active ? 'filled' : 'outlined'}
                  sx={{
                    height: 32,
                    bgcolor: active ? 'var(--md-sys-color-primary-container)' : 'transparent',
                    color: active ? 'var(--md-sys-color-on-primary-container)' : 'text.secondary',
                    borderColor: active ? 'transparent' : 'var(--md-sys-color-outline-variant)',
                    '&:hover': { borderColor: 'var(--md-sys-color-primary)' },
                  }}
                />
              )
            })}
          </Box>

          {state.loading && !state.loaded ? (
            <Box sx={{ pt: 4 }}>
              <AppGridSkeleton count={8} />
            </Box>
          ) : filtered.length === 0 ? (
            <EmptyState
              title={
                view === 'favorites'
                  ? '还没有收藏应用'
                  : view === 'recent'
                    ? '还没有使用记录'
                    : '没有找到匹配的应用'
              }
              description={
                (view === 'favorites' || view === 'recent') && !authenticated
                  ? '登录后可在不同设备间同步你的收藏与最近访问。'
                  : view === 'favorites'
                    ? '在应用卡片上收藏常用入口，下次可从这里快速打开。'
                    : view === 'recent'
                      ? '打开任意应用后，最近访问会自动出现在这里。'
                      : '试试更短的关键词，或清除分类筛选。'
              }
              actionLabel={
                keyword.trim() || category !== 'all' || view !== 'all'
                  ? '清除筛选'
                  : undefined
              }
              onAction={clearFilters}
            />
          ) : (
            groups.map((group, index) => (
              <Box component="section" key={group.title} sx={{ pt: index === 0 ? 4 : 5 }}>
                <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center' }}>
                  <Typography variant="h5" sx={{ fontWeight: 650 }}>
                    {group.title}
                  </Typography>
                  {group.badge && (
                    <Chip
                      label={group.badge}
                      size="small"
                      sx={{
                        height: 22,
                        bgcolor: 'var(--md-sys-color-warning)',
                        color: '#fff',
                        fontSize: 11,
                        '& .MuiChip-label': { px: 1 },
                      }}
                    />
                  )}
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto !important' }}>
                    {group.apps.length} 个应用
                  </Typography>
                </Stack>
                <Grid container spacing={2}>
                  {group.apps.map((app) => (
                    <Grid key={app.id} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
                      <AppCard
                        app={app}
                        onOpen={openApp}
                        favorited={state.favorites.some((f) => f.id === app.id)}
                        onToggleFavorite={
                          authenticated
                            ? (target) => {
                                void toggleFavorite(target)
                              }
                            : undefined
                        }
                      />
                    </Grid>
                  ))}
                </Grid>
              </Box>
            ))
          )}
        </Box>
      </Container>

      <Paper
        elevation={0}
        sx={{
          display: { xs: 'block', md: 'none' },
          position: 'fixed',
          left: 16,
          right: 16,
          bottom: 14,
          zIndex: 20,
          borderRadius: 999,
          overflow: 'hidden',
          bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 66%, transparent)',
          backdropFilter: 'blur(22px) saturate(170%)',
          border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent)',
          boxShadow: '0 10px 34px rgba(15,23,42,.16)',
        }}
      >
        <BottomNavigation
          showLabels
          value={view}
          onChange={(_, value: ViewMode) => {
            setView(value)
            setRemoteResults(null)
          }}
          sx={{ bgcolor: 'transparent', height: 64 }}
        >
          <BottomNavigationAction value="all" label="应用" icon={<AppsRoundedIcon />} />
          <BottomNavigationAction value="favorites" label="收藏" icon={<StarRoundedIcon />} />
          <BottomNavigationAction value="recent" label="最近" icon={<HistoryRoundedIcon />} />
        </BottomNavigation>
      </Paper>
    </AppShell>
  )
}
