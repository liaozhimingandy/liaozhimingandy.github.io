import { Box, Typography } from '@mui/material'
import AppsRoundedIcon from '@mui/icons-material/AppsRounded'

/** 品牌标记：用 M3 primary 渐变代替位图，避免首屏等待图片。 */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        borderRadius: `${Math.round(size * 0.32)}px`,
        display: 'grid',
        placeItems: 'center',
        color: '#fff',
        background: 'linear-gradient(145deg, var(--md-sys-color-primary), var(--md-sys-color-tertiary))',
        boxShadow: '0 6px 18px rgba(0,97,164,.28)',
      }}
    >
      <AppsRoundedIcon sx={{ fontSize: size * 0.58 }} />
    </Box>
  )
}

export function BrandLockup() {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      <BrandMark />
      <Box sx={{ minWidth: 0, display: { xs: 'none', sm: 'block' } }}>
        <Typography sx={{ fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.01em' }}>
          Also Apps
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.2 }}>
          应用与工具集合
        </Typography>
      </Box>
    </Box>
  )
}
