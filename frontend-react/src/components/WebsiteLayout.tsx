import type { ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Container, Link, Stack, Typography } from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import { BrandLockup } from '@/components/BrandMark'

interface WebsiteLayoutProps {
  title: string
  children: ReactNode
}

/** 官网页面骨架：品牌顶栏 + 内容区 + 页脚，保持与门户一致的 M3 视觉。 */
export function WebsiteLayout({ title, children }: WebsiteLayoutProps) {
  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', bgcolor: 'var(--md-sys-color-surface)' }}>
      <Box
        component="header"
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          color: '#fff',
          background: 'linear-gradient(120deg,#0b1b3a,#123a7a 55%,#0052d9)',
          boxShadow: '0 8px 40px rgba(8,24,58,.22)',
        }}
      >
        <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, py: 1.5 }}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Link component={RouterLink} to="/" underline="none" sx={{ color: 'inherit', display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <BrandLockup />
              <Typography variant="body2" sx={{ opacity: 0.85, display: { xs: 'none', sm: 'block' } }}>
                {title}
              </Typography>
            </Link>
            <Box sx={{ flex: 1 }} />
            <Link component={RouterLink} to="/" underline="none" sx={{ color: 'inherit', display: 'flex', alignItems: 'center', gap: 0.5, fontSize: 13 }}>
              <ArrowBackRoundedIcon fontSize="small" /> 返回首页
            </Link>
            <Link href="mailto:contact@alsoapp.com" underline="none" sx={{ color: 'inherit', fontSize: 13, display: { xs: 'none', sm: 'block' } }}>
              联系
            </Link>
          </Stack>
        </Container>
      </Box>

      <Container component="main" maxWidth="lg" sx={{ flex: 1, px: { xs: 2, sm: 3 }, py: { xs: 3, md: 5 } }}>
        {children}
      </Container>

      <Box component="footer" sx={{ borderTop: '1px solid var(--md-sys-color-outline-variant)', py: 3 }}>
        <Container maxWidth="lg" sx={{ px: 3 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', color: 'text.secondary' }}>
            <Typography variant="caption">© {new Date().getFullYear()} alsoapp · Also Apps</Typography>
            <Stack direction="row" spacing={2}>
              <Link component={RouterLink} to="/privacy/" underline="hover" color="inherit" variant="caption">隐私政策</Link>
              <Link component={RouterLink} to="/terms/" underline="hover" color="inherit" variant="caption">服务条款</Link>
              <Link component={RouterLink} to="/products/" underline="hover" color="inherit" variant="caption">产品</Link>
            </Stack>
          </Stack>
        </Container>
      </Box>
    </Box>
  )
}
