import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Button, Card, Container, Stack, Typography } from '@mui/material'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded'
import LockRoundedIcon from '@mui/icons-material/LockRounded'
import { AppShell } from '@/components/AppShell'
import { displayUser, isAuthenticated, signIn, signOut } from '@/core/services/auth/logto'

/** 工具集入口：内容工作台与锦囊，刻意保持极简。 */
export function ToolsHomePage() {
  const navigate = useNavigate()
  const [authed, setAuthed] = useState(false)
  const [userLabel, setUserLabel] = useState('')

  useEffect(() => {
    void isAuthenticated().then(async (value) => {
      setAuthed(value)
      if (value) {
        const user = await displayUser().catch(() => null)
        setUserLabel(user?.name || user?.email || '')
      }
    })
  }, [])

  return (
    <AppShell
      title="工具集"
      authenticated={authed}
      userLabel={userLabel}
      onLogin={() => void signIn()}
      onLogout={() => void signOut()}
    >
      <Container maxWidth="md" sx={{ px: { xs: 2, sm: 3 }, pb: 10 }}>
        <Box sx={{ pt: { xs: 5, md: 8 }, pb: 4 }}>
          <Typography variant="overline" color="primary" sx={{ fontWeight: 700 }}>
            ALSO TOOLS
          </Typography>
          <Typography variant="h3" sx={{ mt: 0.5, fontWeight: 750, fontSize: { xs: '1.7rem', sm: '2.2rem' } }}>
            轻量、专注、随开随用
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1.25, maxWidth: 600 }}>
            不需要复杂配置的日常工具。内容创作与私人密码库，都在这台设备上安静工作。
          </Typography>
        </Box>

        <Stack spacing={2.5}>
          <ToolCard
            icon={<AutoAwesomeRoundedIcon />}
            eyebrow="内容创作"
            title="AI 文章工作台"
            description="把选题、资料、结构与排版放进同一条工作流，预览即所得。"
            action="打开工作台"
            onClick={() => navigate('/article/studio/')}
          />
          <ToolCard
            icon={<LockRoundedIcon />}
            eyebrow="本地加密"
            title="锦囊 · SafeKeep"
            description="免注册的本地保险库，密码条目在浏览器内加密，服务器看不到明文。"
            action="打开锦囊"
            onClick={() => navigate('/safekeep/')}
          />
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 6 }}>
          更多工具正在整理中。遇到问题可通过 contact@alsoapp.com 反馈。
        </Typography>
      </Container>
    </AppShell>
  )
}

function ToolCard({
  icon,
  eyebrow,
  title,
  description,
  action,
  onClick,
}: {
  icon: React.ReactNode
  eyebrow: string
  title: string
  description: string
  action: string
  onClick: () => void
}) {
  return (
    <Card sx={{ p: { xs: 2.5, sm: 3.5 }, display: 'flex', gap: 2, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <Box
        sx={{
          width: 48,
          height: 48,
          borderRadius: 3,
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'var(--md-sys-color-primary-container)',
          color: 'var(--md-sys-color-on-primary-container)',
        }}
      >
        {icon}
      </Box>
      <Box sx={{ flex: 1, minWidth: 220 }}>
        <Typography variant="caption" color="primary" sx={{ fontWeight: 700, letterSpacing: 1 }}>
          {eyebrow}
        </Typography>
        <Typography variant="h5" sx={{ fontWeight: 650, mt: 0.25 }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, lineHeight: 1.7 }}>
          {description}
        </Typography>
      </Box>
      <Button variant="outlined" endIcon={<ArrowForwardRoundedIcon />} onClick={onClick} sx={{ borderRadius: 999, alignSelf: 'center' }}>
        {action}
      </Button>
    </Card>
  )
}
