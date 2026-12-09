import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import LockRoundedIcon from '@mui/icons-material/LockRounded'
import LockOpenRoundedIcon from '@mui/icons-material/LockOpenRounded'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded'
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import StarBorderRoundedIcon from '@mui/icons-material/StarBorderRounded'
import RestoreFromTrashRoundedIcon from '@mui/icons-material/RestoreFromTrashRounded'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import UploadRoundedIcon from '@mui/icons-material/UploadRounded'
import KeyRoundedIcon from '@mui/icons-material/KeyRounded'
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded'
import { AppShell } from '@/components/AppShell'
import * as VC from '@/core/services/safekeep/crypto'
import * as vault from '@/core/services/safekeep/vault'
import { browserStorage, getAccount, getPrefs, setPrefs, wipeAll } from '@/core/services/safekeep/storage'
import type { Account, GeneratedPassword, PlainItem, PlainItems, Prefs } from '@/core/services/safekeep/types'

const store = browserStorage()
const TYPE_LABEL: Record<PlainItem['type'], string> = { login: '登录', note: '笔记', card: '银行卡', apikey: 'API 密钥' }

function emptyItem(): PlainItem {
  return vault.newPlain()
}

/** 锦囊本地保险库：零知识加密，所有条目仅在解锁后内存中解密。 */
export function SafeKeepPage() {
  const [screen, setScreen] = useState<'welcome' | 'recovery' | 'locked' | 'vault'>('welcome')
  const [account, setAccount] = useState<Account | null>(null)
  const [vk, setVk] = useState<Uint8Array | null>(null)
  const [items, setItems] = useState<PlainItems>({})
  const [pending, setPending] = useState<vault.PendingVault | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [recoveryInput, setRecoveryInput] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [view, setView] = useState('all')
  const [filter, setFilter] = useState('')
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [editor, setEditor] = useState<PlainItem | null>(null)
  const [prefs, setPrefsState] = useState<Prefs>({ lockMode: 'leave', idleMs: 300000, clipSec: 15 })
  const [showSettings, setShowSettings] = useState(false)
  const [backupText, setBackupText] = useState('')
  const [importText, setImportText] = useState('')
  const [showBackup, setShowBackup] = useState(false)

  useEffect(() => {
    const a = getAccount(store)
    setAccount(a)
    setScreen(a ? 'locked' : 'welcome')
    const p = getPrefs(store)
    setPrefsState({ lockMode: p.lockMode ?? 'leave', idleMs: p.idleMs ?? 300000, clipSec: p.clipSec ?? 15 })
  }, [])

  // 离开页面即锁定
  useEffect(() => {
    if (!vk) return
    const onVisibility = () => {
      if (document.hidden && (prefs.lockMode === 'leave' || prefs.lockMode === 'both')) {
        lock('已切到后台，保险库自动锁定')
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [vk, prefs.lockMode])

  function lock(reason?: string) {
    setVk(null)
    setItems({})
    setRevealed({})
    setScreen('locked')
    if (reason) setToast(reason)
  }

  async function create() {
    if (password.length < 10) { setError('主密码至少 10 位，建议用一句长口令'); return }
    if (password !== confirm) { setError('两次输入不一致'); return }
    setBusy(true)
    setError('')
    try {
      const made = await vault.createVault(password)
      setPending(made)
      setScreen('recovery')
    } catch (e) {
      setError('创建失败：' + (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function confirmRecovery() {
    if (!pending) return
    if (VC.normCode(recoveryInput) !== VC.normCode(pending.recoveryCode)) {
      setError('恢复码不匹配，请逐组核对')
      return
    }
    const a = vault.commitVault(store, pending)
    setAccount(a)
    setVk(pending.vk)
    setItems({})
    setScreen('vault')
    setPending(null)
    setPassword('')
    setConfirm('')
    setRecoveryInput('')
    setError('')
    setToast('保险库已创建，现在可以添加第一条密码')
  }

  async function unlock() {
    setBusy(true)
    setError('')
    try {
      const r = await vault.unlock(store, useRecovery ? recoveryInput : password, useRecovery)
      setVk(r.vk)
      setAccount(r.account)
      setItems(r.plain)
      setScreen('vault')
      setPassword('')
      setRecoveryInput('')
      setToast(`已解锁 ${Object.keys(r.plain).length} 条条目${r.broken.length ? `，${r.broken.length} 条损坏已跳过` : ''}`)
    } catch {
      setError(`${useRecovery ? '恢复码' : '主密码'}不正确。连续失败会增加等待时间。`)
    } finally {
      setBusy(false)
    }
  }

  async function saveItem(item: PlainItem) {
    if (!vk) return
    setBusy(true)
    try {
      await vault.saveItem(store, vk, item)
      const all = await vault.decryptAll(store, vk)
      setItems(all.plain)
      setEditor(null)
      setToast('已加密保存到本地')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function removeItem(item: PlainItem, purge: boolean) {
    if (!vk) return
    await vault.deleteItem(store, vk, items, item.id, purge)
    const all = await vault.decryptAll(store, vk)
    setItems(all.plain)
    setToast(purge ? '已彻底删除' : '已移入回收站')
  }

  async function restoreItem(item: PlainItem) {
    if (!vk) return
    await vault.restoreItem(store, vk, items, item.id)
    const all = await vault.decryptAll(store, vk)
    setItems(all.plain)
    setToast('已恢复条目')
  }

  async function toggleFav(item: PlainItem) {
    await saveItem({ ...item, favorite: !item.favorite, updatedAt: Date.now() })
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setToast(`已复制，${prefs.clipSec} 秒后清空剪贴板`)
      window.setTimeout(async () => {
        try {
          if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText('')
        } catch { /* 忽略权限 */ }
      }, prefs.clipSec * 1000)
    } catch {
      setToast('当前环境无法访问剪贴板，请手动复制')
    }
  }

  function exportBackup() {
    if (!account) return
    const a = vault.markBackedUp(store, account)
    setAccount(a)
    const text = vault.buildBackupText(store, a)
    setBackupText(text)
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const el = document.createElement('a')
    el.href = url
    el.download = `safekeep-backup-${new Date().toISOString().slice(0, 10)}.json`
    el.click()
    URL.revokeObjectURL(url)
    setToast('已导出加密备份')
  }

  function importBackup(force = false) {
    try {
      const a = vault.applyBackup(store, importText, force)
      setAccount(a)
      setVk(null)
      setItems({})
      setScreen('locked')
      setShowBackup(false)
      setToast('备份已导入，请用对应主密码解锁')
    } catch (e) {
      if ((e as Error).message === 'CONFIRM_OVERWRITE') {
        if (window.confirm('本机已有保险库，导入将覆盖它。确定继续？')) importBackup(true)
        return
      }
      setError((e as Error).message)
    }
  }

  function wipe() {
    if (!window.confirm('彻底清空本机保险库？所有密文将不可恢复，请确认已经备份。')) return
    wipeAll(store)
    setAccount(null)
    setVk(null)
    setItems({})
    setScreen('welcome')
    setToast('本机密文已清空')
  }

  const health = useMemo(() => VC.health(Object.values(items)), [items])
  const list = useMemo(() => vault.filterItems(items, { view, tag: '', filter }), [items, view, filter])
  const counts = useMemo(() => vault.viewCounts(items), [items])

  return (
    <AppShell title="锦囊 SafeKeep">
      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pb: 10 }}>
        {screen === 'welcome' && (
          <Paper sx={{ maxWidth: 520, mx: 'auto', mt: { xs: 4, md: 8 }, p: { xs: 3, sm: 5 }, borderRadius: 5 }}>
            <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center' }}>
              <Box sx={{ width: 56, height: 56, borderRadius: 3, display: 'grid', placeItems: 'center', bgcolor: 'var(--md-sys-color-primary-container)', color: 'var(--md-sys-color-on-primary-container)' }}>
                <LockRoundedIcon />
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 700 }}>锦囊</Typography>
              <Typography color="text.secondary" sx={{ maxWidth: 400 }}>
                一个只属于你的本地密码库。主密码与数据都不上传，忘记主密码时只能用恢复码找回。
              </Typography>
            </Stack>
            <Stack spacing={2} sx={{ mt: 4 }}>
              <TextField label="设置主密码" type="password" value={password} onChange={(e) => setPassword(e.target.value)} helperText="至少 10 位，建议使用一句只有你记得的长口令" fullWidth />
              <TextField label="再次输入" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} fullWidth />
              {error && <Alert severity="error">{error}</Alert>}
              <Button variant="contained" size="large" onClick={() => void create()} disabled={busy}>{busy ? '正在加密…' : '创建保险库'}</Button>
              <Divider />
              <Button component="label" variant="text" startIcon={<UploadRoundedIcon />}>
                从加密备份恢复
                <Box component="input" type="file" accept=".json,application/json" hidden onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setImportText(await file.text())
                  setShowBackup(true)
                }} />
              </Button>
            </Stack>
          </Paper>
        )}

        {screen === 'recovery' && pending && (
          <Paper sx={{ maxWidth: 560, mx: 'auto', mt: { xs: 4, md: 8 }, p: { xs: 3, sm: 5 }, borderRadius: 5 }}>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>抄下这张恢复码</Typography>
            <Typography color="text.secondary" sx={{ mt: 1 }}>这是忘记主密码时唯一的找回方式。离开此页后将不再完整显示。</Typography>
            <Paper variant="outlined" sx={{ p: 2.5, my: 3, textAlign: 'center', fontFamily: 'monospace', fontSize: 18, letterSpacing: 1, userSelect: 'all' }}>
              {pending.recoveryCode}
            </Paper>
            <Button size="small" startIcon={<ContentCopyRoundedIcon />} onClick={() => void copy(pending.recoveryCode)}>复制恢复码</Button>
            <Divider sx={{ my: 3 }} />
            <TextField label="重新输入恢复码以确认" value={recoveryInput} onChange={(e) => setRecoveryInput(e.target.value)} fullWidth placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" />
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
            <Stack direction="row" spacing={1.5} sx={{ mt: 3 }}>
              <Button onClick={() => { setPending(null); setScreen('welcome') }}>返回</Button>
              <Button variant="contained" onClick={confirmRecovery} sx={{ flex: 1 }}>我已抄好，创建保险库</Button>
            </Stack>
          </Paper>
        )}

        {screen === 'locked' && (
          <Paper sx={{ maxWidth: 440, mx: 'auto', mt: { xs: 4, md: 8 }, p: { xs: 3, sm: 4 }, borderRadius: 5 }}>
            <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center' }}>
              <LockRoundedIcon sx={{ fontSize: 40, color: 'primary.main' }} />
              <Typography variant="h5" sx={{ fontWeight: 700 }}>保险库已锁定</Typography>
              <Typography variant="body2" color="text.secondary">输入{useRecovery ? '恢复码' : '主密码'}解锁本机密文。</Typography>
            </Stack>
            <Stack spacing={2} sx={{ mt: 3 }}>
              <TextField
                label={useRecovery ? '恢复码' : '主密码'}
                type={useRecovery ? 'text' : 'password'}
                autoFocus
                value={useRecovery ? recoveryInput : password}
                onChange={(e) => useRecovery ? setRecoveryInput(e.target.value) : setPassword(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void unlock() }}
                fullWidth
              />
              {error && <Alert severity="error">{error}</Alert>}
              <Button variant="contained" size="large" startIcon={<LockOpenRoundedIcon />} onClick={() => void unlock()} disabled={busy}>{busy ? '正在解密…' : '解锁'}</Button>
              <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
                <Button size="small" onClick={() => { setUseRecovery((v) => !v); setError('') }}>{useRecovery ? '改用主密码' : '使用恢复码'}</Button>
                <Button size="small" color="error" onClick={wipe}>忘记全部密码？清空本机</Button>
              </Stack>
              <Button size="small" startIcon={<UploadRoundedIcon />} component="label">
                从备份恢复
                <Box component="input" type="file" accept=".json,application/json" hidden onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setImportText(await file.text())
                  setShowBackup(true)
                }} />
              </Button>
            </Stack>
          </Paper>
        )}

        {screen === 'vault' && vk && (
          <>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ pt: { xs: 3, md: 6 }, pb: 3, justifyContent: 'space-between' }}>
              <Box>
                <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.5rem', md: '2rem' } }}>我的锦囊</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  共 {counts.all} 条 · 安全评分 {health.score} / 100
                </Typography>
              </Box>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEditor(emptyItem())}>新增条目</Button>
                <Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={exportBackup}>备份</Button>
                <Button variant="outlined" startIcon={<SecurityRoundedIcon />} onClick={() => setShowSettings(true)}>偏好</Button>
                <Button variant="outlined" startIcon={<LockRoundedIcon />} onClick={() => lock()}>锁定</Button>
              </Stack>
            </Stack>

            {(health.weak > 0 || health.reused > 0 || !account?.lastBackupAt) && (
              <Alert severity="info" sx={{ mb: 2 }}>
                {health.weak > 0 && `${health.weak} 条密码短于 12 位；`}
                {health.reused > 0 && `${health.reused} 条密码重复；`}
                {!account?.lastBackupAt && '尚未导出过备份，建议立即备份。'}
              </Alert>
            )}

            <Paper sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 4 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
                <Tabs value={view} onChange={(_, v) => setView(v)} variant="scrollable" sx={{ flex: 1 }}>
                  <Tab value="all" label={`全部 ${counts.all}`} />
                  <Tab value="fav" label={`收藏 ${counts.fav}`} />
                  {Object.entries(TYPE_LABEL).map(([key, name]) => <Tab key={key} value={`type:${key}`} label={name} />)}
                  <Tab value="trash" label={`回收站 ${counts.trash}`} />
                </Tabs>
                <TextField size="small" placeholder="搜索标题、账号或备注" value={filter} onChange={(e) => setFilter(e.target.value)} sx={{ width: { xs: '100%', sm: 240 } }} />
              </Stack>

              {list.length === 0 ? (
                <Box sx={{ textAlign: 'center', py: 8 }}>
                  <KeyRoundedIcon sx={{ fontSize: 42, color: 'text.disabled' }} />
                  <Typography sx={{ mt: 1.5, fontWeight: 600 }}>这里还没有条目</Typography>
                  <Typography variant="body2" color="text.secondary">点击「新增条目」，把第一个账号收进锦囊。</Typography>
                </Box>
              ) : (
                <Stack spacing={1}>
                  {list.map((item) => (
                    <Card key={item.id} variant="outlined" sx={{ p: 2, borderRadius: 3 }}>
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                            <Typography sx={{ fontWeight: 650 }} noWrap>{item.title || '未命名条目'}</Typography>
                            <Chip size="small" label={TYPE_LABEL[item.type]} />
                            {item._deleted && <Chip size="small" color="warning" label="回收站" />}
                          </Stack>
                         

{item.fields.username && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }} noWrap>{item.fields.username}</Typography>}
                          {item.fields.password && (
                            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.5 }}>
                              <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                                {revealed[item.id] ? item.fields.password : '••••••••••••'}
                              </Typography>
                              <IconButton size="small" aria-label="显示或隐藏密码" onClick={() => setRevealed({ ...revealed, [item.id]: !revealed[item.id] })}>
                                {revealed[item.id] ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
                              </IconButton>
                              <IconButton size="small" aria-label="复制密码" onClick={() => void copy(item.fields.password ?? '')}>
                                <ContentCopyRoundedIcon fontSize="small" />
                              </IconButton>
                            </Stack>
                          )}
                          {item.urls.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }} noWrap>{item.urls[0]}</Typography>}
                        </Box>
                        <Stack direction="row" spacing={0.25} sx={{ flexWrap: 'wrap' }}>
                          {!item._deleted && (
                            <>
                              <IconButton size="small" aria-label="编辑" onClick={() => setEditor(JSON.parse(JSON.stringify(item)) as PlainItem)}><EditRoundedIconSafe /></IconButton>
                              <IconButton size="small" aria-label={item.favorite ? '取消收藏' : '收藏'} onClick={() => void toggleFav(item)}>
                                {item.favorite ? <StarRoundedIcon fontSize="small" color="warning" /> : <StarBorderRoundedIcon fontSize="small" />}
                              </IconButton>
                              <IconButton size="small" aria-label="移入回收站" onClick={() => void removeItem(item, false)}><DeleteRoundedIcon fontSize="small" /></IconButton>
                            </>
                          )}
                          {item._deleted && (
                            <>
                              <IconButton size="small" aria-label="恢复" onClick={() => void restoreItem(item)}><RestoreFromTrashRoundedIcon fontSize="small" /></IconButton>
                              <IconButton size="small" aria-label="彻底删除" color="error" onClick={() => { if (window.confirm('彻底删除后不可恢复，确定？')) void removeItem(item, true) }}><DeleteRoundedIcon fontSize="small" /></IconButton>
                            </>
                          )}
                        </Stack>
                      </Stack>
                    </Card>
                  ))}
                </Stack>
              )}
            </Paper>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
              密文保存在本机 localStorage，服务端不会收到明文。锁定后内存中的明文与密钥立即清空。
            </Typography>
          </>
        )}
      </Container>

      <ItemEditorDialog
        item={editor}
        onClose={() => setEditor(null)}
        onSave={(item) => void saveItem(item)}
        onGenerate={() => VC.genPassword({ length: 20 })}
      />

      <Dialog open={showSettings} onClose={() => setShowSettings(false)} fullWidth maxWidth="xs">
        <DialogTitle>锁定与隐私偏好</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField select label="自动锁定" value={prefs.lockMode} onChange={(e) => {
              const next = { ...prefs, lockMode: e.target.value as Prefs['lockMode'] }
              setPrefsState(next); setPrefs(store, next)
            }}>
              <MenuItem value="leave">离开页面即锁定</MenuItem>
              <MenuItem value="idle">空闲超时锁定</MenuItem>
              <MenuItem value="both">两者都启用</MenuItem>
            </TextField>
            <TextField label="剪贴板清除秒数" type="number" value={prefs.clipSec} onChange={(e) => {
              const next = { ...prefs, clipSec: Math.max(5, Number(e.target.value) || 15) }
              setPrefsState(next); setPrefs(store, next)
            }} />
            <Divider />
            <Button color="error" onClick={wipe}>清空本机保险库</Button>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setShowSettings(false)}>完成</Button></DialogActions>
      </Dialog>

      <Dialog open={showBackup} onClose={() => setShowBackup(false)} fullWidth maxWidth="sm">
        <DialogTitle>从加密备份恢复</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>导入后会锁定当前保险库，请用该备份对应的主密码解锁。</Typography>
          <Typography variant="caption" sx={{ wordBreak: 'break-all', display: 'block', maxHeight: 160, overflow: 'auto' }}>{importText.slice(0, 200)}…</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowBackup(false)}>取消</Button>
          <Button variant="contained" onClick={() => importBackup()}>确认导入</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!backupText} onClose={() => setBackupText('')}>
        <DialogTitle>备份已导出</DialogTitle>
        <DialogContent><Typography variant="body2">文件已保存到下载目录。它是加密数据，仍需要主密码才能解密。</Typography></DialogContent>
        <DialogActions><Button onClick={() => setBackupText('')}>知道了</Button></DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast('')} message={toast} />
      <Snackbar open={!!error && screen === 'vault'} autoHideDuration={5000} onClose={() => setError('')} message={error} />
    </AppShell>
  )
}

