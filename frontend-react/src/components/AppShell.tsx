import { useContext, useState, type ReactNode } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material'
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded'
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded'
import AppsRoundedIcon from '@mui/icons-material/AppsRounded'
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import { BrandLockup } from './BrandMark'
import { ColorModeContext } from '@/theme/ThemeProvider'

interface AppShellProps {
  children: ReactNode
  userLabel?: string
  title?: string
  authenticated?: boolean
  canManage?: boolean
  onLogin?: () => void
  onLogout?: () => void
}

/** 消费级悬浮玻璃顶栏 + 壁纸式氛围背景；内容区保持 M3 层级与留白。 */
export function AppShell({
  children,
  userLabel,
  title = '应用中心',
  authenticated = false,
  canManage = false,
  onLogin,
  onLogout,
}: AppShellProps) {
  const colorMode = useContext(ColorModeContext)
  const navigate = useNavigate()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  return (
    <Box
      sx={{
        minHeight: '100dvh',
        position: 'relative',
        overflowX: 'clip',
        background:
          'radial-gradient(1200px 600px at 8% -10%, rgba(0,97,164,.20), transparent 62%),' +
          'radial-gradient(900px 620px at 96% 0%, rgba(99,89,124,.16), transparent 58%),' +
          'radial-gradient(800px 600px at 50% 110%, rgba(0,168,112,.10), transparent 60%),' +
          'var(--md-sys-color-surface)',
      }}
    >
      <AppBar
        position="sticky"
        sx={{
          top: { xs: 8, md: 16 },
          mx: { xs: 1.25, md: 3 },
          width: 'auto',
          borderRadius: 4,
          color: 'text.primary',
          background: 'color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 62%, transparent)',
          backdropFilter: 'blur(22px) saturate(170%)',
          WebkitBackdropFilter: 'blur(22px) saturate(170%)',
          border: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent)',
          boxShadow: '0 10px 38px rgba(15,23,42,.12)',
        }}
      >
        <Toolbar sx={{ minHeight: { xs: 60, md: 68 }, px: { xs: 1.25, md: 2 }, gap: 1.5 }}>
          <Box
            component={RouterLink}
            to="/"
            aria-label="返回导航首页"
            sx={{ textDecoration: 'none', color: 'inherit', borderRadius: 3, p: 0.5 }}
          >
            <BrandLockup />
          </Box>

          <Divider orientation="vertical" flexItem sx={{ my: 1.5, display: { xs: 'none', sm: 'block' } }} />

          <Typography
            variant="subtitle2"
            sx={{ display: { xs: 'none', sm: 'block' }, color: 'text.secondary', fontWeight: 500 }}
          >
            {title}</Typography>
          <Tooltip title="应用中心">
            <IconButton size="small" aria-label="打开应用中心" onClick={() => navigate('/apps/')}>
              <AppsRoundedIcon />
            </IconButton>
          </Tooltip>

          <Box sx={{ flex: 1 }} />

          {colorMode && (
            <Tooltip title={colorMode.mode === 'light' ? '切换到深色模式' : '切换到浅色模式'}>
              <IconButton onClick={colorMode.toggle} aria-label="切换明暗主题" size="small">
                {colorMode.mode === 'light' ? <DarkModeRoundedIcon /> : <LightModeRoundedIcon />}
              </IconButton>
            </Tooltip>
          )}
          {canManage && (
            <Tooltip title="应用后台">
              <IconButton aria-label="应用后台" size="small" onClick={() => navigate('/admin/apps/')}>
                <SettingsRoundedIcon />
              </IconButton>
            </Tooltip>
          )}

          <Divider orientation="vertical" flexItem sx={{ my: 1.5 }} />

          {authenticated ? (
            <>
              <Tooltip title={userLabel || '已登录'}>
                <Avatar
                  onClick={(e) => setAnchor(e.currentTarget)}
                  sx={{
                    width: 34,
                    height: 34,
                    fontSize: 13,
                    cursor: 'pointer',
                    bgcolor: 'var(--md-sys-color-primary-container)',
                    color: 'var(--md-sys-color-on-primary-container)',
                  }}
                >
                  {(userLabel || '我').slice(0, 1).toUpperCase()}
                </Avatar>
              </Tooltip>
              <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
                <MenuItem onClick={() => { setAnchor(null); onLogout?.() }}>
                  <LogoutRoundedIcon fontSize="small" sx={{ mr: 1 }} /> 退出登录
                </MenuItem>
              </Menu>
            </>
          ) : (
            <Button size="small" variant="outlined" onClick={onLogin} sx={{ borderRadius: 999 }}>
              登录
            </Button>
          )}
        </Toolbar>
      </AppBar>

      {children}
    </Box>
  )
}
