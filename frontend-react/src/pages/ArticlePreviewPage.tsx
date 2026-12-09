import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Box, Button, Container, Paper, Snackbar, Stack, Tab, Tabs, Typography } from '@mui/material'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import PrintRoundedIcon from '@mui/icons-material/PrintRounded'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import { Link as RouterLink } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { getArticle, PortalApiError, type ArticleDetail } from '@/core/services/portal/articleApi'

const PLATFORMS: Array<[string, string]> = [
  ['official', '公众号'],
  ['baijia', '百家号'],
  ['toutiao', '头条'],
  ['xiaohongshu', '小红书'],
  ['script', '口播稿'],
  ['title_list', '标题'],
]

export function ArticlePreviewPage() {
  const [params] = useSearchParams()
  const id = params.get('id') ?? ''
  const [article, setArticle] = useState<ArticleDetail | null>(null)
  const [platform, setPlatform] = useState('official')
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!id) { setError('缺少文章 ID，请从工作台打开预览。'); return }
    void getArticle(id).then(setArticle).catch((e) => setError(e instanceof PortalApiError ? e.message : '加载文章失败'))
  }, [id])

  const text = article ? formatPlatform(article.multi_platform[platform]) || article.final_article || article.draft : ''
  const title = article ? (article.multi_platform.title_list && Array.isArray(article.multi_platform.title_list) ? String(article.multi_platform.title_list[0]) : article.event_title) : '文章预览'

  async function copy() {
    await navigator.clipboard.writeText(text)
    setToast('已复制')
  }

  return (
    <AppShell title="文章预览">
      <Container maxWidth="md" sx={{ px: { xs: 2, sm: 3 }, pb: 10 }}>
        <Stack direction="row" spacing={1} sx={{ pt: 3, mb: 2, flexWrap: 'wrap' }}>
          <Button component={RouterLink} to="/article/studio/" size="small" startIcon={<ArrowBackRoundedIcon />}>返回工作台</Button>
          <Button size="small" startIcon={<ContentCopyRoundedIcon />} onClick={() => void copy()} disabled={!text}>复制</Button>
          <Button size="small" startIcon={<PrintRoundedIcon />} onClick={() => window.print()} disabled={!article}>打印</Button>
        </Stack>

        {error && <Alert severity="warning">{error}</Alert>}

        {article && (
          <Paper sx={{ p: { xs: 2.5, sm: 5 }, borderRadius: 4 }}>
            <Typography variant="h4" sx={{ fontWeight: 700, mb: 1, fontSize: { xs: '1.4rem', sm: '1.8rem' } }}>{title}</Typography>
            <Typography variant="caption" color="text.secondary">
              {article.event_title} · 更新 {new Date(article.updated_at).toLocaleString('zh-CN')}
            </Typography>
            <Tabs value={platform} onChange={(_, v) => setPlatform(v)} variant="scrollable" allowScrollButtonsMobile sx={{ my: 2 }}>
              {PLATFORMS.map(([key, label]) => <Tab key={key} value={key} label={label} />)}
            </Tabs>
            {article.cover_image && <Box component="img" src={article.cover_image} alt="" sx={{ width: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: 3, mb: 2 }} />}
            <Box sx={{ whiteSpace: 'pre-wrap', lineHeight: 2, fontSize: 16, color: 'text.primary' }}>{text || '暂无内容'}</Box>
          </Paper>
        )}
      </Container>
      <Snackbar open={!!toast} autoHideDuration={2000} onClose={() => setToast('')} message={toast} />
    </AppShell>
  )
}

function formatPlatform(value: string | string[] | undefined): string {
  if (!value) return ''
  return Array.isArray(value) ? value.map((v, i) => `${i + 1}. ${v}`).join('\n') : value
}