function EditRoundedIconSafe() {
  return <Box component="span" sx={{ fontSize: 18, lineHeight: 1 }}>✎</Box>
}

function ItemEditorDialog({ item, onClose, onSave, onGenerate }: {
  item: PlainItem | null
  onClose: () => void
  onSave: (item: PlainItem) => void
  onGenerate: () => GeneratedPassword
}) {
  const [draft, setDraft] = useState<PlainItem | null>(item)

  useEffect(() => setDraft(item ? JSON.parse(JSON.stringify(item)) : null), [item])

  if (!draft) return null
  const setField = (key: string, value: string) => setDraft({ ...draft, fields: { ...draft.fields, [key]: value } })

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{draft.title ? '编辑条目' : '新增条目'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField select label="类型" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as PlainItem['type'] })} sx={{ width: { xs: '100%', sm: 150 } }}>
              {Object.entries(TYPE_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
            </TextField>
            <TextField label="标题" required fullWidth value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} autoFocus />
          </Stack>
          {(draft.type === 'login' || draft.type === 'card' || draft.type === 'apikey') && (
            <TextField label={draft.type === 'apikey' ? '账号 / 标识' : '用户名'} fullWidth value={draft.fields.username ?? ''} onChange={(e) => setField('username', e.target.value)} />
          )}
          {draft.type !== 'note' && (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField
                label={draft.type === 'apikey' ? '密钥' : '密码'}
                fullWidth
                value={draft.fields.password ?? ''}
                onChange={(e) => setField('password', e.target.value)}
              />
              <Button variant="outlined" onClick={() => setField('password', onGenerate().value)}>生成</Button>
            </Stack>
          )}
          {draft.type !== 'note' && <TextField label="网址（可选）" fullWidth value={draft.urls[0] ?? ''} onChange={(e) => setDraft({ ...draft, urls: e.target.value ? [e.target.value] : [] })} />}
          <TextField label="备注" fullWidth multiline minRows={2} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          <TextField label="标签（逗号分隔）" fullWidth value={draft.tags.join(', ')} onChange={(e) => setDraft({ ...draft, tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>取消</Button>
        <Button variant="contained" disabled={!draft.title.trim()} onClick={() => {
          onSave({ ...draft, title: draft.title.trim(), updatedAt: Date.now() })
        }}>保存</Button>
      </DialogActions>
    </Dialog>
  )
}
