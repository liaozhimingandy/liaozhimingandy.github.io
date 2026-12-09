import { useEffect, useState } from 'react'
import { Box, Card, CardContent, CardMedia, IconButton, Paper, Stack, Typography } from '@mui/material'
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import { WebsiteLayout } from '@/components/WebsiteLayout'

const CAROUSELS = [
  { src: '/static/superset/superset-explore.jpg', title: '探索', text: '使用数据可视化数组浏览数据' },
  { src: '/static/superset/superset-dashboard.jpg', title: '视图', text: '通过交互式仪表板查看数据' },
  { src: '/static/superset/superset-sql_lab.jpg', title: 'SQL 实验室', text: '使用 SQL 实验室编写查询以浏览数据' },
  { src: '/static/superset/case09.jpg', title: '项目案例', text: '上市公司全景概览' },
]

const TEMPLATES = [
  { src: '/static/superset/tpl03.jpg', title: '大屏模板', text: '大屏模板-1' },
  { src: '/static/superset/case08.jpg', title: '项目案例', text: '树图' },
  { src: '/static/superset/case07.jpg', title: '项目案例', text: '上市公司地域分布' },
  { src: '/static/superset/tpl03.jpg', title: '大屏模板', text: '大屏模板-1' },
]

export function SupersetPage() {
  const [index, setIndex] = useState(0)
  const item = CAROUSELS[index]

  useEffect(() => {
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % CAROUSELS.length), 5000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <WebsiteLayout title="可视化 · Superset">
      <Typography variant="h4" sx={{ fontWeight: 700, mb: 3 }}>可视化 · Superset</Typography>

      <Paper elevation={0} sx={{ position: 'relative', overflow: 'hidden', borderRadius: 4, mb: 5, bgcolor: '#0f172a' }}>
        <Box component="img" src={item.src} alt={item.title} sx={{ width: '100%', height: { xs: 260, md: 420 }, objectFit: 'cover', display: 'block', transition: 'opacity .3s' }} />
        <Box sx={{ position: 'absolute', inset: 'auto 0 0', p: { xs: 2, md: 3 }, color: '#fff', background: 'linear-gradient(transparent, rgba(0,0,0,.72))' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h6" sx={{ fontWeight: 650 }}>{item.title}</Typography>
              <Typography variant="body2" sx={{ opacity: 0.8 }}>{item.text}</Typography>
            </Box>
            <IconButton aria-label="上一张" onClick={() => setIndex((index - 1 + CAROUSELS.length) % CAROUSELS.length)} sx={{ color: '#fff' }}>
              <ChevronLeftRoundedIcon />
            </IconButton>
            <IconButton aria-label="下一张" onClick={() => setIndex((index + 1) % CAROUSELS.length)} sx={{ color: '#fff' }}>
              <ChevronRightRoundedIcon />
            </IconButton>
            <Stack direction="row" spacing={0.5}>
              {CAROUSELS.map((_, i) => (
                <Box key={i} sx={{ width: 6, height: 6, borderRadius: 99, bgcolor: i === index ? '#fff' : 'rgba(255,255,255,.35)' }} />
              ))}
            </Stack>
          </Stack>
        </Box>
      </Paper>

      <Typography variant="h5" sx={{ fontWeight: 650, mb: 2 }}>项目案例</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
        {TEMPLATES.map((item, i) => (
          <Card key={`${item.src}-${i}`} sx={{ overflow: 'hidden' }}>
            <CardMedia component="img" image={item.src} alt={item.title} sx={{ height: 160 }} />
            <CardContent>
              <Typography sx={{ fontWeight: 600 }}>{item.title}</Typography>
              <Typography variant="body2" color="text.secondary">{item.text}</Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
    </WebsiteLayout>
  )
}
