/** 导航配置云同步：复用 tool_configs 的 revision/CAS 接口。 */
import { cloudConfig } from '@/core/config'
import { currentAccessToken, currentSub, isAuthenticated } from '@/core/services/auth/logto'
import { normalizeState } from './storage'
import { stateFingerprint, stripDeviceState } from './syncFingerprint'
import { configVersionOf, savedAtOf } from './syncMerge'
import type { NavState } from './types'

export const NAV_TOOL_ID = 'nav_home'
export const NAV_STATE_KEY = 'state'

interface RecordResponse {
  value: unknown
  revision: number
  updated_at?: string
}

interface SyncBaseline {
  revision: number
  fingerprint: string
}

export interface NavSyncConflict {
  local: NavState
  remote: NavState
  remoteRevision: number
  localVersion: number
  remoteVersion: number
}

export interface NavSyncResult {
  ok: boolean
  message: string
  revision?: number
  payload?: NavState
  skipped?: boolean
  remoteOnly?: boolean
  conflict?: NavSyncConflict
}

function apiRoot(): string {
  return cloudConfig().apiBase.replace(/\/+$/, '')
}

function stateUrl(): string {
  return `${apiRoot()}/v1/configs/${NAV_TOOL_ID}/${NAV_STATE_KEY}`
}

function baselineKey(sub: string): string {
  return `nav.cloud.baseline:${sub}`
}

function readBaseline(sub: string): SyncBaseline | null {
  try {
    const raw = localStorage.getItem(baselineKey(sub))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SyncBaseline>
    if (typeof parsed.revision !== 'number' || typeof parsed.fingerprint !== 'string') return null
    return { revision: parsed.revision, fingerprint: parsed.fingerprint }
  } catch {
    return null
  }
}

function writeBaseline(sub: string, state: NavState, revision: number): void {
  try {
    localStorage.setItem(baselineKey(sub), JSON.stringify({
      revision,
      fingerprint: stateFingerprint(stripDeviceState(state)),
    } satisfies SyncBaseline))
  } catch { /* 隐私模式或配额不足时退化为无基线，判定更保守 */ }
}

async function account(): Promise<{ sub: string; token: string } | null> {
  try {
    if (!(await isAuthenticated())) return null
    const sub = await currentSub()
    if (!sub) return null
    return { sub, token: (await currentAccessToken()) ?? '' }
  } catch {
    return null
  }
}

async function headers(a: { sub: string; token: string }): Promise<Record<string, string>> {
  const result: Record<string, string> = { 'Content-Type': 'application/json', 'X-User-Sub': a.sub }
  if (a.token) result.Authorization = `Bearer ${a.token}`
  return result
}

async function errorOf(resp: Response): Promise<string> {
  try {
    const body = (await resp.json()) as { message?: string; error?: string }
    return body.message || body.error || `请求失败（${resp.status}）`
  } catch {
    return `请求失败（${resp.status}）`
  }
}

async function fetchRecord(a: { sub: string; token: string }): Promise<
  { kind: 'ok'; rec: RecordResponse } | { kind: 'empty' } | { kind: 'error'; message: string }
> {
  try {
    const resp = await fetch(stateUrl(), { method: 'GET', headers: await headers(a), cache: 'no-store' })
    if (resp.status === 404) return { kind: 'empty' }
    if (!resp.ok) return { kind: 'error', message: await errorOf(resp) }
    return { kind: 'ok', rec: (await resp.json()) as RecordResponse }
  } catch {
    return { kind: 'error', message: '网络请求失败' }
  }
}

