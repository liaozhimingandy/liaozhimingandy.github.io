/**
 * 锦囊云端同步编排（React Hook）：串联登录态、HTTP 客户端、合并判据与本地落盘。
 *
 * 零知识边界：本层搬运的始终是 {account(密文), items(密文), rev} 密封结构，
 * 不接触主密码、恢复码明文或 vaultKey。上传的是密文直传，下载覆盖后仍需
 * 主密码解锁 —— 与「备份导入」语义一致。
 *
 * 同步模型（与导航页的整块状态同步不同，锦囊是「逐条密文合并」）：
 *   - 每条密文带 updatedAt，合并时同 id 取更新者，两端条目取并集；
 *   - 合并后的并集回写云端（CAS，冲突则重新拉取再合并），云端最终收敛；
 *   - 后端 revision 只用于乐观锁，不用于判断内容新旧（各设备 rev 不可比）。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { currentSub, isAuthenticated, signIn, signOut } from '@/core/services/auth/logto'
import {
  applyCloudBlob,
  applyMergedItems,
  blobContentSig,
  buildCloudBlob,
  mergeStoredItems,
  sameAccount,
  sameItems,
  toRemoteSummary,
} from './cloudBlob'
import { BlobError } from './cloudBlob'
import { CloudError, fetchVault, putVault, type CloudClientOptions } from './cloudClient'
import type { RemoteSummary } from './cloudTypes'
import {
  clearCloudBlobSig,
  curRev,
  getAccount,
  getCloudRev,
  getItems,
  setCloudBlobSig,
  setCloudRev,
  setCloudSyncAt,
  getCloudSyncAt,
} from './storage'
import type { StorageAdapter } from './storage'

/** 设备标识：同一浏览器稳定，用于多端排障（明文元数据，非用户密钥） */
function deviceId(): string {
  const key = 'sk.device'
  let id = globalThis.localStorage?.getItem(key)
  if (!id) {
    id = 'web-' + Math.random().toString(36).slice(2, 10)
    try { globalThis.localStorage?.setItem(key, id) } catch { /* 隐私模式忽略 */ }
  }
  return id.slice(0, 128)
}

export type CloudStatus = 'local' | 'idle' | 'syncing' | 'ok' | 'error' | 'conflict'

export interface CloudSyncResult {
  ok: boolean
  message: string
  /** 内容与云端一致，未产生上传 */
  skipped?: boolean
  /** 云端与本机不是同一个保险库，需要用户裁决 */
  conflict?: boolean
  /** 远端保险库已落地，需要重新解锁 */
  needUnlock?: boolean
  revision?: number
  /** 本次从云端合并进来的条目数 */
  merged?: number
}

export interface UseCloudSyncOptions {
  store: StorageAdapter
  /** 是否允许自动同步：未解锁时拉下来的密文也解不开，故默认仅解锁后同步 */
  enabled?: boolean
  /** 远端合并落地后回调：页面用它刷新内存中的明文列表 */
  onRemoteApplied?: () => void | Promise<void>
  /** 需要用户重新解锁（云端保险库与本机不同 / 首次从云端恢复） */
  onNeedUnlock?: (message: string) => void
}

const SYNC_INTERVAL_MS = 30_000
const PUSH_DEBOUNCE_MS = 3_000

