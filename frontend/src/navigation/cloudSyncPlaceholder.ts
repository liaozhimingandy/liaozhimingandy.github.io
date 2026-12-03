/**
 * 导航首页云端同步适配器：后端 tool_configs 公共配置表（复用既有接口）。
 *
 * 端点（backend /v1/configs/{tool_id}/{key}，CAS 乐观锁）：
 *   GET  /v1/configs/nav_home/state -> { value, revision, updated_at, ... }
 *   PUT  /v1/configs/nav_home/state -> { value, expected_revision, schema_version, ... }
 *
 * 同步策略（同步基线 + 版本号/修改时间，绝不只用 hash）：
 *  - 每次真实内容修改由 useNavigation 递增 value.syncVersion，并刷新 value.savedAt；
 *    hash 只用于判断「内容是否相同」，不能判断「谁更新」。
 *  - 每账号在 localStorage 持久化「上次同步的 revision + 内容指纹」作为基线，
 *    页面刷新后仍能区分「本机没改」和「本机在旧版本上继续改过」。
 *  - **每次上传前必须先 GET 云端**：
 *      · 本机有改动 + 云端也变了 → 返回 conflict，由 UI 提示合并；
 *      · 本机没改 + 云端变了 → remoteOnly，由调用方拉取应用；
 *      · 只有云端未变时才 PUT，expected_revision 用刚拉到的 revision；
 *      · 409 时重新拉取并再次返回 conflict，绝不拿 actual 自动重试覆盖。
 *  - 用户明确选择「合并 / 用云端 / 保留本机」后，才走 commit() 上传最终结果。
 *  - 未登录 / 网络失败一律静默降级为纯本地模式，绝不阻断页面。
 *
 * 身份：复用 Logto 登录态（services/auth/logto.ts）；请求带 X-User-Sub
 * 与 Bearer token，与 services/cloud/client.ts 同一约定。
 */
import { cloudConfig } from '@/config.ts'
import { isAuthenticated, currentAccessToken, currentSub } from '@/services/auth/logto.ts'
import { normalizeState } from './storage.ts'
import { stateFingerprint, stripDeviceState } from './syncFingerprint.ts'
import { configVersionOf, savedAtOf } from './syncMerge.ts'
import type { NavState } from './types.ts'

// tool_id 必须与 portal_apps.code（NAV_HOME）的小写形式一致（下划线，非连字符）。
export const NAV_TOOL_ID = 'nav_home'
export const NAV_STATE_KEY = 'state'

/** 上传前拉取到的冲突现场：调用方据此弹合并/取舍提示。 */
export interface NavSyncConflict {
  /** 云端归一化后的完整配置 */
  remote: NavState
  /** 本机准备上传的配置（已剥离设备分类选择） */
  local: NavState
  remoteRevision: number
  localRevision: number
  localVersion: number
  remoteVersion: number
  localSavedAt: number
  remoteSavedAt: number
}

export interface NavSyncResult {
  ok: boolean
  message: string
  /** 云端 revision（push 成功 / pull 到数据时填充） */
  revision?: number
  /** pull 到的归一化状态 */
  payload?: NavState
  /** true = 内容与云端一致，本次跳过了真实 PUT */
  skipped?: boolean
  /** true = 本机无改动、云端有更新：调用方应拉取后应用远端 */
  remoteOnly?: boolean
  /** 存在时表示云端与本机都有变化，必须由用户选择合并/取舍后再上传 */
  conflict?: NavSyncConflict
}

export interface NavPushOptions {
  /** 已确认的云端 revision；commit() 必须提供，普通 push 可省略（内部会先拉取） */
  expectedRevision?: number
}

export interface NavCloudAdapter {
  /** 当前是否具备同步条件（已登录） */
  available(): Promise<boolean>
  /** 账号展示信息 */
  describe(): Promise<string>
  /** 先拉取云端，比较本机是否有未同步改动、云端是否变化，再决定上传/冲突 */
  push(state: NavState, options?: NavPushOptions): Promise<NavSyncResult>
  /** 用户已处理冲突后，按指定云端 revision 提交最终配置 */
  commit(state: NavState, expectedRevision: number): Promise<NavSyncResult>
  /** 只读拉取：不修改本地 CAS 基线，交由调用方按版本决策 */
  pull(): Promise<NavSyncResult>
  /** 当前已知云端版本（push 成功后更新；用于「以最新版本为准」比较） */
  revision(): number
  /** 确认采用某个远端版本后，把它设为后续 push 的 CAS 基线 */
  acknowledge(revision: number): void
  /** 把某份内容登记为「已与云端同步」的基线（含 revision/内容指纹/版本号） */
  markSynced(state: NavState, revision: number): Promise<void>
}

interface RecordResponse {
  value: unknown
  revision: number
  updated_at?: string
  updated_by_device?: string | null
}

