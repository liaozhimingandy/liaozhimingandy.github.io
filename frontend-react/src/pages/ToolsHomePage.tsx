import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Button, Card, Typography } from '@mui/material'
import CloudDoneOutlinedIcon from '@mui/icons-material/CloudDoneOutlined'
import CloudOutlinedIcon from '@mui/icons-material/CloudOutlined'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import { displayUser, isAuthenticated, signIn } from '@/core/services/auth/logto'

/** 对齐 Vue HomeView：独立 tools 顶栏 + 我的工具集列表。 */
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
    <Box sx={{ minHeight: '100dvh', bgcolor: '#f5f7fa', color: '#1f2329' }}>
      <Box component="header" sx={{ height: 56, px: { xs: 2, sm: 3 }, bgcolor: '#fff', borderBottom: '1px solid #e5e8ed', display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box component="span" sx={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>
          <Box component="span" sx={{ color: '#0061a4' }}>tools</Box>
          <Box component="span" sx={{ color: '#9099a8', mx: 0.75 }}>·</Box>
          工具集
        </Box>
        <Box sx={{ flex: 1 }} />
        <Button
          size="small" onClick={() => authed ? undefined : void signIn()}
          startIcon={authed ? <CloudDoneOutlinedIcon sx={{ fontSize: 16 }} /> : <CloudOutlinedIcon sx={{ fontSize: 16 }} />}
          sx={{ height: 32, px: 1.5, border: '1px solid #e5e8ed', borderRadius: '8px', color: '#5c6673', bgcolor: '#fff', fontSize: 12, textTransform: 'none' }}
        >
          {authed ? (userLabel || '已登录同步') : '登录以同步'}
        </Button>
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline-flex' }, px: 1.25, height: 24, alignItems: 'center', borderRadius: '6px', border: '1px solid #e5e8ed', bgcolor: '#fff', color: '#5c6673', fontSize: 11.5, fontFamily: 'ui-monospace, Consolas, monospace' }}>
          Vue 3 · FastAPI
        </Box>
      </Box>

      <Box component="main" sx={{ maxWidth: 880, mx: 'auto', px: { xs: 2, sm: 3 }, pb: 10 }}>
        <Typography component="h1" sx={{ mt: { xs: 5, sm: 7 }, mb: { xs: 3, sm: 4 }, fontSize: { xs: 28, sm: 34 }, fontWeight: 700, letterSpacing: '-0.02em' }}>
          我的工具集
        </Typography>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <ToolCard
            icon={<DescriptionOutlinedIcon sx={{ fontSize: 22 }} />}
            tone="blue"
            title="AI 文章工作台" subtitle="Article Studio"
            description="选择采集到的热点话题，一键生成公众号 / 百家号 / 今日头条多平台文章，预览排版后复制发布。"
            tags={['热点选题', 'AI 生成', '多平台预览']}
            onClick={() => navigate('/article/studio/')}
          />
          <ToolCard
            icon={<LockOutlinedIcon sx={{ fontSize: 22 }} />}
            tone="blue"
            title="锦囊" subtitle="SafeKeep"
            description="本地零知识密码库。浏览器内 AES-256-GCM 加密，主密码与恢复码双钥匙解锁，纯密文本地存储与加密备份。"
            tags={['零知识', '本地存储', 'Web Crypto']}
            onClick={() => navigate('/safekeep/')}
          />
        </Box>

        <Typography sx={{ mt: 6, fontSize: 12, color: '#9099a8' }}>
          更多工具正在整理中。遇到问题可通过 contact@alsoapp.com 反馈。
        </Typography>
      </Box>
    </Box>
  )
}

function ToolCard({ icon, title, subtitle, description, tags, onClick }: {
  icon: React.ReactNode; tone: 'blue' | 'green'; title: string; subtitle: string; description: string; tags: string[]; onClick: () => void
}) {
  return (
    <Card
      onClick={onClick}
      sx={{
        p: { xs: 2.5, sm: 3 }, bgcolor: '#fff', border: '1px solid #e5e8ed', borderRadius: '14px', boxShadow: 'none',
        cursor: 'pointer', display: 'flex', gap: 2, alignItems: 'flex-start',
        transition: 'transform .15s ease, box-shadow .15s ease',
        '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 6px 20px rgba(15,23,42,.08)' },
      }}
    >
      <Box sx={{ width: 48, height: 48, borderRadius: '12px', bgcolor: '#eef5ff', color: '#0061a4', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        {icon}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
          <Typography sx={{ fontSize: 17, fontWeight: 600, color: '#1f2329' }}>{title}</Typography>
          <Typography sx={{ fontSize: 11, color: '#9099a8', fontFamily: 'ui-monospace, Consolas, monospace' }}>{subtitle}</Typography>
        </Box>
        <Typography sx={{ mt: 1, fontSize: 13, lineHeight: 1.75, color: '#5c6673' }}>{description}</Typography>
        <Box sx={{ mt: 1.5, display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
          {tags.map((t) => (
            <Box component="span" key={t} sx={{ px: 1, height: 22, display: 'inline-flex', alignItems: 'center', borderRadius: '6px', bgcolor: '#f5f7fa', color: '#5c6673', fontSize: 11 }}>{t}</Box>
          ))}
        </Box>
      </Box>
      <ChevronRightRoundedIcon sx={{ color: '#9099a8', alignSelf: 'center', flexShrink: 0 }} />
    </Card>
  )
}
