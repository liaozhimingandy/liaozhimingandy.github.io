import {
  Box,
  Card,
  CardActionArea,
  Chip,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import StarBorderRoundedIcon from '@mui/icons-material/StarBorderRounded'
import type { PortalApp } from '@/core/services/portal/api'

const NEW_TIP = '新品标识：该应用近期上线，功能可能持续更新'
const OFFLINE_TIP = '即将下线：该应用计划停止服务，请谨慎使用并提前备份数据'

interface AppCardProps {
  app: PortalApp
  onOpen: (app: PortalApp) => void
  favorited?: boolean
  onToggleFavorite?: (app: PortalApp) => void
}

/** 应用目录卡片：图标 + 名称 + 一行简介，整卡可点。 */
export function AppCard({ app, onOpen, favorited, onToggleFavorite }: AppCardProps) {
  return (
    <Card
      sx={{
        height: '100%',
        position: 'relative',
        bgcolor: 'color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 78%, transparent)',
        backdropFilter: 'blur(12px)',
        '&:hover': {
          borderColor: 'var(--md-sys-color-primary)',
          transform: 'translateY(-2px)',
          boxShadow: 'var(--md-sys-elevation-2)',
        },
      }}
    >
      {onToggleFavorite && (
        <Tooltip title={favorited ? '取消收藏' : '收藏到我的常用'}>
          <IconButton
            size="small"
            aria-label={favorited ? `取消收藏 ${app.name}` : `收藏 ${app.name}`}
            onClick={() => onToggleFavorite(app)}
            sx={{ position: 'absolute', top: 6, right: 6, zIndex: 2, color: favorited ? 'var(--md-sys-color-warning)' : 'text.disabled' }}
          >
            {favorited ? <StarRoundedIcon fontSize="small" /> : <StarBorderRoundedIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      )}
      <CardActionArea
        onClick={() => onOpen(app)}
        aria-label={`打开 ${app.name}`}
        sx={{ height: '100%', p: 1.75, alignItems: 'stretch' }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          <Box
            sx={{
              width: 46,
              height: 46,
              flexShrink: 0,
              borderRadius: 3,
              overflow: 'hidden',
              display: 'grid',
              placeItems: 'center',
              bgcolor: 'var(--md-sys-color-primary-container)',
              color: 'var(--md-sys-color-on-primary-container)',
              fontWeight: 700,
              fontSize: 18,
              border: '1px solid color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent)',
            }}
          >
            {app.icon_url ? (
              <Box
                component="img"
                src={app.icon_url}
                alt=""
                loading="lazy"
                sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              app.name.slice(0, 1).toUpperCase()
            )}
          </Box>

          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" spacing={0.75} sx={{ minWidth: 0, alignItems: 'center' }}>
              <Typography
                variant="subtitle1"
                noWrap
                sx={{ fontWeight: 650, color: 'var(--md-sys-color-primary)', flex: 1, pr: onToggleFavorite ? 3 : 0 }}
              >
                {app.name}
              </Typography>
              {app.is_new && (
                <Tooltip title={NEW_TIP} arrow>
                  <Chip
                    label="新品"
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: 10,
                      bgcolor: 'var(--md-sys-color-success)',
                      color: '#fff',
                      '& .MuiChip-label': { px: 0.75 },
                    }}
                  />
                </Tooltip>
              )}
              {app.is_offline_soon && (
                <Tooltip title={OFFLINE_TIP} arrow>
                  <Chip
                    label="即将下线"
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: 10,
                      bgcolor: 'var(--md-sys-color-warning)',
                      color: '#fff',
                      '& .MuiChip-label': { px: 0.75 },
                    }}
                  />
                </Tooltip>
              )}
            </Stack>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                mt: 0.5,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                lineHeight: 1.55,
              }}
            >
              {app.subtitle || app.description || '暂无简介'}
            </Typography>
          </Box>
        </Stack>
      </CardActionArea>
    </Card>
  )
}
