import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import LockRoundedIcon from '@mui/icons-material/LockRounded'
import LockOpenRoundedIcon from '@mui/icons-material/LockOpenRounded'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded'
import EditRoundedIcon from '@mui/icons-material/EditRounded'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import StarBorderRoundedIcon from '@mui/icons-material/StarBorderRounded'
import RestoreFromTrashRoundedIcon from '@mui/icons-material/RestoreFromTrashRounded'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import UploadRoundedIcon from '@mui/icons-material/UploadRounded'
import KeyRoundedIcon from '@mui/icons-material/KeyRounded'
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded'
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded'
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded'
import FolderSpecialRoundedIcon from '@mui/icons-material/FolderSpecialRounded'
import StorageRoundedIcon from '@mui/icons-material/StorageRounded'
import CloudSyncRoundedIcon from '@mui/icons-material/CloudSyncRounded'
import CloudDownloadRoundedIcon from '@mui/icons-material/CloudDownloadRounded'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import * as VC from '@/core/services/safekeep/crypto'
import * as vault from '@/core/services/safekeep/vault'
import { useCloudSync } from '@/core/services/safekeep/useCloudSync'
import { browserStorage, curRev, getAccount, getItems, getPrefs, rawSnapshot, setPrefs, wipeAll } from '@/core/services/safekeep/storage'
import type { Account, GeneratedPassword, PlainItem, PlainItems, Prefs } from '@/core/services/safekeep/types'
import { ColorModeContext } from '@/theme/ThemeProvider'
import '@/styles/safekeep.css'

const store = browserStorage()
const TYPE_LABEL: Record<PlainItem['type'], string> = { login: '登录', note: '笔记', card: '银行卡', apikey: 'API 密钥' }

function emptyItem(): PlainItem {
  return vault.newPlain()
}

