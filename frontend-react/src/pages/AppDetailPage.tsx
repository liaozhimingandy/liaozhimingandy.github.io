import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import StarBorderRoundedIcon from '@mui/icons-material/StarBorderRounded'
import LockRoundedIcon from '@mui/icons-material/LockRounded'
import { AppShell } from '@/components/AppShell'
import { useLaunchApp } from '@/components/useLaunchApp'
import { EmptyState } from '@/components/EmptyState'
import { getApp, type PortalApp } from '@/core/services/portal/api'
import { favoriteIds, loadCatalog, loadUserData, toggleFavorite, usePortalStore } from '@/core/services/portal/store'
import { isAuthenticated } from '@/core/services/auth/logto'

/** 应用详情：试点迁移保留原有「无直达地址时进详情」路径。 */
export function AppDetailPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const launch = useLaunchApp()
  const { categories, favorites } = usePortalStore()
  const [app, setApp] = useState<PortalApp | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const [favoriting, setFavoriting] = useState(false)
  const favorited = !!app && (favorites.some((item) => item.id === app.id) || app.favorited || favoriteIds().has(app.id))

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setFailed(false)
    void loadCatalog()
    void isAuthenticated()
      .then((authed) => authed ? loadUserData(true) : undefined)
      .catch(() => undefined)
    getApp(code)
      .then((value) => {
        if (!cancelled) setApp(value)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [code])

  const onFavorite = async () => {
    if (!app) return
    if (!(await isAuthenticated().catch(() => false))) {
      setNotice('登录后即可收藏应用')
      return
    }
    setFavoriting(true)
    try {
      const next = await toggleFavorite(app)
      setApp({ ...app, favorited: next })
      setNotice(next ? '已收藏' : '已取消收藏')
    } catch {
      setNotice('收藏操作失败，请重试')
    } finally {
      setFavoriting(false)
    }
  }

  return (
    <AppShell>
      <Container maxWidth="md" sx={{ pb: { xs: 12, md: 10 } }}>
        <Button
          startIcon={<ArrowBackRoundedIcon />}
          onClick={() => navigate('/')}
          sx={{ mt: { xs: 4, md: 6 }, mb: 3 }}
        >
          返回应用中心
        </Button>

        {loading ? (
          <Stack spacing={2}>
            <Skeleton width={72} height={72} variant="rounded" />
            <Skeleton width="40%" height={36} />
            <Skeleton width="80%" height={20} />
            <Skeleton width="100%" height={120} variant="rounded" />
          </Stack>
        ) : failed || !app ? (
          <EmptyState
            title="应用不存在或已下线"
            description="该应用可能已被移除，请返回应用中心浏览其他内容。"
            actionLabel="返回应用中心"
            onAction={() => navigate('/')}
          />
        ) : (
          <Box
            sx={{
              p: { xs: 2.5, md: 4 },
              borderRadius: 4,
              border: '1px solid var(--md-sys-color-outline-variant)',
              bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 82%, transparent)',
              backdropFilter: 'blur(18px)',
            }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2.5}
              sx={{ alignItems: { sm: 'center' } }}
            >
              <Box
                sx={{
                  width: 76,
                  height: 76,
                  borderRadius: 4,
                  overflow: 'hidden',
                  display: 'grid',
                  placeItems: 'center',
                  bgcolor: 'var(--md-sys-color-primary-container)',
                  color: 'var(--md-sys-color-on-primary-container)',
                  fontSize: 28,
                  fontWeight: 700,
                }}
              >
                {app.icon_url ? (
                  <Box component="img" src={app.icon_url} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  app.name.slice(0, 1).toUpperCase()
                )}
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="h2" sx={{ fontSize: { xs: '1.5rem', sm: '1.85rem' } }}>
                    {app.name}
                  </Typography>
                  {app.is_new && <Chip size="small" color="success" label="新" />}
                  {app.is_featured && <Chip size="small" color="primary" label="推荐" />}
                  {app.is_offline_soon && <Chip size="small" color="warning" label="即将下线" />}
                </Stack>
                <Typography variant="body1" color="text.secondary" sx={{ mt: 0.75 }}>
                  {app.subtitle || app.description}
                </Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', gap: 0.75 }}>
                  <Chip size="small" variant="outlined" label={{ application: '应用', tool: '工具', game: '游戏', service: '服务' }[app.app_type]} />
                  {app.categories.map((codeValue) => (
                    <Chip key={codeValue} size="small" variant="outlined" label={categories.find((c) => c.code === codeValue)?.name ?? codeValue} />
                  ))}
                  {app.auth_required && <Chip size="small" color="warning" icon={<LockRoundedIcon />} label="需要登录" />}
                </Stack>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 2.5 }}>
                  <Button
                    variant="contained"
                    size="large"
                    endIcon={<OpenInNewRoundedIcon />}
                    disabled={!app.launch_url}
                    onClick={() => (app.launch_url ? launch(app) : undefined)}
                  >
                    立即使用
                  </Button>
                  <Button
                    variant="outlined"
                    size="large"
                    disabled={favoriting}
                    startIcon={favorited ? <StarRoundedIcon /> : <StarBorderRoundedIcon />}
                    onClick={() => void onFavorite()}
                  >
                    {favorited ? '已收藏' : '收藏'}
                  </Button>
                </Stack>
                {!app.launch_url && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>该应用尚未开放访问地址</Typography>}
                {notice && <Alert severity={notice.includes('失败') ? 'error' : 'success'} sx={{ mt: 1.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
              </Box>
            </Stack>

            {app.cover_url && (
              <Box component="img" src={app.cover_url} alt={`${app.name} 封面`} sx={{ width: '100%', maxHeight: 320, objectFit: 'cover', borderRadius: 2, mt: 3 }} />
            )}

            <Divider sx={{ my: 3 }} />

            <Typography variant="h6" sx={{ mb: 1 }}>
              应用介绍
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
              {app.detail || app.description || '暂无详细介绍'}
            </Typography>

            <Typography variant="h6" sx={{ mt: 4, mb: 1 }}>
              访问信息
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, rowGap: 1, columnGap: 3, typography: 'body2' }}>
              <Typography variant="body2"><Box component="span" sx={{ color: 'text.secondary' }}>应用编码：</Box>{app.code}</Typography>
              <Typography variant="body2"><Box component="span" sx={{ color: 'text.secondary' }}>打开方式：</Box>{app.open_mode === 'new_tab' ? '新标签页' : '当前页面'}</Typography>
              <Typography variant="body2" sx={{ wordBreak: 'break-all' }}><Box component="span" sx={{ color: 'text.secondary' }}>访问地址：</Box>{app.launch_url || '未配置'}</Typography>
              <Typography variant="body2"><Box component="span" sx={{ color: 'text.secondary' }}>更新时间：</Box>{formatTime(app.updated_at)}</Typography>
            </Box>
          </Box>
        )}
      </Container>
    </AppShell>
  )
}

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString()
}
