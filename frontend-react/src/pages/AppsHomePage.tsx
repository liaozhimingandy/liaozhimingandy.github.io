import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Box, Button, Grid, InputBase, Typography } from '@mui/material'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded'
import { AppShell } from '@/components/AppShell'
import { AppCard } from '@/components/AppCard'
import { AppGridSkeleton } from '@/components/AppGridSkeleton'
import { useLaunchApp } from '@/components/useLaunchApp'
import type { PortalApp } from '@/core/services/portal/api'
import { displayUser, isAuthenticated, signIn, signOut } from '@/core/services/auth/logto'
import { loadCatalog, loadUserData, toggleFavorite, usePortalStore } from '@/core/services/portal/store'

/** 对齐 Vue AppsHomeView：欢迎区 + 常用/最近 + 推荐 + 分类。 */
export function AppsHomePage() {
  const state = usePortalStore()
  const navigate = useNavigate()
  const launch = useLaunchApp()
  const [keyword, setKeyword] = useState('')
  const [authenticated, setAuthenticated] = useState(false)
  const [userLabel, setUserLabel] = useState('')

  const bootstrap = useCallback(async () => {
    const authed = await isAuthenticated().catch(() => false)
    setAuthenticated(authed)
    if (authed) {
      const user = await displayUser().catch(() => null)
      setUserLabel(user?.name || user?.email || '')
    }
    await loadUserData(authed)
  }, [])

  useEffect(() => { void loadCatalog(); void bootstrap() }, [bootstrap])

  const openApp = (app: PortalApp) => {
    if (app.launch_url) void launch(app)
    else navigate(`/apps/${encodeURIComponent(app.code)}/`)
  }

  const search = () => navigate(`/apps/${keyword.trim() ? `?q=${encodeURIComponent(keyword.trim())}` : ''}`)

  const toggle = (app: PortalApp) => {
    if (!authenticated) { void signIn(); return }
    void toggleFavorite(app)
  }

  const featured = useMemo(() => state.apps.filter((a) => a.is_featured), [state.apps])
  const categorized = useMemo(() => state.categories
    .filter((c) => c.code !== 'all')
    .map((c) => ({ category: c, apps: state.apps.filter((a) => a.categories.includes(c.code)) }))
    .filter((g) => g.apps.length > 0), [state.apps, state.categories])

  return (
    <AppShell userLabel={userLabel} authenticated={authenticated} onLogin={() => void signIn()} onLogout={() => void signOut()}>
      <Box component="main" sx={{ maxWidth: 1180, mx: 'auto', px: 2, pb: 10 }}>
        <Box component="section" sx={{
          mt: 3, px: { xs: 2.5, sm: 5 }, py: { xs: 3.5, sm: 5.5 }, borderRadius: '18px',
          background: 'linear-gradient(120deg, #f2f8ff, #d9e9ff)',
          border: '1px solid #e5e8ed',
        }}>
          <Typography component="h1" sx={{ fontSize: { xs: 28, sm: 34 }, fontWeight: 700, color: '#1f2329', letterSpacing: '-0.02em' }}>
            你好，欢迎来到 Also Apps
          </Typography>
          <Typography sx={{ mt: 1, fontSize: 14, color: '#5c6673', maxWidth: 560 }}>
            一个入口，找到 Also 生态的所有应用、工具与服务。收藏常用的，随时从这里出发。
          </Typography>
          <Box component="form" onSubmit={(e) => { e.preventDefault(); search() }}
            sx={{ mt: 2.5, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 1.5, maxWidth: 640 }}>
            <Box sx={{
              flex: 1, display: 'flex', alignItems: 'center', height: 48, px: 1.75,
              bgcolor: '#fff', border: '1px solid #e5e8ed', borderRadius: '10px',
              '&:focus-within': { borderColor: '#027aff', boxShadow: '0 0 0 3px rgba(2,122,255,.16)' },
            }}>
              <SearchRoundedIcon sx={{ fontSize: 19, color: '#5c6673', mr: 1 }} />
              <InputBase value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="搜索应用名称、编码或功能..."
                inputProps={{ 'aria-label': '搜索应用' }} sx={{ flex: 1, fontSize: 14 }} />
            </Box>
            <Button type="submit" disableElevation sx={{
              height: 48, minWidth: { xs: '100%', sm: 112 }, px: 3, borderRadius: '10px', bgcolor: '#027aff',
              color: '#fff', fontSize: 14, fontWeight: 600, textTransform: 'none',
              '&:hover': { bgcolor: '#0066d6' },
            }}>搜索应用</Button>
          </Box>
        </Box>

        {state.error && <Alert severity="warning" sx={{ mt: 2.5, borderRadius: '12px' }}>{state.error}。请确认后端服务可用后刷新页面。</Alert>}

        {state.loading && !state.loaded ? <Box sx={{ mt: 4 }}><AppGridSkeleton count={6} /></Box> : (
          <>
            {authenticated && state.favorites.length > 0 && (
              <Box component="section" sx={{ mt: 5 }}>
                <SectionHead title="常用应用" icon={<StarRoundedIcon sx={{ fontSize: 18, color: '#b26a00' }} />} action="管理收藏" onAction={() => navigate('/apps/?view=favorites')} />
                <Grid container spacing={2}>
                  {state.favorites.map((app) => (
                    <Grid key={app.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                      <AppCard app={app} onOpen={openApp} favorited onToggleFavorite={toggle} />
                    </Grid>
                  ))}
                </Grid>
              </Box>
            )}

            {authenticated && state.recent.length > 0 && (
              <Box component="section" sx={{ mt: 5 }}>
                <SectionHead title="最近使用" icon={<HistoryRoundedIcon sx={{ fontSize: 18, color: '#9099a8' }} />} />
                <Grid container spacing={1.5}>
                  {state.recent.map((app) => (
                    <Grid key={app.id} size={{ xs: 6, sm: 4, lg: 2.4 }}>
                      <AppCard app={app} onOpen={openApp} compact showFavorite={false} />
                    </Grid>
                  ))}
                </Grid>
              </Box>
            )}

            {featured.length > 0 && (
              <Box component="section" sx={{ mt: 5 }}>
                <SectionHead title="推荐应用" />
                <Grid container spacing={2}>
                  {featured.map((app) => (
                    <Grid key={app.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                      <AppCard app={app} onOpen={openApp} favorited={state.favorites.some((f) => f.id === app.id)} onToggleFavorite={toggle} />
                    </Grid>
                  ))}
                </Grid>
              </Box>
            )}

            {categorized.map(({ category, apps }) => (
              <Box component="section" key={category.code} sx={{ mt: 5 }}>
                <SectionHead title={category.name} action="查看全部" onAction={() => navigate(`/apps/?category=${encodeURIComponent(category.code)}`)} />
                <Grid container spacing={2}>
                  {apps.map((app) => (
                    <Grid key={app.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                      <AppCard app={app} onOpen={openApp} favorited={state.favorites.some((f) => f.id === app.id)} onToggleFavorite={toggle} />
                    </Grid>
                  ))}
                </Grid>
              </Box>
            ))}

            {!state.apps.length && <Box sx={{ py: 10, textAlign: 'center', color: '#9099a8' }}>暂无已发布的应用，请在后台发布后刷新。</Box>}
          </>
        )}
      </Box>
    </AppShell>
  )
}

function SectionHead({ title, icon, action, onAction }: { title: string; icon?: React.ReactNode; action?: string; onAction?: () => void }) {
  return (
    <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
      <Typography component="h2" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 17, fontWeight: 600, color: '#1f2329' }}>
        {icon}{title}
      </Typography>
      {action && (
        <Box component="button" type="button" onClick={onAction}
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, border: 0, bgcolor: 'transparent', color: '#027aff', fontSize: 12.5, fontWeight: 500, cursor: 'pointer', p: 0, font: 'inherit' }}>
          {action}<ArrowForwardRoundedIcon sx={{ fontSize: 14 }} />
        </Box>
      )}
    </Box>
  )
}
