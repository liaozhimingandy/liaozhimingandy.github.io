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
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded'
import EditRoundedIcon from '@mui/icons-material/EditRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import { AppShell } from '@/components/AppShell'
import { adminApi, type AppForm } from '@/core/services/portal/adminApi'
import { PortalApiError, type PortalApp, type PortalCategory } from '@/core/services/portal/api'
import { displayUser, isAuthenticated, signIn, signOut } from '@/core/services/auth/logto'

const EMPTY_FORM: AppForm = {
  code: '', name: '', subtitle: '', description: '', detail: '',
  icon_url: '', cover_url: '', launch_url: '', app_type: 'application',
  open_mode: 'new_tab', status: 'draft', visibility: 'public',
  auth_required: false, is_featured: false, show_on_home: false, is_new: false, is_offline_soon: false,
  sort_order: 0, categories: [],
}

const TYPE_LABEL: Record<string, string> = { application: '应用', tool: '工具', game: '游戏', service: '服务' }
const STATUS_LABEL: Record<string, string> = { draft: '草稿', published: '已发布', disabled: '已停用' }

export function AdminAppsPage() {
  const [tab, setTab] = useState('apps')
  const [apps, setApps] = useState<PortalApp[]>([])
  const [categories, setCategories] = useState<PortalCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [keyword, setKeyword] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<AppForm>(EMPTY_FORM)
  const [dialog, setDialog] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PortalApp | null>(null)
  const [catForm, setCatForm] = useState({ code: '', name: '', sort_order: 0 })
  const [authed, setAuthed] = useState(false)
  const [userLabel, setUserLabel] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [appRes, catRes] = await Promise.all([adminApi.listApps(), adminApi.listCategories()])
      setApps(appRes.items)
      setCategories(catRes.items)
    } catch (e) {
      setError(
        e instanceof PortalApiError
          ? e.status === 403
            ? '当前账号没有管理员权限（需在后端配置 PORTAL_ADMIN_SUBS）'
            : e.message
          : '加载管理数据失败',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    void isAuthenticated().then(async (value) => {
      setAuthed(value)
      if (value) {
        const user = await displayUser().catch(() => null)
        setUserLabel(user?.name || user?.email || '')
      }
    })
  }, [])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return q ? apps.filter((a) => `${a.name} ${a.code} ${a.subtitle}`.toLowerCase().includes(q)) : apps
  }, [apps, keyword])

  function openCreate() {
    setEditingId(null)
    setForm({ ...EMPTY_FORM })
    setDialog(true)
  }

  function openEdit(app: PortalApp) {
    setEditingId(app.id)
    setForm({
      code: app.code, name: app.name, subtitle: app.subtitle, description: app.description,
      detail: app.detail, icon_url: app.icon_url, cover_url: app.cover_url, launch_url: app.launch_url,
      app_type: app.app_type, open_mode: app.open_mode, status: app.status, visibility: app.visibility,
      auth_required: app.auth_required, is_featured: app.is_featured, show_on_home: app.show_on_home,
      is_new: app.is_new, is_offline_soon: app.is_offline_soon, sort_order: app.sort_order,
      categories: [...app.categories],
    })
    setDialog(true)
  }

  async function save() {
    if (!form.name.trim()) {
      setError('请填写应用名称')
      return
    }
    try {
      if (editingId) await adminApi.updateApp(editingId, form)
      else await adminApi.createApp(form)
      setDialog(false)
      await load()
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '保存失败')
    }
  }

  async function remove() {
    if (!deleteTarget) return
    try {
      await adminApi.deleteApp(deleteTarget.id)
      setDeleteTarget(null)
      await load()
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '删除失败')
    }
  }

  async function status(app: PortalApp, action: 'publish' | 'disable') {
    try {
      await (action === 'publish' ? adminApi.publish(app.id) : adminApi.disable(app.id))
      await load()
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '操作失败')
    }
  }

  async function toggleHome(app: PortalApp, key: 'show_on_home' | 'is_featured') {
    try {
      await adminApi.updateApp(app.id, { [key]: !app[key] })
      await load()
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '操作失败')
    }
  }

  async function addCategory() {
    if (!catForm.code.trim() || !catForm.name.trim()) {
      setError('请填写分类编码和名称')
      return
    }
    try {
      await adminApi.createCategory(catForm)
      setCatForm({ code: '', name: '', sort_order: 0 })
      await load()
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '新增分类失败')
    }
  }

  return (
    <AppShell
      title="应用后台"
      authenticated={authed}
      userLabel={userLabel}
      canManage
      onLogin={() => void signIn()}
      onLogout={() => void signOut()}
    >
      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pb: 10 }}>
        <Box sx={{ pt: { xs: 4, md: 7 }, pb: 3 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.6rem', md: '2rem' } }}>
                应用中心管理
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                维护应用目录、分类与首页推荐，所有修改立即反映到用户端。
              </Typography>
            </Box>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openCreate} sx={{ alignSelf: 'flex-start', borderRadius: 999 }}>
              新增应用
            </Button>
          </Stack>
        </Box>

        {error && (
          <Alert severity="warning" onClose={() => setError('')} sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Paper sx={{ borderRadius: 4, overflow: 'hidden' }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: '1px solid var(--md-sys-color-outline-variant)' }}>
            <Tab value="apps" label={`应用列表 ${apps.length}`} />
            <Tab value="categories" label={`分类管理 ${categories.length}`} />
            <Tab value="home" label="首页推荐" />
          </Tabs>

          {tab === 'apps' && (
            <Box sx={{ p: { xs: 2, sm: 3 } }}>
              <TextField
                size="small"
                placeholder="搜索名称或编码"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                sx={{ width: { xs: '100%', sm: 300 }, mb: 2 }}
              />
              <Stack spacing={1.25}>
                {loading ? (
                  <Typography color="text.secondary">正在加载…</Typography>
                ) : filtered.length === 0 ? (
                  <Typography color="text.secondary">没有匹配的应用。</Typography>
                ) : (
                  filtered.map((app) => (
                    <Paper key={app.id} variant="outlined" sx={{ p: 2, borderRadius: 3 }}>
                      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' } }}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                            <Typography sx={{ fontWeight: 650 }}>{app.name}</Typography>
                            <Chip size="small" label={STATUS_LABEL[app.status]} color={app.status === 'published' ? 'success' : app.status === 'draft' ? 'warning' : 'default'} />
                            {app.is_new && <Chip size="small" label="新" color="success" variant="outlined" />}
                            {app.is_offline_soon && <Chip size="small" label="即将下线" color="warning" variant="outlined" />}
                          </Stack>
                          <Typography variant="caption" color="text.secondary">
                            {app.code} · {TYPE_LABEL[app.app_type]} · 排序 {app.sort_order} · {app.categories.join(' / ') || '未分类'}
                          </Typography>
                        </Box>
                        <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                          <IconButton size="small" aria-label="首页展示" onClick={() => void toggleHome(app, 'show_on_home')}>
                            <StarRoundedIcon fontSize="small" color={app.show_on_home ? 'warning' : 'disabled'} />
                          </IconButton>
                          <Button size="small" onClick={() => openEdit(app)} startIcon={<EditRoundedIcon />}>编辑</Button>
                          {app.status !== 'published' ? (
                            <Button size="small" color="success" onClick={() => void status(app, 'publish')}>发布</Button>
                          ) : (
                            <Button size="small" color="warning" onClick={() => void status(app, 'disable')}>下架</Button>
                          )}
                          <IconButton size="small" color="error" aria-label="删除应用" onClick={() => setDeleteTarget(app)}>
                            <DeleteRoundedIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                      </Stack>
                    </Paper>
                  ))
                )}
              </Stack>
            </Box>
          )}

          {tab === 'categories' && (
            <Box sx={{ p: { xs: 2, sm: 3 } }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mb: 3 }}>
                <TextField size="small" label="编码" value={catForm.code} onChange={(e) => setCatForm({ ...catForm, code: e.target.value })} />
                <TextField size="small" label="名称" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} />
                <TextField size="small" type="number" label="排序" value={catForm.sort_order} onChange={(e) => setCatForm({ ...catForm, sort_order: Number(e.target.value) })} sx={{ width: 110 }} />
                <Button variant="outlined" onClick={() => void addCategory()} startIcon={<AddRoundedIcon />}>新增分类</Button>
              </Stack>
              <Stack spacing={1}>
                {categories.map((cat) => (
                  <Paper key={cat.id} variant="outlined" sx={{ p: 1.75, borderRadius: 3 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography sx={{ fontWeight: 600 }}>{cat.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{cat.code}</Typography>
                      <Chip size="small" label={cat.status === 'enabled' ? '启用' : '停用'} color={cat.status === 'enabled' ? 'success' : 'default'} />
                      <Box sx={{ flex: 1 }} />
                      <Button size="small" onClick={() => void adminApi.updateCategory(cat.id, { status: cat.status === 'enabled' ? 'disabled' : 'enabled' }).then(load)}>
                        {cat.status === 'enabled' ? '停用' : '启用'}
                      </Button>
                      <IconButton size="small" color="error" aria-label="删除分类" onClick={() => void adminApi.deleteCategory(cat.id).then(load)}>
                        <DeleteRoundedIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            </Box>
          )}

          {tab === 'home' && (
            <Box sx={{ p: { xs: 2, sm: 3 } }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                首页展示与推荐会影响门户欢迎页。修改会即时保存。
              </Typography>
              <Stack spacing={1}>
                {apps.map((app) => (
                  <Paper key={app.id} variant="outlined" sx={{ px: 2, py: 1, borderRadius: 3 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography sx={{ flex: 1, fontWeight: 550 }} noWrap>{app.name}</Typography>
                      <FormControlLabel
                        control={<Switch checked={app.show_on_home} onChange={() => void toggleHome(app, 'show_on_home')} />}
                        label="首页展示"
                      />
                      <FormControlLabel
                        control={<Switch checked={app.is_featured} onChange={() => void toggleHome(app, 'is_featured')} />}
                        label="推荐"
                      />
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            </Box>
          )}
        </Paper>
      </Container>

      <Dialog open={dialog} onClose={() => setDialog(false)} fullWidth maxWidth="md">
        <DialogTitle>{editingId ? '编辑应用' : '新增应用'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <TextField label="名称" required fullWidth value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <TextField label="编码" fullWidth value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Stack>
            <TextField label="副标题" fullWidth value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
            <TextField label="简介" fullWidth multiline minRows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <TextField label="图标 URL" fullWidth value={form.icon_url} onChange={(e) => setForm({ ...form, icon_url: e.target.value })} />
              <TextField label="启动 URL" fullWidth value={form.launch_url} onChange={(e) => setForm({ ...form, launch_url: e.target.value })} />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <TextField select label="类型" fullWidth value={form.app_type} onChange={(e) => setForm({ ...form, app_type: e.target.value })}>
                {Object.entries(TYPE_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              <TextField select label="状态" fullWidth value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {Object.entries(STATUS_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              <TextField select label="打开方式" fullWidth value={form.open_mode} onChange={(e) => setForm({ ...form, open_mode: e.target.value })}>
                <MenuItem value="new_tab">新标签页</MenuItem>
                <MenuItem value="same_tab">当前页</MenuItem>
              </TextField>
            </Stack>
            <TextField label="排序" type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} sx={{ width: 140 }} />
            <Divider />
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
              {[
                ['auth_required', '需登录'],
                ['show_on_home', '首页展示'],
                ['is_featured', '推荐'],
                ['is_new', '新品'],
                ['is_offline_soon', '即将下线'],
              ].map(([key, label]) => (
                <FormControlLabel
                  key={key}
                  control={
                    <Switch
                      checked={Boolean(form[key as keyof AppForm])}
                      onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                    />
                  }
                  label={label}
                />
              ))}
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(false)}>取消</Button>
          <Button variant="contained" onClick={() => void save()}>保存</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>确认删除</DialogTitle>
        <DialogContent>
          <Typography>确定删除「{deleteTarget?.name}」吗？该应用的收藏与访问记录将一并删除，不可恢复。</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>取消</Button>
          <Button color="error" variant="contained" onClick={() => void remove()}>删除</Button>
        </DialogActions>
      </Dialog>
    </AppShell>
  )
}
