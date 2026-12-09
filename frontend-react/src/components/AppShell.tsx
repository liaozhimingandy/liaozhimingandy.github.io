import { useContext, useEffect, useState, type ReactNode } from 'react'
import { Avatar, Box, Button, IconButton, Menu, MenuItem, Tooltip } from '@mui/material'
import AppsRoundedIcon from '@mui/icons-material/AppsRounded'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { BrandWordmark } from './BrandMark'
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

/** 对齐 Vue PortalHeader：56px 白色顶栏 + 浅灰页面底，门户页面始终亮色。 */
export function AppShell({
  children,
  userLabel,
  authenticated = false,
  onLogin,
  onLogout,
}: AppShellProps) {
  const colorMode = useContext(ColorModeContext)
  const navigate = useNavigate()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (colorMode?.mode === 'dark') colorMode.setMode('light')
    // 门户原站为固定浅色，仅初始化时纠正一次，避免用户后续切换被反复覆盖。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Box sx={{
      minHeight: '100dvh',
      bgcolor: '#f5f7fa',
      color: '#1f2329',
      fontFamily: "'Source Han Sans SC VF', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', Arial, sans-serif",
    }}>
      <Box
        component="header"
        sx={{
          height: 56,
          px: 2.5,
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          bgcolor: '#ffffff',
          borderBottom: '1px solid #e5e8ed',
          position: 'sticky',
          top: 0,
          zIndex: 20,
        }}
      >
        <Box component={RouterLink} to="/" aria-label="返回导航首页" sx={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
          <BrandWordmark fontSize={19} />
        </Box>
        <Box sx={{ flex: 1 }} />

        <Tooltip title="应用切换器">
          <IconButton size="small" aria-label="打开应用中心" onClick={() => navigate('/apps/')} sx={{ color: '#5c6673' }}>
            <AppsRoundedIcon sx={{ fontSize: 19 }} />
          </IconButton>
        </Tooltip>

        {authenticated ? (
          <>
            <Avatar
              onClick={(e) => setAnchor(e.currentTarget)}
              sx={{ width: 32, height: 32, fontSize: 12, cursor: 'pointer', bgcolor: '#d1e4ff', color: '#0061a4' }}
            >
              {(userLabel || '我').slice(0, 1).toUpperCase()}
            </Avatar>
            <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
              <MenuItem onClick={() => { setAnchor(null); onLogout?.() }}>
                <LogoutRoundedIcon fontSize="small" sx={{ mr: 1 }} /> 退出登录
              </MenuItem>
            </Menu>
          </>
        ) : (
          <Button
            size="small"
            onClick={onLogin}
            sx={{
              minWidth: 58, height: 32, px: 2, borderRadius: '8px', bgcolor: '#0061a4', color: '#fff',
              fontSize: 13, fontWeight: 600, textTransform: 'none', boxShadow: 'none',
              '&:hover': { bgcolor: '#004f86', boxShadow: 'none' },
            }}
          >
            登录
          </Button>
        )}
      </Box>

      {children}
    </Box>
  )
}
