import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  Container,
  Grid,
  InputBase,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import { AppShell } from '@/components/AppShell'
import { AppCard } from '@/components/AppCard'
import { AppGridSkeleton } from '@/components/AppGridSkeleton'
import { EmptyState } from '@/components/EmptyState'
import { useLaunchApp } from '@/components/useLaunchApp'
import type { PortalApp } from '@/core/services/portal/api'
import { displayUser, isAuthenticated, signIn, signOut } from '@/core/services/auth/logto'
import {
  loadCatalog,
  loadUserData,
  toggleFavorite,
  usePortalStore,
} from '@/core/services/portal/store'

/** 门户欢迎页：常用、最近与分类推荐，搜索直达应用中心。 */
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

  useEffect(() => {
    void loadCatalog()
    void bootstrap()
  }, [bootstrap])

  function openApp(app: PortalApp) {
    if (app.launch_url) void launch(app)
    else navigate(`/apps/${encodeURIComponent(app.code)}/`)
  }

  function search() {
    const q = keyword.trim()
    navigate(`/apps/${q ? `?q=${encodeURIComponent(q)}` : ''}`)
  }

  const recommendations = useMemo(() => state.apps.filter((a) => a.is_new || a.is_featured).slice(0, 8), [state.apps])
  const fallback = useMemo(() => state.apps.slice(0, 8), [state.apps])

  const toggle = (app: PortalApp) => {
    if (!authenticated) {
      void signIn()
      return
    }
    void toggleFavorite(app)
  }

  return (
    <AppShell
      userLabel={userLabel}
      title="首页"
      authenticated={authenticated}
      onLogin={() => void signIn()}
      onLogout={() => void signOut()}
    >
      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pb: 10 }}>
        <Box component="main">
          <Box
            sx={{
              mt: { xs: 4, md: 7 },
              mb: { xs: 4, md: 6 },
              px: { xs: 3, md: 6 },
              py: { xs: 4, md: 6 },
              borderRadius: 6,
              color: '#fff',
              background:
                'linear-gradient(135deg, rgba(0,82,217,.94), rgba(0,97,164,.82) 55%, rgba(0,168,112,.78))',
              boxShadow: '0 24px 70px rgba(0,82,217,.22)',
            }}
          >
            <Typography variant="overline" sx={{ letterSpacing: 2, opacity: 0.82 }}>
              ALSO APPS
            </Typography>
            <Typography variant="h3" sx={{ mt: 0.5, fontWeight: 750, fontSize: { xs: '1.7rem', sm: '2.3rem' } }}>
              今天想打开哪个应用？
            </Typography>
            <Typography sx={{ mt: 1.25, maxWidth: 560, opacity: 0.82, fontSize: { xs: 14, sm: 15 } }}>
              一个入口，连接常用工具、远程协作与生活服务。收藏你常用的应用，下次直接从这里开始。
            </Typography>

            <Paper
              component="form"
              elevation={0}
              onSubmit={(e) => {
                e.preventDefault()
                search()
              }}
              sx={{
                mt: 3,
                display: 'flex',
                alignItems: 'center',
                maxWidth: 560,
                px: 2,
                height: 52,
                borderRadius: 999,
                bgcolor: 'rgba(255,255,255,.94)',
              }}
            >
              <SearchRoundedIcon sx={{ color: 'rgba(15,23,42,.55)', mr: 1 }} />
              <InputBase
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索应用、工具或关键词"
                inputProps={{ 'aria-label': '搜索应用' }}
                sx={{ flex: 1, fontSize: 15 }}
              />
              <Button type="submit" variant="contained" sx={{ borderRadius: 999, px: 2.5 }}>
                搜索
              </Button>
            </Paper>
          </Box>

          {state.loading && !state.loaded ? (
            <AppGridSkeleton count={4} />
          ) : (
            <Stack spacing={5}>
              {authenticated && state.favorites.length > 0 && (
                <Section title="常用应用" icon={<StarRoundedIcon fontSize="small" />} action="管理收藏" onAction={() => navigate('/apps/?view=favorites')}>
                  <Grid container spacing={2}>
                    {state.favorites.slice(0, 4).map((app) => (
                      <Grid key={app.id} size={{ xs: 12, sm: 6, md: 3 }}>
                        <AppCard app={app} onOpen={openApp} favorited onToggleFavorite={toggle} />
                      </Grid>
                    ))}
                  </Grid>
                </Section>
              )}

              {authenticated && state.recent.length > 0 && (
                <Section title="最近使用" icon={<HistoryRoundedIcon fontSize="small" />} action="查看全部" onAction={() => navigate('/apps/?view=recent')}>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                    {state.recent.slice(0, 8).map((app) => (
                      <Chip
                        key={app.id}
                        clickable
                        onClick={() => openApp(app)}
                        label={app.name}
                        avatar={
                          app.icon_url ? <Box component="img" src={app.icon_url} alt="" sx={{ width: 24, height: 24 }} /> : undefined
                        }
                        sx={{ height: 36, borderRadius: 999 }}
                      />
                    ))}
                  </Stack>
                </Section>
              )}

              <Section
                title="为你推荐"
                subtitle="新上线与近期值得一试的应用"
                action="全部应用"
                onAction={() => navigate('/apps/')}
              >
                {(recommendations.length ? recommendations : fallback).length === 0 ? (
                  <EmptyState title="应用正在赶来的路上" description="目录还没有内容，稍后再来看看。" />
                ) : (
                  <Grid container spacing={2}>
                    {(recommendations.length ? recommendations : fallback).map((app) => (
                      <Grid key={app.id} size={{ xs: 12, sm: 6, md: 3 }}>
                        <AppCard
                          app={app}
                          onOpen={openApp}
                          favorited={state.favorites.some((f) => f.id === app.id)}
                          onToggleFavorite={toggle}
                        />
                      </Grid>
                    ))}
                  </Grid>
                )}
              </Section>

              {state.categories
                .filter((c) => c.code !== 'all')
                .map((cat) => {
                  const rows = state.apps.filter((a) => a.categories.includes(cat.code)).slice(0, 4)
                  if (!rows.length) return null
                  return (
                    <Section key={cat.code} title={cat.name} action="查看分类" onAction={() => navigate(`/apps/?category=${encodeURIComponent(cat.code)}`)}>
                      <Grid container spacing={2}>
                        {rows.map((app) => (
                          <Grid key={app.id} size={{ xs: 12, sm: 6, md: 3 }}>
                            <AppCard app={app} onOpen={openApp} />
                          </Grid>
                        ))}
                      </Grid>
                    </Section>
                  )
                })}
            </Stack>
          )}
        </Box>
      </Container>
    </AppShell>
  )
}

function Section({
  title,
  subtitle,
  icon,
  action,
  onAction,
  children,
}: {
  title: string
  subtitle?: string
  icon?: React.ReactNode
  action?: string
  onAction?: () => void
  children: React.ReactNode
}) {
  return (
    <Box component="section">
      <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center' }}>
        {icon}
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 650 }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="caption" color="text.secondary">
              {subtitle}
            </Typography>
          )}
        </Box>
        {action && (
          <Button size="small" onClick={onAction} endIcon={<ArrowForwardRoundedIcon />} sx={{ ml: 'auto !important' }}>
            {action}
          </Button>
        )}
      </Stack>
      {children}
    </Box>
  )
}
