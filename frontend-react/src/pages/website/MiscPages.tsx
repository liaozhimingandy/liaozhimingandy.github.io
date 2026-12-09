import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Alert, Box, Button, Card, CardContent, CardHeader, CardMedia, Container, Paper, Stack, TextField, Typography } from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import { Link as RouterLink } from 'react-router-dom'
import { WebsiteLayout } from '@/components/WebsiteLayout'

const RESUMES: Record<string, string> = { liaozhiming: '/static/resumes/liaozhiming.html' }

export function ResumePage() {
  const { userId } = useParams()
  const resume = userId ? RESUMES[userId] : undefined

  if (!resume) {
    return (
      <Container maxWidth="sm" sx={{ py: 10, textAlign: 'center' }}>
        <Typography variant="h4" sx={{ fontWeight: 700 }}>没有找到这份简历</Typography>
        <Typography color="text.secondary" sx={{ mt: 1.5 }}>链接可能已失效，或对应的简历尚未公开。</Typography>
        <Button component={RouterLink} to="/" startIcon={<ArrowBackRoundedIcon />} sx={{ mt: 3 }}>返回首页</Button>
      </Container>
    )
  }

  return (
    <Box sx={{ height: '100dvh', bgcolor: '#fff' }}>
      <Box component="iframe" src={resume} title={`${userId} 的简历`} sx={{ width: '100%', height: '100%', border: 0, display: 'block' }} />
    </Box>
  )
}

export function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  function submit() {
    if (!username || !password) {
      setMessage({ type: 'error', text: '请输入用户名和密码' })
      return
    }
    setMessage({ type: 'success', text: '登录成功（演示）' })
  }

  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', bgcolor: 'var(--md-sys-color-surface-container)' }}>
      <Card sx={{ width: 340, maxWidth: 'calc(100vw - 32px)' }}>
        <CardHeader title="登录" />
        <CardContent>
          <Stack spacing={2} component="form" onSubmit={(e) => { e.preventDefault(); submit() }}>
            <TextField label="用户名" value={username} onChange={(e) => setUsername(e.target.value)} fullWidth />
            <TextField label="密码" type="password" value={password} onChange={(e) => setPassword(e.target.value)} fullWidth />
            {message && <Alert severity={message.type}>{message.text}</Alert>}
            <Button type="submit" variant="contained" fullWidth>登录</Button>
            <Button component={RouterLink} to="/" size="small">返回首页</Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  )
}

export function TestPage() {
  const cards = [
    { title: 'Yummy hamburger', src: 'https://shadow.elemecdn.com/app/element/hamburger.9cf7b091-55e9-11e9-a976-7f4d0b07eef6.png' },
    { title: '社区动态', src: 'https://shadow.elemecdn.com/app/element/hamburger.9cf7b091-55e9-11e9-a976-7f4d0b07eef6.png' },
  ]
  return (
    <WebsiteLayout title="组件测试">
      <Typography variant="h4" sx={{ fontWeight: 700, mb: 3 }}>组件测试</Typography>
      <Stack spacing={3}>
        {cards.map((card) => (
          <Card key={card.title}>
            <CardHeader title={card.title} />
            <CardMedia component="img" image={card.src} alt={card.title} sx={{ height: 300, objectFit: 'cover' }} />
            <CardContent><Typography variant="body2" color="text.secondary">用于验证卡片、图片与排版的基础页面。</Typography></CardContent>
          </Card>
        ))}
        <Paper sx={{ p: 3 }}>
          <Typography variant="body2">这是一个迁移后的测试页面，保留原有示例用途，不再依赖旧组件库。</Typography>
        </Paper>
      </Stack>
    </WebsiteLayout>
  )
}

export function NotFoundPage() {
  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', bgcolor: 'var(--md-sys-color-surface)' }}>
      <Box sx={{ textAlign: 'center', px: 3 }}>
        <Typography variant="h2" sx={{ fontWeight: 800, color: 'var(--md-sys-color-primary)' }}>404</Typography>
        <Typography variant="h5" sx={{ mt: 1, fontWeight: 650 }}>页面走丢了</Typography>
        <Typography color="text.secondary" sx={{ mt: 1.5 }}>你访问的地址不存在，或者已经被移动。</Typography>
        <Stack direction="row" spacing={1.5} sx={{ mt: 4, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Button component={RouterLink} to="/" variant="contained" startIcon={<ArrowBackRoundedIcon />}>返回导航首页</Button>
          <Button component={RouterLink} to="/tools-home/" variant="outlined">前往工具集</Button>
        </Stack>
      </Box>
    </Box>
  )
}