/**
 * 每账号的同步基线：上次成功同步时的云端 revision + 内容指纹。
 * 没有它就无法区分「本地版本落后但没改动」和「本地在旧版本上继续改过」，
 * 会把旧设备的离线改动静默丢掉。按 sub 存 localStorage，页面刷新后仍有效。
 */
interface SyncBaseline {
  revision: number
  fingerprint: string
  version: number
}

/** 最近一次成功 push/pull 已知的云端 revision（CAS 期望值）。 */
let lastRevision = 0

function baselineKey(sub: string): string {
  return `nav.sync.baseline:${sub}`
}

function readBaseline(sub: string): SyncBaseline | null {
  try {
    const raw = localStorage.getItem(baselineKey(sub))
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<SyncBaseline>
    if (typeof data.revision !== 'number' || typeof data.fingerprint !== 'string') return null
    return {
      revision: data.revision,
      fingerprint: data.fingerprint,
      version: typeof data.version === 'number' ? data.version : 0,
    }
  } catch {
    return null
  }
}

function writeBaseline(sub: string, state: NavState, revision: number): void {
  try {
    const payload = stripDeviceState(state)
    localStorage.setItem(baselineKey(sub), JSON.stringify({
      revision,
      fingerprint: stateFingerprint(payload),
      version: configVersionOf(payload),
    } satisfies SyncBaseline))
  } catch { /* 隐私模式/配额失败时退化为「无基线」，冲突判定更保守但不会丢数据 */ }
}

function apiRoot(): string {
  return cloudConfig().apiBase.replace(/\/+$/, '')
}

function stateUrl(): string {
  return `${apiRoot()}/v1/configs/${NAV_TOOL_ID}/${NAV_STATE_KEY}`
}

async function account(): Promise<{ sub: string; token: string } | null> {
  try {
    if (!(await isAuthenticated())) return null
    const sub = await currentSub()
    if (!sub) return null
    const token = (await currentAccessToken()) ?? ''
    return { sub, token }
  } catch {
    return null
  }
}

async function headers(sub: string, token: string): Promise<Record<string, string>> {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-User-Sub': sub,
  }
  if (token) h.Authorization = `Bearer ${token}`
  return h
}

/** 解析统一错误体 {error, message, detail:{expected,actual}}。 */
async function errorOf(resp: Response): Promise<{ code: string; message: string; actual?: number }> {
  try {
    const body = (await resp.json()) as {
      error?: string; message?: string; detail?: { actual?: number }
    }
    return {
      code: body.error ?? 'HTTP_ERROR',
      message: body.message ?? `请求失败（${resp.status}）`,
      actual: typeof body.detail?.actual === 'number' ? body.detail.actual : undefined,
    }
  } catch {
    return { code: 'HTTP_ERROR', message: `请求失败（${resp.status}）` }
  }
}

async function fetchRecord(a: { sub: string; token: string }): Promise<
  { kind: 'ok'; rec: RecordResponse } | { kind: 'empty' } | { kind: 'error'; message: string }
> {
  try {
    const resp = await fetch(stateUrl(), { method: 'GET', headers: await headers(a.sub, a.token) })
    if (resp.status === 404) return { kind: 'empty' }
    if (!resp.ok) {
      const err = await errorOf(resp)
      return { kind: 'error', message: err.message }
    }
    return { kind: 'ok', rec: (await resp.json()) as RecordResponse }
  } catch (e) {
    return { kind: 'error', message: (e as Error)?.message || '网络请求失败' }
  }
}

/**
 * 构造上传体：value 里已经带 syncVersion/savedAt；请求顶层再显式带
 * version 与 savedAt，方便后端日志/网关排查（后端对额外字段忽略，不解析 value）。
 */
function uploadBody(state: NavState, expectedRevision: number): Record<string, unknown> {
  return {
    value: state,
    expected_revision: expectedRevision,
    schema_version: Number(state.version) || 1,
    version: configVersionOf(state),
    savedAt: savedAtOf(state),
    updated_by_device: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 128) : null,
  }
}

function conflictOf(
  local: NavState,
  remote: NavState,
  remoteRevision: number,
): NavSyncConflict {
  return {
    local,
    remote,
    remoteRevision,
    localRevision: lastRevision,
    localVersion: configVersionOf(local),
    remoteVersion: configVersionOf(remote),
    localSavedAt: savedAtOf(local),
    remoteSavedAt: savedAtOf(remote),
  }
}

async function put(
  a: { sub: string; token: string },
  state: NavState,
  expectedRevision: number,
): Promise<{ ok: true; rec: RecordResponse; fingerprint: string } | { ok: false; message: string; conflict?: NavSyncConflict }> {
  const payload = stripDeviceState(state)
  const fingerprint = stateFingerprint(payload)
  try {
    const resp = await fetch(stateUrl(), {
      method: 'PUT',
      headers: await headers(a.sub, a.token),
      body: JSON.stringify(uploadBody(payload, expectedRevision)),
    })
    if (!resp.ok) {
      const err = await errorOf(resp)
      if (resp.status === 409) {
        const latest = await fetchRecord(a)
        if (latest.kind === 'ok') {
          const remoteState = normalizeState(latest.rec.value)
          return {
            ok: false,
            message: '云端刚被其他设备更新，已重新拉取，请重新选择合并或覆盖',
            conflict: conflictOf(payload, remoteState, latest.rec.revision),
          }
        }
      }
      return { ok: false, message: err.message }
    }
    const rec = (await resp.json()) as RecordResponse
    lastRevision = rec.revision
    writeBaseline(a.sub, payload, rec.revision)
    return { ok: true, rec, fingerprint }
  } catch (e) {
    return { ok: false, message: (e as Error)?.message || '网络请求失败' }
  }
}