export function useCloudSync(options: UseCloudSyncOptions) {
  const { store, enabled = false, onRemoteApplied, onNeedUnlock } = options

  const [authed, setAuthed] = useState(false)
  const [sub, setSub] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<CloudStatus>('local')
  const [lastError, setLastError] = useState('')
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => getCloudSyncAt(store))
  const [cloudRevState, setCloudRevState] = useState<number>(() => getCloudRev(store))
  const [remote, setRemote] = useState<RemoteSummary | null>(null)

  // 回调放进 ref，避免调用方每次渲染重建函数导致定时器反复重挂
  const appliedRef = useRef(onRemoteApplied)
  const needUnlockRef = useRef(onNeedUnlock)
  appliedRef.current = onRemoteApplied
  needUnlockRef.current = onNeedUnlock

  const pushTimer = useRef<number | null>(null)
  const syncing = useRef(false)

  /** 刷新登录态：Logto 未配置或未登录时降级为「仅本地」。 */
  const refreshAuth = useCallback(async () => {
    const ok = await isAuthenticated().catch(() => false)
    const s = ok ? await currentSub().catch(() => null) : null
    setAuthed(!!s)
    setSub(s)
    if (!s) setStatus('local')
    return s
  }, [])

  useEffect(() => {
    void refreshAuth()
  }, [refreshAuth])

  const clientOpts = useCallback((userSub: string): CloudClientOptions => ({
    userSub,
    device: deviceId(),
  }), [])

  /** 记录一次成功同步的记账（后端 revision / 时间戳 / 内容签名）。 */
  const markSynced = useCallback((revision: number, sig: string) => {
    const ts = Date.now()
    setCloudRev(store, revision)
    setCloudSyncAt(store, ts)
    setCloudBlobSig(store, sig)
    setCloudRevState(revision)
    setLastSyncedAt(ts)
  }, [store])

  /**
   * 主同步流程：拉取 → 合并 → 回写。
   * 返回值带上「是否需要重新解锁」「是否冲突」等 UI 分支信号。
   */
  const syncNow = useCallback(async (): Promise<CloudSyncResult> => {
    if (syncing.current) return { ok: true, message: '同步进行中', skipped: true }
    const userSub = sub ?? (await refreshAuth())
    if (!userSub) return { ok: false, message: '未登录，数据仅保存在本机' }

    syncing.current = true
    setBusy(true)
    setStatus('syncing')
    setLastError('')
    const opts = clientOpts(userSub)
    try {
      // 最多重试 3 次：CAS 冲突说明别的设备刚写过，重新拉取再合并即可收敛
      for (let attempt = 0; attempt < 3; attempt++) {
        const remoteVault = await fetchVault(opts)

        // ---- 云端还没有记录 ----
        if (!remoteVault) {
          const account = getAccount(store)
          if (!account) {
            setStatus('ok')
            return { ok: true, message: '云端暂无数据，本机保险库会随登录自动上传', revision: 0 }
          }
          const blob = buildCloudBlob(account, getItems(store), curRev(store))
          try {
            const res = await putVault(opts, blob, 0)
            markSynced(res.revision, blobContentSig(blob))
            setStatus('ok')
            return { ok: true, message: `已加密上传 ${Object.keys(blob.items).length} 条到云端（版本 ${res.revision}）`, revision: res.revision }
          } catch (e) {
            // 409：GET 与 PUT 之间被别的设备抢先创建了，重新拉取后走合并分支
            if (e instanceof CloudError && e.status === 409 && attempt < 2) continue
            throw e
          }
        }

        const localAccount = getAccount(store)

        // ---- 本机还没有保险库：采用云端（用户需用对应主密码解锁）----
        if (!localAccount) {
          applyCloudBlob(store, remoteVault.blob)
          markSynced(remoteVault.revision, blobContentSig(remoteVault.blob))
          setRemote(toRemoteSummary(true, remoteVault.blob, {
            revision: remoteVault.revision,
            updatedAt: remoteVault.updatedAt,
            device: remoteVault.device,
          }))
          setStatus('ok')
          const msg = '已从云端恢复保险库，请用主密码解锁'
          needUnlockRef.current?.(msg)
          return { ok: true, message: msg, needUnlock: true, revision: remoteVault.revision }
        }

        // ---- 两边不是同一个保险库：交给用户裁决，绝不自动覆盖 ----
        if (!sameAccount(localAccount, remoteVault.blob.account)) {
          setStatus('conflict')
          setLastError('云端保险库与本机不是同一个（可能是在另一台设备创建的），需要你选择保留哪一份')
          return { ok: false, conflict: true, message: '云端保险库与本机不是同一个，需要你选择保留哪一份' }
        }

        // ---- 同一个保险库：逐条合并密文 ----
        const localItems = getItems(store)
        const merged = mergeStoredItems(localItems, remoteVault.blob.items)
        if (merged.changed) {
          applyMergedItems(store, merged.items, Math.max(curRev(store), remoteVault.blob.rev))
          await appliedRef.current?.()
        }

        const account = getAccount(store)!
        const needPush = !sameItems(merged.items, remoteVault.blob.items)
        if (needPush) {
          const blob = buildCloudBlob(account, merged.items, curRev(store))
          try {
            const res = await putVault(opts, blob, remoteVault.revision)
            markSynced(res.revision, blobContentSig(blob))
            setRemote(toRemoteSummary(true, blob, {
              revision: res.revision,
              updatedAt: res.updatedAt,
              device: opts.device ?? null,
            }))
            setStatus('ok')
            const parts: string[] = []
            if (merged.fromRemote) parts.push(`合并云端 ${merged.fromRemote} 条`)
            parts.push('已上传本机修改')
            return { ok: true, message: `${parts.join('，')}（版本 ${res.revision}）`, revision: res.revision, merged: merged.fromRemote }
          } catch (e) {
            if (e instanceof CloudError && e.status === 409 && attempt < 2) continue // 别的设备刚写过，重新拉取再合并
            throw e
          }
        }

        // 无需上传：只刷新记账
        markSynced(remoteVault.revision, blobContentSig(remoteVault.blob))
        setRemote(toRemoteSummary(true, remoteVault.blob, {
          revision: remoteVault.revision,
          updatedAt: remoteVault.updatedAt,
          device: remoteVault.device,
        }))
        setStatus('ok')
        return {
          ok: true,
          skipped: true,
          message: merged.fromRemote ? `已合并云端 ${merged.fromRemote} 条新条目` : '本机与云端已是最新',
          revision: remoteVault.revision,
          merged: merged.fromRemote,
        }
      }
      setStatus('error')
      setLastError('云端同步冲突过多，请稍后重试')
      return { ok: false, message: '云端同步冲突过多，请稍后重试' }
    } catch (e) {
      const msg = friendlyError(e)
      setLastError(msg)
      setStatus('error')
      return { ok: false, message: msg }
    } finally {
      syncing.current = false
      setBusy(false)
    }
  }, [clientOpts, markSynced, refreshAuth, store, sub])

  /** 强制以本机为准上传（覆盖云端）。用于「云端保险库与本机不同」时的用户裁决。 */
  const pushLocal = useCallback(async (): Promise<CloudSyncResult> => {
    const userSub = sub ?? (await refreshAuth())
    if (!userSub) return { ok: false, message: '未登录，数据仅保存在本机' }
    const account = getAccount(store)
    if (!account) return { ok: false, message: '本机还没有保险库' }
    setBusy(true)
    setStatus('syncing')
    const opts = clientOpts(userSub)
    try {
      const current = await fetchVault(opts)
      const base = current ? current.revision : 0
      const blob = buildCloudBlob(account, getItems(store), curRev(store))
      const res = await putVault(opts, blob, base)
      markSynced(res.revision, blobContentSig(blob))
      setRemote(toRemoteSummary(true, blob, {
        revision: res.revision,
        updatedAt: res.updatedAt,
        device: opts.device ?? null,
      }))
      setStatus('ok')
      return { ok: true, message: `已用本机保险库覆盖云端（版本 ${res.revision}）`, revision: res.revision }
    } catch (e) {
      const msg = friendlyError(e)
      setLastError(msg)
      setStatus('error')
      return { ok: false, message: msg }
    } finally {
      setBusy(false)
    }
  }, [clientOpts, markSynced, refreshAuth, store, sub])

  /** 强制以云端为准覆盖本机（云端保险库与本机不同时使用）。 */
  const pullRemote = useCallback(async (): Promise<CloudSyncResult> => {
    const userSub = sub ?? (await refreshAuth())
    if (!userSub) return { ok: false, message: '未登录，数据仅保存在本机' }
    setBusy(true)
    setStatus('syncing')
    const opts = clientOpts(userSub)
    try {
      const remoteVault = await fetchVault(opts)
      if (!remoteVault) return { ok: false, message: '云端还没有同步数据' }
      applyCloudBlob(store, remoteVault.blob)
      markSynced(remoteVault.revision, blobContentSig(remoteVault.blob))
      setRemote(toRemoteSummary(true, remoteVault.blob, {
        revision: remoteVault.revision,
        updatedAt: remoteVault.updatedAt,
        device: remoteVault.device,
      }))
      setStatus('ok')
      const msg = '已用云端保险库覆盖本机，请用主密码解锁'
      needUnlockRef.current?.(msg)
      return { ok: true, message: msg, needUnlock: true, revision: remoteVault.revision }
    } catch (e) {
      const msg = friendlyError(e)
      setLastError(msg)
      setStatus('error')
      return { ok: false, message: msg }
    } finally {
      setBusy(false)
    }
  }, [clientOpts, markSynced, refreshAuth, store, sub])

  /** 本地条目变更后延迟上传（防抖 3s）：连续编辑只推一次。 */
  const schedulePush = useCallback(() => {
    if (pushTimer.current !== null) window.clearTimeout(pushTimer.current)
    pushTimer.current = window.setTimeout(() => {
      pushTimer.current = null
      void syncNow()
    }, PUSH_DEBOUNCE_MS)
  }, [syncNow])

  /** 本机保险库被销毁后重置同步记账（登录态属于 Logto，不受影响）。 */
  const resetLocal = useCallback(() => {
    setCloudRevState(0)
    setLastSyncedAt(null)
    setRemote(null)
    setLastError('')
    setStatus('local')
    clearCloudBlobSig(store)
  }, [store])

  // 自动同步：解锁后每 30s 拉一次；切回前台时立即拉一次
  useEffect(() => {
    if (!enabled || !authed) return
    void syncNow()
    const timer = window.setInterval(() => { void syncNow() }, SYNC_INTERVAL_MS)
    const onVisible = () => {
      if (!document.hidden) void syncNow()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [authed, enabled, syncNow])

  useEffect(() => () => {
    if (pushTimer.current !== null) window.clearTimeout(pushTimer.current)
  }, [])

  const statusText = (() => {
    if (!authed) return '未登录 · 仅本机'
    if (status === 'syncing') return '同步中…'
    if (status === 'error') return '同步失败'
    if (status === 'conflict') return '云端与本机不一致'
    if (lastSyncedAt) return `已同步 · ${new Date(lastSyncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
    return '已登录 · 待同步'
  })()

  return {
    authed,
    sub,
    busy,
    status,
    statusText,
    lastError,
    lastSyncedAt,
    cloudRev: cloudRevState,
    remote,
    canSync: authed && !!sub,
    refreshAuth,
    syncNow,
    pushLocal,
    pullRemote,
    schedulePush,
    resetLocal,
    login: () => signIn(),
    logout: () => signOut(),
  }
}

export type CloudSync = ReturnType<typeof useCloudSync>

/** 把底层错误转成面向用户的可读信息，且绝不泄漏 value 内容。 */
export function friendlyError(e: unknown): string {
  if (e instanceof CloudError) {
    if (e.code === 'REVISION_CONFLICT') return '版本冲突：其他设备刚更新过，正在重新合并'
    if (e.code === 'VALUE_TOO_LARGE') return '数据超过云端大小上限，请精简条目或导出备份'
    if (e.code === 'TOOL_NOT_FOUND') return '服务端未启用锦囊工具（tool_id=safekeep）'
    if (e.code === 'UNAUTHORIZED' || e.status === 401 || e.status === 403) return '登录已失效，请重新登录'
    if (e.code === 'QUOTA_EXCEEDED') return '云端存储配额已满'
    return e.message || `云端请求失败（${e.status}）`
  }
  if (e instanceof BlobError) return `云端数据不可用：${e.message}`
  if (e instanceof TypeError && /fetch|network|Failed/i.test(e.message)) {
    return '无法连接云端，请检查网络与 API 地址'
  }
  return (e as Error)?.message || '云端同步发生未知错误'
}