async function put(a: { sub: string; token: string }, state: NavState, expectedRevision: number): Promise<NavSyncResult> {
  const payload = stripDeviceState(state)
  try {
    const resp = await fetch(stateUrl(), {
      method: 'PUT',
      headers: await headers(a),
      body: JSON.stringify({
        value: payload,
        expected_revision: expectedRevision,
        schema_version: Number(state.version) || 1,
        version: configVersionOf(state),
        savedAt: savedAtOf(state),
        updated_by_device: navigator.userAgent.slice(0, 128),
      }),
    })
    if (!resp.ok) {
      const message = await errorOf(resp)
      if (resp.status === 409) {
        const latest = await fetchRecord(a)
        if (latest.kind === 'ok') {
          return {
            ok: false,
            message: '云端刚被其他设备更新',
            conflict: {
              local: payload,
              remote: normalizeState(latest.rec.value),
              remoteRevision: latest.rec.revision,
              localVersion: configVersionOf(payload),
              remoteVersion: configVersionOf(normalizeState(latest.rec.value)),
            },
          }
        }
      }
      return { ok: false, message }
    }
    const rec = (await resp.json()) as RecordResponse
    writeBaseline(a.sub, payload, rec.revision)
    return { ok: true, message: '已同步到云端', revision: rec.revision }
  } catch {
    return { ok: false, message: '网络请求失败' }
  }
}

export const navCloud = {
  async available(): Promise<boolean> {
    return (await account()) !== null
  },

  async describe(): Promise<string> {
    const a = await account()
    return a ? `已登录（${a.sub.slice(0, 8)}…）· 云端同步已开启` : '未登录 · 仅本地存储'
  },

  async pull(): Promise<NavSyncResult> {
    const a = await account()
    if (!a) return { ok: false, message: '未登录' }
    const remote = await fetchRecord(a)
    if (remote.kind === 'empty') return { ok: true, message: '云端暂无数据', revision: 0 }
    if (remote.kind === 'error') return { ok: false, message: remote.message }
    return {
      ok: true,
      message: '已拉取云端配置',
      revision: remote.rec.revision,
      payload: normalizeState(remote.rec.value),
    }
  },

  async push(state: NavState): Promise<NavSyncResult> {
    const a = await account()
    if (!a) return { ok: false, message: '未登录' }
    const payload = stripDeviceState(state)
    const fingerprint = stateFingerprint(payload)
    const baseline = readBaseline(a.sub)
    const localDirty = !baseline || baseline.fingerprint !== fingerprint
    const remote = await fetchRecord(a)
    if (remote.kind === 'error') return { ok: false, message: remote.message }

    if (remote.kind === 'empty') {
      if (!localDirty) return { ok: true, skipped: true, message: '本地与云端均无变化', revision: 0 }
      return put(a, payload, 0)
    }

    const remoteState = normalizeState(remote.rec.value)
    const remoteRevision = remote.rec.revision
    const remoteChanged = !baseline || baseline.revision !== remoteRevision

    if (stateFingerprint(remoteState) === fingerprint) {
      writeBaseline(a.sub, payload, remoteRevision)
      return { ok: true, skipped: true, message: '内容与云端一致', revision: remoteRevision }
    }
    if (remoteChanged && localDirty) {
      return {
        ok: false,
        message: '云端与本机都有改动，需要合并',
        revision: remoteRevision,
        conflict: {
          local: payload,
          remote: remoteState,
          remoteRevision,
          localVersion: configVersionOf(payload),
          remoteVersion: configVersionOf(remoteState),
        },
      }
    }
    if (remoteChanged) {
      return { ok: true, skipped: true, remoteOnly: true, message: '云端有新版本', revision: remoteRevision }
    }
    if (!localDirty) return { ok: true, skipped: true, message: '本机与云端均无变化', revision: remoteRevision }
    return put(a, payload, remoteRevision)
  },

  async commit(state: NavState, expectedRevision: number): Promise<NavSyncResult> {
    const a = await account()
    if (!a) return { ok: false, message: '未登录' }
    return put(a, state, expectedRevision)
  },

  async markSynced(state: NavState, revision: number): Promise<void> {
    const a = await account()
    if (!a) return
    writeBaseline(a.sub, state, revision)
  },
}