function downloadBackup(name: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** 锦囊本地保险库：零知识加密，所有条目仅在解锁后内存中解密。 */
export function SafeKeepPage() {
  const colorMode = useContext(ColorModeContext)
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
  const [tag, setTag] = useState('')
  const [filter, setFilter] = useState('')
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [editor, setEditor] = useState<PlainItem | null>(null)
  const [prefs, setPrefsState] = useState<Prefs>({ lockMode: 'leave', idleMs: 300000, clipSec: 15 })
  const [showSettings, setShowSettings] = useState(false)
  const [showBackup, setShowBackup] = useState(false)
  const [importText, setImportText] = useState('')
  const [generatorOpen, setGeneratorOpen] = useState(false)
  const [generated, setGenerated] = useState<GeneratedPassword | null>(null)
  const [healthOpen, setHealthOpen] = useState(false)
  const [storageOpen, setStorageOpen] = useState(false)
  const [cloudOpen, setCloudOpen] = useState(false)

  useEffect(() => {
    if (colorMode?.mode === 'dark') colorMode.setMode('light')
    // 锦囊属于 tools 浅色工具站，与 Vue 原站一致，固定亮色。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const a = getAccount(store)
    setAccount(a)
    setScreen(a ? 'locked' : 'welcome')
    const p = getPrefs(store)
    setPrefsState({ lockMode: p.lockMode ?? 'leave', idleMs: p.idleMs ?? 300000, clipSec: p.clipSec ?? 15 })
  }, [])

  // 离开页面即锁定（偏好为 leave / both）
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

  // 空闲超时锁定（偏好为 idle / both）；解锁后重新计时
  useEffect(() => {
    if (!vk || (prefs.lockMode !== 'idle' && prefs.lockMode !== 'both')) return
    let timer = 0
    const arm = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => lock('长时间未操作，保险库自动锁定'), Math.max(60000, prefs.idleMs))
    }
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    events.forEach((event) => window.addEventListener(event, arm, { passive: true }))
    arm()
    return () => {
      window.clearTimeout(timer)
      events.forEach((event) => window.removeEventListener(event, arm))
    }
  }, [vk, prefs.lockMode, prefs.idleMs])

  function lock(reason?: string) {
    setVk(null)
    setItems({})
    setRevealed({})
    setScreen('locked')
    if (reason) setToast(reason)
  }

  // 密钥放 ref：云同步回调里要能拿到当前密钥解密远端合并进来的密文
  const vkRef = useRef<Uint8Array | null>(null)
  useEffect(() => { vkRef.current = vk }, [vk])

  /** 从本地存储重读明文条目（本地保存后、以及远端合并落地后都走这里） */
  const refreshItems = useCallback(async () => {
    const key = vkRef.current
    if (!key) return
    const all = await vault.decryptAll(store, key)
    setItems(all.plain)
  }, [])

  /** 云端保险库与本机不同 / 首次从云端恢复：清空内存明文并回到锁定态 */
  const handleNeedUnlock = useCallback((message: string) => {
    setVk(null)
    setItems({})
    setRevealed({})
    setScreen('locked')
    setToast(message)
  }, [])

  /** 云端同步：登录后自动跟随（30s 轮询 + 切回前台立即拉 + 本地改动 3s 内上传） */
  const cloud = useCloudSync({
    store,
    enabled: screen === 'vault',
    onRemoteApplied: () => { void refreshItems() },
    onNeedUnlock: handleNeedUnlock,
  })

  async function create() {
    if (password.length < 10) { setError('主密码至少 10 位，建议用一句长口令'); return }
    if (password !== confirm) { setError('两次输入不一致'); return }
    setBusy(true)
    setError('')
    try {
      setPending(await vault.createVault(password))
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
      await refreshItems()
      setEditor(null)
      cloud.schedulePush()
      setToast(cloud.canSync ? '已加密保存，正在同步到云端' : '已加密保存到本地')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function removeItem(item: PlainItem, purge: boolean) {
    if (!vk) return
    await vault.deleteItem(store, vk, items, item.id, purge)
    await refreshItems()
    cloud.schedulePush()
    setToast(purge ? '已彻底删除' : '已移入回收站')
  }

  async function restoreItem(item: PlainItem) {
    if (!vk) return
    await vault.restoreItem(store, vk, items, item.id)
    await refreshItems()
    cloud.schedulePush()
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
    downloadBackup(`safekeep-backup-${new Date().toISOString().slice(0, 10)}.json`, vault.buildBackupText(store, a))
    setShowBackup(false)
    setToast('加密备份已导出，请离线妥善保存')
  }

  function importBackup(force = false) {
    try {
      const a = vault.applyBackup(store, importText, force)
      setAccount(a)
      setVk(null)
      setItems({})
      setScreen('locked')
      setShowBackup(false)
      cloud.resetLocal() // 备份替换了本机保险库，同步记账（旧库的 revision/签名）一并归零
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
    cloud.resetLocal()
    setAccount(null)
    setVk(null)
    setItems({})
    setScreen('welcome')
    setToast('本机密文已清空')
  }

  /** 立即同步一次（面板按钮）：把结果直接回显给用户 */
  async function syncNowManual() {
    const r = await cloud.syncNow()
    setToast(r.message)
  }

  /** 用云端保险库覆盖本机（首次在新设备恢复 / 冲突时选用云端） */
  async function restoreFromCloud() {
    if (!cloud.canSync) {
      setToast('请先登录，再从云端恢复保险库')
      return
    }
    if (!window.confirm('用云端保险库覆盖本机？本机现有密文将被替换（建议先导出备份）。')) return
    const r = await cloud.pullRemote()
    if (!r.ok) setToast(r.message)
  }

  /** 冲突时以本机为准：强制覆盖云端 */
  async function keepLocal() {
    if (!window.confirm('用本机保险库覆盖云端？云端那份将被替换。')) return
    const r = await cloud.pushLocal()
    setToast(r.message)
  }

  const health = useMemo(() => VC.health(Object.values(items)), [items])
  const counts = useMemo(() => vault.viewCounts(items), [items])
  const typeCounts = useMemo(() => Object.entries(TYPE_LABEL).map(([type, name]) => ({
    type,
    name,
    count: Object.values(items).filter((p) => !p._deleted && p.type === type).length,
  })), [items])
  const tagNav = useMemo(() => {
    const map = new Map<string, number>()
    Object.values(items).forEach((p) => {
      if (p._deleted) return
      ;(p.tags ?? []).forEach((t) => map.set(t, (map.get(t) ?? 0) + 1))
    })
    return [...map.entries()].map(([name, count]) => ({ tag: name, count })).sort((a, b) => b.count - a.count)
  }, [items])
  const list = useMemo(() => vault.filterItems(items, { view, tag, filter }), [items, view, tag, filter])
  const storageFacts = useMemo(() => {
    const stored = getItems(store)
    const keys = Object.keys(stored)
    return {
      count: keys.length,
      rev: curRev(store),
      raw: rawSnapshot(store).slice(0, 200),
      recent: keys.slice(-6).reverse().map((id) => ({ id, deleted: stored[id]?.deleted, bytes: stored[id]?.ct?.length ?? 0 })),
    }
  }, [items, screen])

  const chooseView = (next: string) => { setView(next); setTag('') }
  const chooseTag = (next: string) => { setTag(tag === next ? '' : next); setView('all') }
  const statusText = screen === 'vault' ? '已解锁' : screen === 'locked' ? '已锁定' : '未创建保险库'

  return (
    <Box className="sk-root">
      <Box component="header" className="sk-topbar">
        <Box className="sk-brand">
          <RouterLink to="/tools-home/">tools</RouterLink>
          <span className="sk-brand__sep">·</span>
          <Box component="span" className="sk-brand__name">锦囊</Box>
        </Box>
        <Box className="sk-topbar__spacer" />
        <Box component="span" className="sk-top-pill">{statusText}</Box>
        {screen === 'vault' && (
          <Button
            size="small"
            className="sk-top-link"
            onClick={() => setCloudOpen(true)}
            startIcon={<CloudSyncRoundedIcon sx={{ fontSize: 16 }} />}
            sx={{ color: cloud.status === 'conflict' ? '#d97706' : undefined }}
          >
            {cloud.statusText}
          </Button>
        )}
        {vk && <Button size="small" className="sk-top-link" onClick={() => lock('已手动锁定')}>锁定</Button>}
      </Box>

      <Box component="main" className="sk-page">
        {screen === 'welcome' && (
          <Box className="sk-auth-card">
            <Box className="sk-auth-icon"><LockRoundedIcon sx={{ fontSize: 26 }} /></Box>
            <Typography component="h1">创建本地保险库</Typography>
            <Typography className="sk-auth-desc">所有条目都先在这台设备上加密，再写入浏览器本地存储。登录后可开启多端云同步，但服务端只保存密文——你的主密码与明文永远不会上传。</Typography>
            <label className="sk-field-label">主密码（解锁的唯一钥匙）</label>
            <TextField fullWidth size="small" type="password" autoComplete="new-password" placeholder="至少 10 位，建议用一句长口令" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Box className="sk-strength"><i style={{ width: `${Math.min(100, password.length * 5)}%` }} /></Box>
            <Typography className="sk-hint">{password.length < 10 ? '至少 10 位，建议用一句长口令' : '长度不错，记得用恢复码兜底'}</Typography>
            <label className="sk-field-label">确认主密码</label>
            <TextField fullWidth size="small" type="password" autoComplete="new-password" placeholder="再次输入主密码" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <Alert severity="warning" sx={{ my: 2 }}>下一步会给你一组<b>恢复码</b>，请抄写在纸上。它和主密码是两把独立的钥匙，任何一把都能解开保险库。</Alert>
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
            <Box className="sk-auth-actions">
              <Button variant="contained" disabled={busy} onClick={() => void create()} sx={{ flex: 1 }}>{busy ? '正在加密…' : '创建保险库'}</Button>
              <Button variant="outlined" sx={{ flex: 1 }} onClick={() => setShowBackup(true)}>从备份恢复</Button>
            </Box>
            {cloud.canSync && (
              <Button size="small" className="sk-sub-link" startIcon={<CloudDownloadRoundedIcon />} onClick={() => void restoreFromCloud()}>
                已在其它设备建过保险库？从云端恢复
              </Button>
            )}
            <Typography className="sk-hint sk-hint--foot">未登录时数据只保存在当前浏览器；登录后会自动在多端之间同步密文。换设备或清理浏览器数据前，请先导出加密备份。</Typography>
          </Box>
        )}

        {screen === 'recovery' && pending && (
          <Box className="sk-auth-card">
            <Box className="sk-auth-icon"><KeyRoundedIcon sx={{ fontSize: 26 }} /></Box>
            <Typography component="h1">抄写恢复码</Typography>
            <Typography className="sk-auth-desc">这是忘记主密码时唯一的后路。它只显示这一次，请现在抄到纸上并妥善保管。</Typography>
            <Box className="sk-recovery">{pending.recoveryCode}</Box>
            <Alert severity="warning" sx={{ my: 2 }}>尚未写入磁盘：确认抄写之前刷新页面，不会留下一个解不开的空库。</Alert>
            <label className="sk-field-label">输入恢复码以确认（忽略连字符）</label>
            <TextField fullWidth size="small" className="sk-code-input" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" value={recoveryInput} onChange={(e) => setRecoveryInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') confirmRecovery() }} />
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
            <Box className="sk-auth-actions">
              <Button onClick={() => { setPending(null); setScreen('welcome') }}>返回</Button>
              <Button variant="contained" onClick={confirmRecovery} sx={{ flex: 1 }}>我已抄写，启用保险库</Button>
            </Box>
          </Box>
        )}

        {screen === 'locked' && (
          <Box className="sk-auth-card">
            <Box className="sk-auth-icon"><LockRoundedIcon sx={{ fontSize: 26 }} /></Box>
            <Typography component="h1">解锁保险库</Typography>
            <Typography className="sk-auth-desc">数据仍以密文形式保存在本机，输入主密码后才会解密。</Typography>
            <label className="sk-field-label">{useRecovery ? '恢复码' : '主密码'}</label>
            <TextField
              fullWidth size="small"
              type={useRecovery ? 'text' : 'password'}
              autoFocus
              autoComplete={useRecovery ? 'off' : 'current-password'}
              placeholder={useRecovery ? '输入恢复码' : undefined}
              value={useRecovery ? recoveryInput : password}
              onChange={(e) => useRecovery ? setRecoveryInput(e.target.value) : setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void unlock() }}
            />
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
            <Box className="sk-auth-actions">
              <Button variant="contained" startIcon={useRecovery ? <KeyRoundedIcon /> : <LockOpenRoundedIcon />} disabled={busy} onClick={() => void unlock()} sx={{ flex: 1 }}>{busy ? '正在解密…' : useRecovery ? '用恢复码解锁' : '解锁'}</Button>
            </Box>
            <Button size="small" className="sk-sub-link" onClick={() => { setUseRecovery((v) => !v); setError('') }}>
              {useRecovery ? '改用主密码' : '忘记主密码？用恢复码解锁'}
            </Button>
            <Divider sx={{ my: 2 }} />
            <Button size="small" startIcon={<UploadRoundedIcon />} onClick={() => setShowBackup(true)} fullWidth>从加密备份文件恢复</Button>
            {cloud.canSync && (
              <>
                <Divider sx={{ my: 2 }} />
                <Button size="small" startIcon={<CloudDownloadRoundedIcon />} onClick={() => void restoreFromCloud()} fullWidth>从云端恢复保险库（换设备时用）</Button>
              </>
            )}
            <Divider sx={{ my: 2 }} />
            <Button size="small" color="error" onClick={wipe} fullWidth>忘记全部密码？清空本机数据，重新创建</Button>
            <Typography className="sk-hint">连续输错会增加等待时间。本地模式没有服务端限流，真正抵御离线爆破靠的是主密码强度与 PBKDF2 600k 迭代。</Typography>
          </Box>
        )}

        {screen === 'vault' && vk && (
          <Box className="sk-vault-wrap">
            <Box className="sk-vault-head">
              <Box>
                <Typography component="h1">我的锦囊</Typography>
                <Typography className="sk-vault-sub">共 {counts.all} 条 · 安全评分 {health.score} / 100</Typography>
              </Box>
              <Box className="sk-vault-head-actions">
                <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEditor(emptyItem())}>新增条目</Button>
                <Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => setShowBackup(true)}>备份</Button>
                <Button variant="outlined" startIcon={<SecurityRoundedIcon />} onClick={() => setShowSettings(true)}>偏好</Button>
                <Button variant="outlined" startIcon={<LockRoundedIcon />} onClick={() => lock()}>锁定</Button>
              </Box>
            </Box>

            {(health.weak > 0 || health.reused > 0 || !account?.lastBackupAt) && (
              <Alert severity="info" className="sk-backup-alert" action={<Button color="inherit" size="small" onClick={() => setShowBackup(true)}>立即备份</Button>}>
                {health.weak > 0 && `${health.weak} 条密码短于 12 位；`}
                {health.reused > 0 && `${health.reused} 条密码重复；`}
                {!account?.lastBackupAt && '尚未导出过备份，建议立即备份。'}
              </Alert>
            )}

            <Box className="sk-vault-grid">
              <Box component="aside" className="sk-side">
                <Box className="sk-side-title">条目</Box>
                <SideButton on={view === 'all' && !tag} onClick={() => chooseView('all')} label="全部条目" count={counts.all} />
                <SideButton on={view === 'fav'} onClick={() => chooseView('fav')} label="收藏" count={counts.fav} />
                <SideButton on={view === 'trash'} onClick={() => chooseView('trash')} label="回收站" count={counts.trash} />
                <Divider />
                <Box className="sk-side-title">类型</Box>
                {typeCounts.map((t) => <SideButton key={t.type} on={view === `type:${t.type}`} onClick={() => chooseView(`type:${t.type}`)} label={t.name} count={t.count} />)}
                <Divider />
                <Box className="sk-side-title">标签</Box>
                {tagNav.length ? tagNav.map((t) => <SideButton key={t.tag} on={tag === t.tag} onClick={() => chooseTag(t.tag)} label={t.tag} count={t.count} />) : <Box className="sk-side-empty">还没有标签</Box>}
                <Divider />
                <Box className="sk-side-title">工具与数据</Box>
                <SideTool icon={<AutoAwesomeRoundedIcon />} label="密码生成器" onClick={() => { setGenerated(VC.genPassword({ length: 20 })); setGeneratorOpen(true) }} />
                <SideTool icon={<SecurityRoundedIcon />} label="安全体检" onClick={() => setHealthOpen(true)} />
                <SideTool icon={<FolderSpecialRoundedIcon />} label="备份与恢复" onClick={() => setShowBackup(true)} />
                <SideTool icon={<SettingsRoundedIcon />} label="设置" onClick={() => setShowSettings(true)} />
                <SideTool icon={<CloudSyncRoundedIcon />} label="账号与云端同步" onClick={() => setCloudOpen(true)} />
                <SideTool icon={<StorageRoundedIcon />} label="本地存储自检" onClick={() => setStorageOpen(true)} />
              </Box>

              <Box component="main" className="sk-main">
                <Box className="sk-toolbar">
                  <TextField
                    size="small"
                    className="sk-search"
                    placeholder="搜索标题、账号、网址、标签…"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    slotProps={{ input: { startAdornment: <SearchRoundedIcon sx={{ fontSize: 19, color: '#9099a8', mr: 0.75 }} /> } }}                  />
                  <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEditor(emptyItem())}>新增条目</Button>
                </Box>
                <Box className="sk-chips">
                  <Chip size="small" className={tag ? '' : 'sk-chip sk-chip--on'} label="全部标签" onClick={() => setTag('')} />
                  {tagNav.map((t) => <Chip key={t.tag} size="small" className={`sk-chip${tag === t.tag ? ' sk-chip--on' : ''}`} label={t.tag} onClick={() => setTag(t.tag)} />)}
                </Box>

                {!list.length ? (
                  <Box className="sk-empty">
                    <KeyRoundedIcon />
                    <Typography>{Object.keys(items).length ? '没有匹配的条目' : '保险库还是空的，点「新增条目」存第一条密码'}</Typography>
                  </Box>
                ) : list.map((item) => (
                  <Card key={item.id} variant="outlined" className={`sk-item${item._deleted ? ' sk-item--deleted' : ''}`}>
                    <Box className="sk-item-head">
                      <Chip size="small" className="sk-type-chip" label={TYPE_LABEL[item.type]} />
                      <b>{item.title || '未命名条目'}</b>
                      {!item._deleted && (
                        <IconButton size="small" aria-label={item.favorite ? '取消收藏' : '收藏'} onClick={() => void toggleFav(item)} className="sk-star">
                          {item.favorite ? <StarRoundedIcon fontSize="small" /> : <StarBorderRoundedIcon fontSize="small" />}
                        </IconButton>
                      )}
                    </Box>
                    {item.fields.username && (
                      <Box className="sk-row">
                        <span className="sk-k">账号</span><span className="sk-v">{item.fields.username}</span>
                        <span className="sk-row-acts"><Button size="small" onClick={() => void copy(item.fields.username ?? '')}>复制</Button></span>
                      </Box>
                    )}
                    {item.fields.password && (
                      <Box className="sk-row">
                        <span className="sk-k">密码</span>
                        <span className="sk-v sk-mono">{revealed[item.id] ? item.fields.password : '••••••••••••'}</span>
                        <span className="sk-row-acts">
                          <Button size="small" onClick={() => setRevealed({ ...revealed, [item.id]: !revealed[item.id] })}>{revealed[item.id] ? '隐藏' : '显示'}</Button>
                          <Button size="small" onClick={() => void copy(item.fields.password ?? '')}>复制</Button>
                        </span>
                      </Box>
                    )}
                    {item.urls[0] && <Box className="sk-row"><span className="sk-k">网址</span><span className="sk-v">{item.urls[0]}</span></Box>}
                    {item.note && <Box className="sk-row"><span className="sk-k">备注</span><span className="sk-v">{item.note}</span></Box>}
                    {!!item.tags?.length && <Box className="sk-tags">{item.tags.map((t) => <Chip key={t} size="small" label={t} />)}</Box>}
                    <Box className="sk-item-foot">
                      {item._deleted ? (
                        <>
                          <Button size="small" variant="outlined" startIcon={<RestoreFromTrashRoundedIcon />} onClick={() => void restoreItem(item)}>恢复</Button>
                          <Button size="small" variant="outlined" color="error" startIcon={<DeleteRoundedIcon />} onClick={() => { if (window.confirm('彻底删除后不可恢复，确定？')) void removeItem(item, true) }}>彻底删除</Button>
                        </>
                      ) : (
                        <>
                          <Button size="small" variant="outlined" startIcon={<EditRoundedIcon />} onClick={() => setEditor(JSON.parse(JSON.stringify(item)) as PlainItem)}>编辑</Button>
                          <Button size="small" variant="outlined" color="error" startIcon={<DeleteRoundedIcon />} onClick={() => void removeItem(item, false)}>删除</Button>
                        </>
                      )}
                      <span className="sk-item-time">{new Date(item.updatedAt || 0).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    </Box>
                  </Card>
                ))}
                <Typography className="sk-foot-note">密文保存在本机 localStorage，服务端不会收到明文。锁定后内存中的明文与密钥立即清空。</Typography>
              </Box>
            </Box>
          </Box>
        )}
      </Box>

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
            <TextField label="空闲锁定分钟" type="number" value={Math.round(prefs.idleMs / 60000)} onChange={(e) => {
              const next = { ...prefs, idleMs: Math.max(1, Number(e.target.value) || 5) * 60000 }
              setPrefsState(next); setPrefs(store, next)
            }} />
            <TextField label="剪贴板清除秒数" type="number" value={prefs.clipSec} onChange={(e) => {
              const next = { ...prefs, clipSec: Math.max(5, Number(e.target.value) || 15) }
              setPrefsState(next); setPrefs(store, next)
            }} />
            <Divider />
            <Button color="error" onClick={() => { setShowSettings(false); wipe() }}>清空本机保险库</Button>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setShowSettings(false)}>完成</Button></DialogActions>
      </Dialog>

      <Dialog open={showBackup} onClose={() => setShowBackup(false)} fullWidth maxWidth="sm">
        <DialogTitle>备份与恢复</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">导出的是加密密文，只有主密码或恢复码能解开；建议离线保存。</Typography>
            <Button variant="contained" startIcon={<DownloadRoundedIcon />} onClick={exportBackup}>导出加密备份</Button>
            <Divider>或从备份恢复</Divider>
            <Button component="label" variant="outlined" startIcon={<UploadRoundedIcon />}>
              选择备份文件
              <Box component="input" type="file" accept=".json,application/json" hidden onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                setImportText(await file.text())
              }} />
            </Button>
            {importText && (
              <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => importBackup()}>确认导入</Button>}>
                已读取备份文件（{Math.round(importText.length / 1024)}KB）。导入会覆盖本机保险库并回到锁定状态。
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setShowBackup(false)}>关闭</Button></DialogActions>
      </Dialog>

      <Dialog open={generatorOpen} onClose={() => setGeneratorOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>密码生成器</DialogTitle>
        <DialogContent>
          <Typography className="sk-generated">{generated?.value ?? '—'}</Typography>
          <Typography variant="caption" color="text.secondary">随机生成，包含大小写、数字与符号。生成后不会自动保存。</Typography>
        </DialogContent>
        <DialogActions>
          <Button startIcon={<RefreshRoundedIcon />} onClick={() => setGenerated(VC.genPassword({ length: 20 }))}>换一个</Button>
          <Button onClick={() => generated && void copy(generated.value)}>复制</Button>
          <Button variant="contained" onClick={() => {
            if (!generated) return
            const draft = emptyItem()
            draft.type = 'login'
            draft.fields.password = generated.value
            setEditor(draft)
            setGeneratorOpen(false)
          }}>用它新增条目</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={healthOpen} onClose={() => setHealthOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>安全体检</DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: 34, fontWeight: 700 }}>{health.score}<span style={{ fontSize: 13, color: '#9099a8' }}> / 100</span></Typography>
          <Stack spacing={1} sx={{ mt: 2 }}>
            <Typography variant="body2">弱密码：{health.weak} 条</Typography>
            <Typography variant="body2">重复密码：{health.reused} 条</Typography>
            <Typography variant="body2">条目总数：{counts.all} 条</Typography>
            <Typography variant="body2" color="text.secondary">建议为重要账号使用 12 位以上、互不复用的密码，并定期导出加密备份。</Typography>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setHealthOpen(false)}>知道了</Button></DialogActions>
      </Dialog>

      <Dialog open={storageOpen} onClose={() => setStorageOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>本地存储自检</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1}>
            <Typography variant="body2">密文条目：{storageFacts.count} 条 · 修订号 {storageFacts.rev}</Typography>
            <Typography variant="body2" sx={{ wordBreak: 'break-all', fontFamily: 'monospace', fontSize: 12 }}>{storageFacts.raw || '（空）'}…</Typography>
            {storageFacts.recent.map((row) => <Typography key={row.id} variant="caption" color="text.secondary">{row.id.slice(0, 10)} · {row.deleted ? '回收站' : '正常'} · {row.bytes} bytes</Typography>)}
            <Alert severity="success">只读检查：这里只展示密文结构和修订号，不会解密，也不会修改任何数据。</Alert>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setStorageOpen(false)}>关闭</Button></DialogActions>
      </Dialog>

      <Dialog open={cloudOpen} onClose={() => setCloudOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>账号与云端同步</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            {!cloud.canSync ? (
              <>
                <Alert severity="info">未登录：保险库只保存在这台设备，浏览器数据被清理就会丢失。登录后可自动在多台设备之间同步密文。</Alert>
                <Button variant="contained" startIcon={<KeyRoundedIcon />} onClick={() => void cloud.login()}>登录并开启云端同步</Button>
              </>
            ) : (
              <>
                <Alert severity={cloud.status === 'error' ? 'error' : cloud.status === 'conflict' ? 'warning' : 'success'}>
                  {cloud.status === 'conflict'
                    ? '云端保险库与本机不是同一个（可能是在另一台设备创建的），请选择保留哪一份。'
                    : cloud.status === 'error'
                      ? (cloud.lastError || '同步失败，请重试')
                      : `已登录（${(cloud.sub ?? '').slice(0, 8)}…）· ${cloud.statusText}`}
                </Alert>
                <Stack spacing={0.5}>
                  <Typography variant="body2">上次同步：{cloud.lastSyncedAt ? new Date(cloud.lastSyncedAt).toLocaleString('zh-CN') : '尚未同步'}</Typography>
                  <Typography variant="body2">云端版本号：{cloud.cloudRev || '—'}{cloud.remote?.exists ? ` · 云端条目 ${cloud.remote.itemCount} 条` : ''}</Typography>
                  <Typography variant="body2">本机条目：{counts.all} 条（回收站 {counts.trash} 条）</Typography>
                </Stack>
                <Button variant="contained" startIcon={<RefreshRoundedIcon />} disabled={cloud.busy} onClick={() => void syncNowManual()}>
                  {cloud.busy ? '正在同步…' : '立即同步'}
                </Button>
                {cloud.status === 'conflict' && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                    <Button variant="outlined" startIcon={<CloudDownloadRoundedIcon />} onClick={() => void restoreFromCloud()} sx={{ flex: 1 }}>以云端为准</Button>
                    <Button variant="outlined" color="warning" onClick={() => void keepLocal()} sx={{ flex: 1 }}>以本机为准</Button>
                  </Stack>
                )}
                <Button size="small" onClick={() => void cloud.logout()}>退出登录（保留本机数据）</Button>
              </>
            )}
            <Alert severity="success" variant="outlined">
              同步的只有密文：条目用你的主密码派生的密钥加密后才上传，服务端无法解密，也拿不到主密码与明文。跨设备恢复时用同一把主密码解锁即可。
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setCloudOpen(false)}>关闭</Button></DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast('')} message={toast} />
      <Snackbar open={!!error && screen === 'vault'} autoHideDuration={5000} onClose={() => setError('')} message={error} />
    </Box>
  )
}

function SideButton({ on, onClick, label, count }: { on: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button type="button" className={`sk-side-btn${on ? ' sk-side-btn--on' : ''}`} onClick={onClick}>
      <span>{label}</span><i>{count}</i>
    </button>
  )
}

function SideTool({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" className="sk-side-btn sk-side-tool" onClick={onClick}>
      {icon}<span>{label}</span>
    </button>
  )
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
    // 点遮罩、按 ESC 都不关闭：填到一半的表单不能被误触丢掉，
    // 只有明确的「取消」或「保存」才会退出。
    <Dialog
      open
      onClose={(_event, reason) => {
        if (reason === 'backdropClick' || reason === 'escapeKeyDown') return
        onClose()
      }}
      fullWidth
      maxWidth="sm"
    >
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
        <Typography variant="caption" color="text.secondary" sx={{ mr: 'auto', pl: 2 }}>
          点遮罩或按 ESC 不会关闭表单，避免误触丢失已填写内容
        </Typography>
        <Button onClick={onClose}>取消</Button>
        <Button variant="contained" disabled={!draft.title.trim()} onClick={() => onSave({ ...draft, title: draft.title.trim(), updatedAt: Date.now() })}>保存</Button>
      </DialogActions>
    </Dialog>
  )
}
