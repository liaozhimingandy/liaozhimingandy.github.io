import { Link, Box, Stack, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'
import { WebsiteLayout } from '@/components/WebsiteLayout'

const PRODUCTS = [
  {
    label: '部分',
    items: [
      { title: 'Superset', href: '/products/superset/', image: '/static/superset.svg' },
      { title: 'WeDesk 远程桌面', href: '/wedesk/', image: '/static/note.svg' },
      { title: '在吗 - 定时签到', href: '/zaima/', image: '/static/note.svg' },
      { title: 'Rhapsody', href: 'https://www.alsoapp.com/docs-rhapsody/6.9.1/en/the-rhapsody-platform.html', image: '/static/rhapsody.svg' },
    ],
  },
  {
    label: '其它工具',
    items: [
      { title: 'Rhapsody 官方文档', href: 'https://www.alsoapp.com/docs-rhapsody-7.1/?lang=en', image: '/static/rhapsody.svg' },
      { title: 'Rhapsody 笔记', href: 'https://www.alsoapp.com/docs-note-rhapsody/', image: '/static/note.svg' },
    ],
  },
]

export function ProductPage() {
  return (
    <WebsiteLayout title="产品与工具">
      <Typography variant="h4" sx={{ fontWeight: 700, mb: 4 }}>产品与工具</Typography>
      <Stack spacing={5}>
        {PRODUCTS.map((group) => (
          <Box key={group.label}>
            <Typography variant="h6" sx={{ fontWeight: 650, mb: 2 }}>{group.label}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
              {group.items.map((item) => {
                const external = item.href.startsWith('http')
                return (
                  <Stack
                    key={item.title}
                    component={external ? Link : RouterLink}
                    href={external ? item.href : undefined}
                    to={external ? undefined : item.href}
                    target={external ? '_blank' : undefined}
                    rel={external ? 'noreferrer' : undefined}
                    direction="row"
                    spacing={2}
                    sx={{
                      alignItems: 'center',
                      p: 2,
                      borderRadius: 3,
                      textDecoration: 'none',
                      color: 'text.primary',
                      border: '1px solid var(--md-sys-color-outline-variant)',
                      transition: 'border-color .2s, transform .2s',
                      '&:hover': { borderColor: 'var(--md-sys-color-primary)', transform: 'translateY(-2px)' },
                    }}
                  >
                    <Box component="img" src={item.image} alt="" sx={{ width: 52, height: 52, borderRadius: 2, bgcolor: 'var(--md-sys-color-surface-container)' }} />
                    <Typography sx={{ fontWeight: 600 }}>{item.title}</Typography>
                  </Stack>
                )
              })}
            </Box>
          </Box>
        ))}
      </Stack>
    </WebsiteLayout>
  )
}