export function createNavCloudAdapter(): NavCloudAdapter {
  return {
    async available() {
      return (await account()) !== null
    },
    async describe() {
      const a = await account()
      return a ? `已登录（${a.sub.slice(0, 8)}…）· 云端同步已开启` : '未登录 · 仅本地存储'
    },
    revision() {
      return lastRevision
    },
    acknowledge(revision: number) {
      if (Number.isFinite(revision) && revision >= 0) lastRevision = revision
    },
    async markSynced(state: NavState, revision: number) {
      const a = await account()
      if (!a) return
      lastRevision = revision
      writeBaseline(a.sub, state, revision)
    },

    async push(state: NavState, options: NavPushOptions = {}): Promise<NavSyncResult> {
      const a = await account()
      if (!a) return { ok: false, message: '未登录，数据仅保存在本机' }
      // 分类选择是设备本地视图状态：上传前归一为第一个分类。
      const payload = stripDeviceState(state)
      const fingerprint = stateFingerprint(payload)
      const baseline = readBaseline(a.sub)
      const localDirty = !baseline || baseline.fingerprint !== fingerprint

      // —— 强制上传前拉取：不能靠本地 hash 或 409 重试覆盖云端 ——
      let preflightRevision: number | undefined
      let remoteChanged = false
      const remote = await fetchRecord(a)
      if (remote.kind === 'error') return { ok: false, message: remote.message }
      if (remote.kind === 'empty') {
        lastRevision = 0
        preflightRevision = 0
        remoteChanged = !!baseline && baseline.revision > 0
      } else {
        const remoteState = normalizeState(remote.rec.value)
        lastRevision = remote.rec.revision
        preflightRevision = remote.rec.revision
        remoteChanged = !baseline || remote.rec.revision !== baseline.revision
        if (stateFingerprint(remoteState) === fingerprint) {
          writeBaseline(a.sub, payload, remote.rec.revision)
          return {
            ok: true,
            skipped: true,
            message: '内容与云端一致，跳过上传',
            revision: remote.rec.revision,
          }
        }
        // 本机和云端都改过 → 必须由用户选择合并/取舍，绝不让旧设备直接覆盖
        if (remoteChanged && localDirty) {
          return {
            ok: false,
            message: '云端配置已更新，需要先合并或确认覆盖',
            revision: remote.rec.revision,
            conflict: conflictOf(payload, remoteState, remote.rec.revision),
          }
        }
        // 本机没改过、云端更新 → 只提示调用方拉取，不上传
        if (remoteChanged && !localDirty) {
          return {
            ok: true,
            skipped: true,
            remoteOnly: true,
            message: '本机无改动，云端有新版本，请拉取',
            revision: remote.rec.revision,
          }
        }
      }

      // 到这里只剩「本机有未同步改动且云端未变」或「云端为空」→ 可以上传
      if (!localDirty) {
        return { ok: true, skipped: true, message: '本机与云端均无变化', revision: lastRevision }
      }
      const expected = preflightRevision ?? options.expectedRevision ?? lastRevision
      const result = await put(a, payload, expected)
      if (!result.ok) return { ok: false, message: result.message, conflict: result.conflict }
      lastRevision = result.rec.revision
      return { ok: true, message: '已同步到云端', revision: result.rec.revision }
    },

    async commit(state: NavState, expectedRevision: number): Promise<NavSyncResult> {
      const a = await account()
      if (!a) return { ok: false, message: '未登录，数据仅保存在本机' }
      const result = await put(a, state, expectedRevision)
      if (!result.ok) return { ok: false, message: result.message, conflict: result.conflict }
      return { ok: true, message: '已同步到云端', revision: result.rec.revision }
    },

    async pull(): Promise<NavSyncResult> {
      const a = await account()
      if (!a) return { ok: false, message: '未登录，数据仅保存在本机' }
      const remote = await fetchRecord(a)
      if (remote.kind === 'empty') return { ok: true, message: '云端暂无数据' }
      if (remote.kind === 'error') return { ok: false, message: remote.message }
      // pull 不擅自改 lastRevision：由调用方比较版本后决定是否采用。
      return {
        ok: true,
        message: '已拉取云端配置',
        revision: remote.rec.revision,
        payload: normalizeState(remote.rec.value),
      }
    },
  }
}

export const navCloud = createNavCloudAdapter()
