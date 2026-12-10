import { Box, Card, IconButton, Tooltip, Typography } from '@mui/material'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import StarBorderRoundedIcon from '@mui/icons-material/StarBorderRounded'
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import { useNavigate } from 'react-router-dom'
import type { PortalApp } from '@/core/services/portal/api'

const TYPE_LABEL: Record<string, string> = { application: '应用', tool: '工具', game: '游戏', service: '服务' }

interface AppCardProps {
  app: PortalApp
  onOpen: (app: PortalApp) => void
  favorited?: boolean
  onToggleFavorite?: (app: PortalApp) => void
  compact?: boolean
  showFavorite?: boolean
}

/** 对齐 Vue AppCard：白底 14px 圆角、48px 图标、名称/简介/类型/收藏与跳转。 */
export function AppCard({ app, onOpen, favorited, onToggleFavorite, compact = false, showFavorite = true }: AppCardProps) {
  const navigate = useNavigate()
  const typeLabel = TYPE_LABEL[app.app_type] ?? '应用'
  return (
    <Card
      onClick={() => onOpen(app)}
      sx={{
        height: '100%',
        bgcolor: '#ffffff',
        border: '1px solid #e5e8ed',
        borderRadius: '14px',
        boxShadow: 'none',
        cursor: 'pointer',
        transition: 'transform .15s ease, box-shadow .15s ease',
        '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 6px 20px rgba(15,23,42,.08)' },
      }}
    >
      <Box sx={{ p: compact ? 1.75 : 2.5, display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
        <Box sx={{
          width: compact ? 36 : 48, height: compact ? 36 : 48, flexShrink: 0, borderRadius: compact ? '10px' : '12px',
          bgcolor: '#d9e9ff', color: '#027aff', fontWeight: 700, fontSize: compact ? 15 : 18,
          display: 'grid', placeItems: 'center', overflow: 'hidden',
        }}>
          {app.icon_url
            ? <Box component="img" src={app.icon_url} alt={app.name} loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : (app.name.trim().charAt(0).toUpperCase() || 'A')}
        </Box>

        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
            <Typography component="span" sx={{ fontSize: 15, fontWeight: 600, color: '#1f2329', lineHeight: 1.3, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {app.name}
            </Typography>
            {app.is_new && <Tag color="#0a8756" bg="#e6f6ee">新</Tag>}
            {app.is_featured && <Tag color="#027aff" bg="#f2f8ff">推荐</Tag>}
            {app.is_offline_soon && <Tag color="#b26a00" bg="#fdf3e2">即将下线</Tag>}
            {app.auth_required && <LockOutlinedIcon sx={{ fontSize: 14, color: '#9099a8' }} />}
          </Box>

          {!compact && app.subtitle && (
            <Typography sx={{ mt: 0.5, fontSize: 12.5, color: '#9099a8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{app.subtitle}</Typography>
          )}
          {!compact && (
            <Typography sx={{
              mt: 1.25, fontSize: 13, lineHeight: 1.65, color: '#5c6673',
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}>
              {app.description}
            </Typography>
          )}
          <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Tag color="#5c6673" bg="transparent" outline>{typeLabel}</Tag>
            {!compact && (
              <Box component="button" type="button" onClick={(e) => { e.stopPropagation(); navigate(`/apps/${encodeURIComponent(app.code)}/`) }}
                sx={{ border: 0, bgcolor: 'transparent', p: 0, fontSize: 12.5, color: '#027aff', cursor: 'pointer', font: 'inherit' }}>
                详情
              </Box>
            )}
          </Box>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
          {showFavorite && onToggleFavorite && (
            <Tooltip title={favorited ? '取消收藏' : '收藏'}>
              <IconButton size="small" aria-label={favorited ? `取消收藏 ${app.name}` : `收藏 ${app.name}`} onClick={() => onToggleFavorite(app)}
                sx={{ color: favorited ? '#b26a00' : '#9099a8', p: 0.75 }}>
                {favorited ? <StarRoundedIcon sx={{ fontSize: 18 }} /> : <StarBorderRoundedIcon sx={{ fontSize: 18 }} />}
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="打开应用">
            <IconButton size="small" aria-label={`打开 ${app.name}`} onClick={() => onOpen(app)} sx={{ color: '#5c6673', p: 0.75 }}>
              <OpenInNewRoundedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Card>
  )
}

function Tag({ children, color, bg, outline }: { children: React.ReactNode; color: string; bg: string; outline?: boolean }) {
  return (
    <Box component="span" sx={{
      px: 0.75, height: 20, display: 'inline-flex', alignItems: 'center', borderRadius: '6px',
      fontSize: 10.5, lineHeight: 1, color, bgcolor: bg,
      border: outline ? '1px solid #e5e8ed' : 'none',
    }}>{children}</Box>
  )
}
