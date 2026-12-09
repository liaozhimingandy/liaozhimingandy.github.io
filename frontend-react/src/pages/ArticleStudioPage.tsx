import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Container,
  LinearProgress,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded'
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import { AppShell } from '@/components/AppShell'
import {
  generateArticle,
  getArticle,
  getTask,
  listTopics,
  reviewTask,
  retryTask,
  PortalApiError,
  type ArticleDetail,
  type ArticleTopic,
  type GenerationTask,
  type ReviewDecision,
} from '@/core/services/portal/articleApi'

const PLATFORMS: Array<[string, string]> = [
  ['official', '公众号'],
  ['baijia', '百家号'],
  ['toutiao', '头条'],
  ['xiaohongshu', '小红书'],
  ['script', '口播稿'],
  ['title_list', '标题备选'],
]

export function ArticleStudioPage() {
  const [topics, setTopics] = useState<ArticleTopic[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [source, setSource] = useState('全部')
  const [keyword, setKeyword] = useState('')
  const [task, setTask] = useState<GenerationTask | null>(null)
  const [article, setArticle] = useState<ArticleDetail | null>(null)
  const [tab, setTab] = useState('official')
  const [toast, setToast] = useState('')
  const [reviewDecision, setReviewDecision] = useState<ReviewDecision>('pass')
  const [suggest, setSuggest] = useState('')
  const [busy, setBusy] = useState(false)
  const pollRef = useRef<number | null>(null)

  async function loadTopics() {
    setLoading(true)
    setError('')
    try {
      const res = await listTopics(60)
      setTopics(res.items)
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '加载话题失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadTopics() }, [])
  useEffect(() => () => { if (pollRef.current) window.clearInterval(pollRef.current) }, [])

  const sources = useMemo(() => ['全部', ...Array.from(new Set(topics.flatMap((t) => t.sources))).slice(0, 8)], [topics])
  const filtered = useMemo(() => topics.filter((t) => {
    if (source !== '全部' && !t.sources.includes(source)) return false
    const q = keyword.trim().toLowerCase()
    return !q || `${t.event_title} ${t.event_summary}`.toLowerCase().includes(q)
  }), [topics, source, keyword])

  function startPolling(taskId: string) {
    if (pollRef.current) window.clearInterval(pollRef.current)
    pollRef.current = window.setInterval(async () => {
      try {
        const next = await getTask(taskId)
        setTask(next)
        if (next.status === 'done' && next.article_id) {
          if (pollRef.current) window.clearInterval(pollRef.current)
          const detail = await getArticle(next.article_id)
          setArticle(detail)
          setTab('official')
          setToast('文章已生成')
        }
        if (next.status === 'failed' || next.status === 'waiting_approval') {
          if (next.status === 'failed' && pollRef.current) window.clearInterval(pollRef.current)
        }
      } catch {
        /* 轮询失败静默重试 */
      }
    }, 2500)
  }

  async function generate(topic: ArticleTopic) {
    setBusy(true)
    setError('')
    try {
      const t = await generateArticle(topic.event_id, true)
      setTask(t)
      setArticle(null)
      startPolling(t.task_id)
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '触发任务失败')
    } finally {
      setBusy(false)
    }
  }

  async function review() {
    if (!task) return
    try {
      const next = await reviewTask(task.task_id, reviewDecision, suggest)
      setTask(next)
      setSuggest('')
      if (next.status !== 'waiting_approval' && next.status !== 'done') startPolling(next.task_id)
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '提交审核失败')
    }
  }

  async function retry() {
    if (!task) return
    try {
      const next = await retryTask(task.task_id)
      setTask(next)
      startPolling(next.task_id)
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '重试失败')
    }
  }

  async function copyArticle() {
    if (!article) return
    const text = typeof article.multi_platform[tab] === 'string'
      ? String(article.multi_platform[tab])
      : article.final_article || article.draft
    await navigator.clipboard.writeText(text)
    setToast('已复制到剪贴板')
  }

  return (
    <AppShell title="AI 文章工作台">
      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pb: 10 }}>
        <Box sx={{ pt: { xs: 3, md: 6 }, pb: 3 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.5rem', md: '2rem' } }}>热点选题与成稿</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            从采集到多平台改写全自动完成；重要节点可人工审核，确认后再继续。
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <Button variant="outlined" startIcon={<RefreshRoundedIcon />} onClick={() => void loadTopics()}>刷新选题</Button>
            {article && <Button variant="contained" startIcon={<VisibilityRoundedIcon />} onClick={() => window.open(`/article/preview/?id=${article.id}`, '_blank')}>打开预览</Button>}
          </Stack>
        </Box>

        {error && <Alert severity="warning" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}

        {task && (
          <Paper sx={{ p: 2.5, borderRadius: 4, mb: 3, border: '1px solid var(--md-sys-color-outline-variant)' }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              {task.status === 'done' ? <CheckCircleRoundedIcon color="success" /> : <CircularProgress size={20} />}
              <Typography sx={{ fontWeight: 650 }}>{task.event_title}</Typography>
              <Chip size="small" label={statusText(task.status)} color={task.status === 'done' ? 'success' : task.status === 'failed' ? 'error' : 'primary'} />
              <Typography variant="caption" color="text.secondary">{task.current_step}</Typography>
            </Stack>
            {['queued', 'running'].includes(task.status) && <LinearProgress sx={{ mt: 2, borderRadius: 99 }} />}
            {task.status === 'waiting_approval' && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 650 }}>{task.review_stage} · {task.review_title}</Typography>
                <Paper variant="outlined" sx={{ p: 2, mt: 1, maxHeight: 260, overflow: 'auto', whiteSpace: 'pre-wrap', fontSize: 14 }}>
                  {task.review_content}
                </Paper>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 2 }}>
                  <TextField select label="审核决定" value={reviewDecision} onChange={(e) => setReviewDecision(e.target.value as ReviewDecision)} sx={{ width: { xs: '100%', sm: 160 } }}>
                    <MenuItem value="pass">通过</MenuItem>
                    <MenuItem value="modify">修改后通过</MenuItem>
                    <MenuItem value="reject">驳回重写</MenuItem>
                  </TextField>
                  <TextField label="修改建议（可选）" value={suggest} onChange={(e) => setSuggest(e.target.value)} fullWidth />
                  <Button variant="contained" onClick={() => void review()}>提交</Button>
                </Stack>
              </Box>
            )}
            {task.status === 'failed' && (
              <Box sx={{ mt: 2 }}>
                <Alert severity="error" sx={{ mb: 1.5 }}>{task.error || '任务失败，可重试'}</Alert>
                <Button variant="outlined" onClick={() => void retry()}>从检查点重试</Button>
              </Box>
            )}
          </Paper>
        )}

        {article && (
          <Paper sx={{ p: { xs: 1.5, sm: 2.5 }, borderRadius: 4, mb: 4 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', mb: 1 }}>
              <Typography sx={{ fontWeight: 650 }}>{article.event_title}</Typography>
              <Stack direction="row" spacing={1}>
                <Button size="small" startIcon={<ContentCopyRoundedIcon />} onClick={() => void copyArticle()}>复制当前平台</Button>
                <Button size="small" onClick={() => window.open(`/article/preview/?id=${article.id}`, '_blank')}>单独预览</Button>
              </Stack>
            </Stack>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile>
              {PLATFORMS.map(([key, label]) => <Tab key={key} value={key} label={label} />)}
            </Tabs>
            <Paper variant="outlined" sx={{ p: 2.5, mt: 1, maxHeight: 520, overflow: 'auto', whiteSpace: 'pre-wrap', lineHeight: 1.9, fontSize: 15 }}>
              {formatPlatform(article.multi_platform[tab]) || article.final_article || article.draft || '暂无内容'}
            </Paper>
          </Paper>
        )}

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
          <TextField size="small" placeholder="搜索话题" value={keyword} onChange={(e) => setKeyword(e.target.value)} sx={{ width: { xs: '100%', sm: 280 } }} />
          <Tabs value={source} onChange={(_, v) => setSource(v)} variant="scrollable" sx={{ flex: 1 }}>
            {sources.map((s) => <Tab key={s} value={s} label={s} />)}
          </Tabs>
        </Stack>

        {loading ? <LinearProgress /> : (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
            {filtered.length === 0 ? (
              <Typography color="text.secondary" sx={{ py: 6, gridColumn: '1/-1', textAlign: 'center' }}>没有匹配的选题，稍后刷新试试。</Typography>
            ) : filtered.map((topic) => (
              <Card key={topic.event_id} sx={{ p: 2.5, borderRadius: 4, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography sx={{ fontWeight: 650, flex: 1, minWidth: 180 }}>{topic.event_title}</Typography>
                  <Chip size="small" label={`${topic.total_score.toFixed(1)} 分`} color="primary" variant="outlined" />
                  {topic.generating && <Chip size="small" label="生成中" color="warning" />}
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {topic.event_summary}
                </Typography>
                <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }}>
                  {topic.sources.slice(0, 4).map((s) => <Chip key={s} size="small" label={s} />)}
                </Stack>
                <Stack direction="row" spacing={1} sx={{ mt: 'auto', pt: 1 }}>
                  <Button size="small" variant="contained" startIcon={<AutoAwesomeRoundedIcon />} disabled={topic.generating || busy} onClick={() => void generate(topic)}>
                    {topic.generating ? '正在生成' : '生成文章'}
                  </Button>
                  <Button size="small" href={topic.source_urls[0]} target="_blank" rel="noreferrer">查看素材</Button>
                </Stack>
              </Card>
            ))}
          </Box>
        )}

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 4 }}>
          文章由后端流水线生成，发布前请人工核对事实、来源与平台规范。
        </Typography>
      </Container>
      <Snackbar open={!!toast} autoHideDuration={2500} onClose={() => setToast('')} message={toast} />
    </AppShell>
  )
}

function statusText(status: GenerationTask['status']): string {
  return { queued: '排队中', running: '生成中', waiting_approval: '等待审核', done: '已完成', failed: '失败' }[status]
}

function formatPlatform(value: string | string[] | undefined): string {
  if (!value) return ''
  return Array.isArray(value) ? value.map((v, i) => `${i + 1}. ${v}`).join('\n') : value
}
