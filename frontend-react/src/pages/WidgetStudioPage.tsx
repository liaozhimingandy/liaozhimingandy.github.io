import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import PublishRoundedIcon from '@mui/icons-material/PublishRounded'
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import CodeRoundedIcon from '@mui/icons-material/CodeRounded'
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded'
import { AppShell } from '@/components/AppShell'
import {
  createVersion,
  createWidget,
  deleteWidget,
  downloadScript,
  getWidget,
  listMyWidgets,
  publishVersion,
  type WidgetPackage,
  type WidgetVersion,
  type WidgetManifest,
} from '@/core/services/widgets'
import { PortalApiError } from '@/core/services/portal/api'

const SAMPLE_SCRIPT = `<template>
  <div class="widget">
    <strong>{{ title }}</strong>
    <p>{{ message }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
const title = ref('你好，组件')
const message = ref('在 Widget Studio 中编辑我')
</script>

<style scoped>
.widget { padding: 16px; font-family: inherit; }
</style>`

export function WidgetStudioPage() {
  const [widgets, setWidgets] = useState<WidgetPackage[]>([])
  const [selected, setSelected] = useState<WidgetPackage | null>(null)
  const [versions, setVersions] = useState<WidgetVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState({ slug: '', name: '', description: '' })
  const [tab, setTab] = useState<'code' | 'versions'>('code')
  const [code, setCode] = useState('')
  const [scriptLoading, setScriptLoading] = useState(false)
  const [manifest, setManifest] = useState<WidgetManifest>({ slug: '', name: '', version: 1, tag: 'div' })
  const [saving, setSaving] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      setWidgets(await listMyWidgets())
    } catch (e) {
      setError(e instanceof PortalApiError ? (e.status === 401 ? '请先在应用中心登录，再返回组件工作室。' : e.message) : '加载组件失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  async function openWidget(pkg: WidgetPackage) {
    setSelected(pkg)
    setTab('code')
    setError('')
    try {
      const detail = await getWidget(pkg.id)
      setVersions(detail.versions)
      setManifest({ ...detail.versions[0]?.manifest, slug: pkg.slug, name: pkg.name, version: 1, tag: detail.versions[0]?.manifest.tag || 'div' })
      const latest = detail.versions[0]
      if (latest) {
        setScriptLoading(true)
        try { setCode(await downloadScript(pkg.id, latest.version)) } catch { setCode(SAMPLE_SCRIPT) } finally { setScriptLoading(false) }
      } else {
        setCode(SAMPLE_SCRIPT)
      }
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '读取组件详情失败')
    }
  }

  async function submitCreate() {
    if (!form.slug.trim() || !form.name.trim()) { setError('请填写组件标识与名称'); return }
    try {
      const pkg = await createWidget({ slug: form.slug.trim(), name: form.name.trim(), description: form.description.trim(), visibility: 'private' })
      setCreateOpen(false)
      setForm({ slug: '', name: '', description: '' })
      await load()
      await openWidget(pkg)
      setToast('组件已创建')
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '创建组件失败')
    }
  }

  async function save(publish: boolean) {
    if (!selected) return
    setSaving(true)
    setError('')
    try {
      const payload = {
        manifest: { ...manifest, slug: selected.slug, name: selected.name, version: 1 },
        script: code,
        publish: false,
      }
      const result = await createVersion(selected.id, payload)
      setVersions((v) => [result.item, ...v])
      setToast(publish ? '已保存草稿。新版本需在 Vue 端预编译后才能发布。' : '草稿已保存')
      await load()
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function publish(version: WidgetVersion) {
    if (!selected) return
    if (!version.has_compiled) {
      setToast('该草稿没有预编译产物，发布前需在 Vue 端执行 SFC 预编译。')
      return
    }
    try {
      await publishVersion(selected.id, version.version)
      setToast(`已发布 v${version.version}`)
      await openWidget(selected)
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '发布失败')
    }
  }

  async function remove(pkg: WidgetPackage) {
    if (!window.confirm(`删除「${pkg.name}」及其全部版本？`)) return
    try {
      await deleteWidget(pkg.id)
      if (selected?.id === pkg.id) setSelected(null)
      await load()
      setToast('已删除组件')
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '删除失败')
    }
  }

  const stats = useMemo(() => ({
    published: widgets.filter((w) => w.status === 'published').length,
    public: widgets.filter((w) => w.visibility === 'public').length,
  }), [widgets])

  return (
    <AppShell title="Widget Studio">
      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pb: 10 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ pt: { xs: 3, md: 6 }, pb: 3, justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.5rem', md: '2rem' } }}>组件工作室</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              共 {widgets.length} 个组件 · {stats.published} 已发布 · {stats.public} 公开
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" startIcon={<CodeRoundedIcon />} onClick={() => setToast('组件开发文档位于仓库 docs/widget-sdk.md')}>开发文档</Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreateOpen(true)}>新建组件</Button>
          </Stack>
        </Stack>

        {error && <Alert severity="warning" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}

        <Box sx={{ display: 'grid', gridTemplateColumns: { lg: '280px 1fr' }, gap: 2 }}>
          <Paper sx={{ p: 1.5, borderRadius: 4, alignSelf: 'start' }}>
            <Typography variant="caption" color="text.secondary" sx={{ px: 1, fontWeight: 700 }}>我的组件</Typography>
            {loading ? <LinearProgress sx={{ mt: 2 }} /> : (
              <Stack spacing={0.5} sx={{ mt: 1 }}>
                {widgets.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>还没有组件，点击右上角新建。</Typography>}
                {widgets.map((pkg) => (
                  <Paper
                    key={pkg.id}
                    variant="outlined"
                    onClick={() => void openWidget(pkg)}
                    sx={{ p: 1.25, borderRadius: 2.5, cursor: 'pointer', borderColor: selected?.id === pkg.id ? 'primary.main' : undefined }}
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ flex: 1, fontWeight: 600 }} noWrap>{pkg.name}</Typography>
                      <Chip size="small" label={pkg.status} color={pkg.status === 'published' ? 'success' : 'default'} />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">{pkg.slug} · v{pkg.latest_version}</Typography>
                  </Paper>
                ))}
              </Stack>
            )}
          </Paper>

          <Box sx={{ minWidth: 0 }}>
            {!selected ? (
              <Paper sx={{ p: 6, textAlign: 'center', borderRadius: 4 }}>
                <CodeRoundedIcon sx={{ fontSize: 44, color: 'text.disabled' }} />
                <Typography sx={{ mt: 1.5, fontWeight: 600 }}>选择一个组件开始编辑</Typography>
                <Typography variant="body2" color="text.secondary">组件源码使用 .widget SFC 语法，保存后即可生成新草稿版本。</Typography>
              </Paper>
            ) : (
              <Paper sx={{ borderRadius: 4, overflow: 'hidden' }}>
                <Stack direction="row" spacing={1.5} sx={{ p: 2, alignItems: 'center' }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontWeight: 700 }}>{selected.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{selected.description || '暂无描述'}</Typography>
                  </Box>
                  <Button size="small" startIcon={<VisibilityRoundedIcon />} onClick={() => setToast('组件预览请从导航首页或组件市场安装后查看')}>预览说明</Button>
                  <Button size="small" color="error" startIcon={<DeleteRoundedIcon />} onClick={() => void remove(selected)}>删除</Button>
                </Stack>
                <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: '1px solid var(--md-sys-color-outline-variant)' }}>
                  <Tab value="code" label="源码与配置" />
                  <Tab value="versions" label={`版本 ${versions.length}`} />
                </Tabs>

                {tab === 'code' && (
                  <Box sx={{ p: 2 }}>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.5, mb: 2 }}>
                      <TextField size="small" label="名称" value={manifest.name} onChange={(e) => setManifest({ ...manifest, name: e.target.value })} />
                      <TextField size="small" label="根标签" value={manifest.tag} onChange={(e) => setManifest({ ...manifest, tag: e.target.value || 'div' })} />
                      <FormControl size="small">
                        <InputLabel>默认尺寸</InputLabel>
                        <Select label="默认尺寸" value={manifest.defaultSize ?? 'medium'} onChange={(e) => setManifest({ ...manifest, defaultSize: e.target.value as WidgetManifest['defaultSize'] })}>
                          <MenuItem value="small">小</MenuItem>
                          <MenuItem value="medium">中</MenuItem>
                          <MenuItem value="large">大</MenuItem>
                        </Select>
                      </FormControl>
                    </Box>
                    <TextField label="描述" size="small" fullWidth value={manifest.description ?? ''} onChange={(e) => setManifest({ ...manifest, description: e.target.value })} sx={{ mb: 2 }} />
                    {scriptLoading ? <LinearProgress /> : (
                      <TextField
                        multiline
                        minRows={18}
                        fullWidth
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        slotProps={{ input: { sx: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13, lineHeight: 1.7 } } }}
                      />
                    )}
                    <Alert severity="info" sx={{ mt: 2 }}>
                      保存会创建草稿版本。新草稿的 SFC 预编译仍在 Vue 工具链中执行；此处可管理、发布已有预编译产物的版本。
                    </Alert>
                    <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                      <Button variant="contained" startIcon={<SaveRoundedIcon />} disabled={saving || !code.trim()} onClick={() => void save(false)}>{saving ? '保存中…' : '保存草稿'}</Button>
                      <Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => {
                        const blob = new Blob([code], { type: 'text/plain' })
                        const url = URL.createObjectURL(blob)
                        const a = document.createElement('a'); a.href = url; a.download = `${selected.slug}.widget`; a.click(); URL.revokeObjectURL(url)
                      }}>下载源码</Button>
                    </Stack>
                  </Box>
                )}

                {tab === 'versions' && (
                  <Box sx={{ p: 2 }}>
                    <Stack spacing={1}>
                      {versions.length === 0 && <Typography color="text.secondary">还没有版本记录。</Typography>}
                      {versions.map((v) => (
                        <Paper key={v.id} variant="outlined" sx={{ p: 1.75, borderRadius: 2.5 }}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                            <Typography sx={{ fontWeight: 650 }}>v{v.version}</Typography>
                            <Chip size="small" label={v.status} color={v.status === 'published' ? 'success' : 'default'} />
                            {v.has_compiled && <Chip size="small" label="已预编译" color="info" variant="outlined" />}
                            <Typography variant="caption" color="text.secondary">{(v.size / 1024).toFixed(1)} KB</Typography>
                            <Box sx={{ flex: 1 }} />
                            {v.status !== 'published' && (
                              <Button size="small" startIcon={<PublishRoundedIcon />} disabled={!v.has_compiled} onClick={() => void publish(v)}>发布</Button>
                            )}
                          </Stack>
                        </Paper>
                      ))}
                    </Stack>
                  </Box>
                )}
              </Paper>
            )}
          </Box>
        </Box>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 4 }}>
          组件发布后会进入社区目录，安装到导航首页需要用户手动确认权限。
        </Typography>
      </Container>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>新建组件</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField label="组件标识" placeholder="例如 my-clock" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} fullWidth helperText="小写字母、数字和连字符，创建后不可更改" />
            <TextField label="名称" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} fullWidth />
            <TextField label="描述" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} fullWidth multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>取消</Button>
          <Button variant="contained" onClick={() => void submitCreate()}>创建</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={2800} onClose={() => setToast('')} message={toast} />
    </AppShell>
  )
}
