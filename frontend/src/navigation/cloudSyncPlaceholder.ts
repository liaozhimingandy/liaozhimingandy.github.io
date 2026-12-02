/**
 * 导航首页云端同步适配器：后端 tool_configs 公共配置表（零迁移复用既有接口）。
 *
 * 端点（对齐 backend /v1/configs/{tool_id}/{key}，CAS 乐观锁）：
 *   GET  /v1/configs/nav_home/state -> { value, revision, ... }（404 = 云端无数据）
 *   PUT  /v1/configs/nav_home/state -> body { value, expected_revision, schema_version, updated_by_device }
 *
 * 同步策略（版本号优先 LWW）：
 *  - localStorage 是即时主存储，云端 tool_configs 是跨设备通道；
 *  - revision（后端递增整数）是唯一权威版本号；schema_version 只是 value 结构版本，
 *    savedAt 只是本地落盘时间，二者都不能用来判断「谁更新」；
 *  - push 用 lastRevision 做 CAS，409 冲突取响应里的 actual 重试（本地优先覆盖）；
 *  - pull 返回 revision + payload，但不擅自改 lastRevision：由调用方比较版本后决定是否采用；
 *  - 未登录 / 网络失败一律静默降级为纯本地模式，绝不阻断页面。
 *
 * 身份：复用 Logto 登录态（services/auth/logto.ts）；请求带 X-User-Sub（passthrough 模式）
 * 与 Bearer token（logto 模式后端校验），与 services/cloud/client.ts 同一约定。
 */
import { cloudConfig } from '@/config.ts'
import { isAuthenticated, currentAccessToken, currentSub } from '@/services/auth/logto.ts'
import { normalizeState } from './storage.ts'
import { stateFingerprint, stripDeviceState } from './syncFingerprint.ts'
import type { NavState } from './types.ts'

// tool_id 必须与 portal_apps.code（NAV_HOME）的小写形式一致（下划线，非连字符）：
// configs 准入校验按 code 查（get_by_code 会 upper），'nav-home' 会 TOOL_NOT_FOUND。
export const NAV_TOOL_ID = 'nav_home'
export const NAV_STATE_KEY = 'state'

export interface NavSyncResult {
  ok: boolean
  message: string
  /** 云端 revision（push 成功 / pull 到数据时填充） */
  revision?: number
  /** pull 到的归一化状态 */
  payload?: NavState
  /** true = 内容与上次推送一致，本次跳过了真实 PUT */
  skipped?: boolean
}

export interface NavCloudAdapter {
  /** 当前是否具备同步条件（已登录） */
  available(): Promise<boolean>
  /** 账号展示信息 */
  describe(): Promise<string>
  push(state: NavState): Promise<NavSyncResult>
  /** 只读拉取：不修改本地 CAS 基线，交由调用方按 revision 决策 */
  pull(): Promise<NavSyncResult>
  /** 当前已知云端版本（push 成功后更新；用于「以最新版本为准」比较） */
  revision(): number
  /** 确认采用某个远端版本后，把它设为后续 push 的 CAS 基线 */
  acknowledge(revision: number): void
  /** 从云端恢复后登记内容指纹：恢复写回不再被视为新变更重复推送 */
  markSynced(state: NavState): void
}

interface RecordResponse {
  value: unknown
  revision: number
  updated_at?: string
  updated_by_device?: string | null
}

