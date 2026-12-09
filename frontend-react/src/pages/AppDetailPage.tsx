import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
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
import { AppShell } from '@/components/AppShell'
import { useLaunchApp } from '@/components/useLaunchApp'
import { EmptyState } from '@/components/EmptyState'
import { getApp, type PortalApp } from '@/core/services/portal/api'
import { usePortalStore } from '@/core/services/portal/store'

/** 应用详情：试点迁移保留原有「无直达地址时进详情」路径。 */
export function AppDetailPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const launch = useLaunchApp()
  const { categories } = usePortalStore()
  const [app, setApp] = useState<PortalApp | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setFailed(false)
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
                <Typography variant="h2" sx={{ fontSize: { xs: '1.5rem', sm: '1.85rem' } }}>
                  {app.name}
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mt: 0.75 }}>
                  {app.subtitle || app.description}
                </Typography>
              </Box>
              <Button
                variant="contained"
                size="large"
                endIcon={<OpenInNewRoundedIcon />}
                onClick={() => (app.launch_url ? launch(app) : navigate('/'))}
              >
                打开应用
              </Button>
            </Stack>

            <Divider sx={{ my: 3 }} />

            <Typography variant="h6" sx={{ mb: 1 }}>
              关于应用
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
              {app.detail || app.description || '暂无详细介绍'}
            </Typography>

            {app.categories.length > 0 && (
              <Stack direction="row" spacing={1} sx={{ mt: 3, flexWrap: 'wrap', gap: 1 }}>
                {app.categories.map((codeValue) => (
                  <Chip
                    key={codeValue}
                    label={categories.find((c) => c.code === codeValue)?.name ?? codeValue}
                    size="small"
                    variant="outlined"
                  />
                ))}
              </Stack>
            )}
          </Box>
        )}
      </Container>
    </AppShell>
  )
}