/** 最近一次 push/pull 已知的云端 revision（CAS 期望值）。 */
let lastRevision = 0
/** 最近一次成功推送（或从云端恢复）的内容指纹：内容没变就跳过 PUT，revision 不虚增。 */
let lastPushedFingerprint: string | null = null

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
    // access token 拿不到不阻塞同步：passthrough 后端只认 X-User-Sub；
    // logto 模式会 401，错误经 push 结果可见，好过静默放弃同步。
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
  if (token) h.Authorization = `Bearer ${token}` // token 拿不到时省略，交由后端鉴权模式裁决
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
    markSynced(state: NavState) {
      // 从云端恢复的内容视为「已推送基线」：随后的恢复写回（savedAt 变化）
      // 指纹一致，不会被误判成新变更再次推送。
      lastPushedFingerprint = stateFingerprint(state)
    },
    async push(state: NavState): Promise<NavSyncResult> {
      const a = await account()
      if (!a) return { ok: false, message: '未登录，数据仅保存在本机' }
      // 分类选择（activeBoardId）是设备本地视图状态，不上云：推送前归一到第一个
      // 分类，避免 A 设备选中的分类经云端同步把 B 设备从它正在看的分类上拽走。
      const payload = stripDeviceState(state)
      // 内容判重：与上次推送/恢复的内容指纹一致就跳过真实 PUT（savedAt、
      // activeBoardId 等易变/本地字段不参与指纹），页面刷新、切分类、
      // 维护任务回写不再虚增云端 revision。
      const fingerprint = stateFingerprint(payload)
      if (fingerprint === lastPushedFingerprint) {
        return { ok: true, message: '内容无变化，跳过推送', revision: lastRevision, skipped: true }
      }
      const body = {
        value: payload,
        expected_revision: lastRevision,
        schema_version: Number(state.version) || 1,
        updated_by_device: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 128) : null,
      }
      let resp = await fetch(stateUrl(), {
        method: 'PUT',
        headers: await headers(a.sub, a.token),
        body: JSON.stringify(body),
      })
      // 乐观锁冲突：云端版本更新 → 取 actual 重试一次（本地优先，覆盖云端）。
      // 兜底：actual 缺失或为 0 时（旧版后端 RLS 上下文随事务回滚失效会导致
      // actual=0 假冲突），主动 GET 探测云端真实 revision 后再重试。
      if (resp.status === 409) {
        const err = await errorOf(resp)
        if (typeof err.actual === 'number' && err.actual > 0) {
          lastRevision = err.actual
        } else {
          try {
            const probe = await fetch(stateUrl(), { method: 'GET', headers: await headers(a.sub, a.token) })
            if (probe.ok) {
              const rec = (await probe.json()) as RecordResponse
              lastRevision = rec.revision
            } else if (probe.status === 404) {
              lastRevision = 0 // 云端已无记录：按首次创建重试
            }
          } catch { /* 探测失败走原响应的错误信息 */ }
        }
        resp = await fetch(stateUrl(), {
          method: 'PUT',
          headers: await headers(a.sub, a.token),
          body: JSON.stringify({ ...body, expected_revision: lastRevision }),
        })
      }
      if (!resp.ok) {
        const err = await errorOf(resp)
        return { ok: false, message: err.message }
      }
      const rec = (await resp.json()) as RecordResponse
      lastRevision = rec.revision
      lastPushedFingerprint = fingerprint
      return { ok: true, message: '已同步到云端', revision: rec.revision }
    },
    async pull(): Promise<NavSyncResult> {
      const a = await account()
      if (!a) return { ok: false, message: '未登录，数据仅保存在本机' }
      const resp = await fetch(stateUrl(), {
        method: 'GET',
        headers: await headers(a.sub, a.token),
      })
      if (resp.status === 404) return { ok: true, message: '云端暂无数据' }
      if (!resp.ok) {
        const err = await errorOf(resp)
        return { ok: false, message: err.message }
      }
      const rec = (await resp.json()) as RecordResponse
      // 关键：pull 不更新 lastRevision。调用方要先比较「云端版本 > 本地已知版本」才采用，
      // 否则每次定时拉取都会把基线顶到远端值，版本比较形同虚设。
      // 云端数据同样走 normalizeState 收敛：脏字段降级，绝不白屏
      return { ok: true, message: '已拉取云端配置', revision: rec.revision, payload: normalizeState(rec.value) }
    },
  }
}

export const navCloud = createNavCloudAdapter()
