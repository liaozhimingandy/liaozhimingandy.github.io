/**
 * 零知识同步的纯逻辑层（无 DOM / 无网络 / 无 React，可在 Node 直接测试）。
 *
 * 职责：
 *  1. buildCloudBlob：把本地密封结构打包成不透明 blob（绝不含明文/密钥）；
 *  2. parseCloudBlob：严格校验远端 blob 结构，防云端被污染后污染本地库；
 *  3. mergeStoredItems：跨设备逐条合并密文（按条目 updatedAt 取新），
 *     这是「多端同时编辑」不丢数据的关键 —— 各设备的 rev 计数器互不可比，
 *     只能用条目级时间戳判定新旧；
 *  4. decidePush / decidePull：基于后端 revision 的乐观锁判据；
 *  5. applyCloudBlob：远端 blob 落盘（经 StorageAdapter）。
 */
import { curRev, getAccount, getItems, setAccount, setItems, setRev } from './storage'
import type { StorageAdapter } from './storage'
import type { Account, StoredItems } from './types'
import { CLOUD_FORMAT, CLOUD_SCHEMA, type CloudVaultBlob, type RemoteSummary } from './cloudTypes'

export class BlobError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BlobError'
  }
}

/**
 * 内容签名：用于判重，避免「相同内容重复上传」把后端 revision 无谓 +1。
 *
 * 关键：排除 savedAt。savedAt 只是「上传时间戳」而非保险库内容，每次打包都变；
 * 若纳入比较，签名永远不等，判重永远失效。这里只覆盖 fmt/schema/rev/account/items
 * 这些真正决定内容的部分。同一份内容无论何时打包，签名恒定（确定性 FNV-1a，零依赖）。
 */
export function blobContentSig(blob: CloudVaultBlob): string {
  const { savedAt: _omit, ...content } = blob
  const json = JSON.stringify(content)
  let h = 0x811c9dc5
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/** 把本地密封结构打包成云端不透明 blob。明文条目不参与，只搬密文。 */
export function buildCloudBlob(
  account: Account,
  items: StoredItems,
  rev: number,
  savedAt: number = Date.now(),
): CloudVaultBlob {
  return {
    fmt: CLOUD_FORMAT,
    schema: CLOUD_SCHEMA,
    savedAt,
    rev,
    // 结构化拷贝，避免后续本地内存改动意外影响待上传对象
    account: JSON.parse(JSON.stringify(account)) as Account,
    items: JSON.parse(JSON.stringify(items)) as StoredItems,
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

/** 严格校验远端 blob：结构损坏 / 版本不兼容 / 混入明文一律拒绝，绝不写进本地库。 */
export function parseCloudBlob(value: unknown): CloudVaultBlob {
  if (!isPlainObject(value)) throw new BlobError('云端数据不是对象')
  if (value.fmt !== CLOUD_FORMAT) throw new BlobError('不是锦囊的云端数据格式')
  if (value.schema !== CLOUD_SCHEMA) {
    throw new BlobError(`云端数据版本不兼容（schema=${String(value.schema)}）`)
  }
  if (!Number.isSafeInteger(value.rev) || (value.rev as number) < 0) {
    throw new BlobError('云端逻辑时钟 rev 非法')
  }
  if (!Number.isSafeInteger(value.savedAt)) throw new BlobError('云端保存时间非法')
  const a = value.account
  if (!isPlainObject(a) || a.app !== 'safekeep-local' || !a.wrapped || !a.salt || !a.kdf || !a.recovery) {
    throw new BlobError('云端账户密封结构损坏')
  }
  const items = value.items
  if (!isPlainObject(items)) throw new BlobError('云端条目集合损坏')
  for (const [id, raw] of Object.entries(items)) {
    if (!isPlainObject(raw)) throw new BlobError(`条目 ${id} 结构损坏`)
    if (typeof raw.iv !== 'string' || typeof raw.ct !== 'string') {
      throw new BlobError(`条目 ${id} 缺少密文字段`)
    }
  }
  return {
    fmt: CLOUD_FORMAT,
    schema: value.schema,
    savedAt: value.savedAt as number,
    rev: value.rev as number,
    account: a as unknown as Account,
    items: items as unknown as StoredItems,
  }
}

/**
 * 账户指纹：只取「决定能否互相解密」的密封字段。
 * salt / wrapped / recovery 任一不同，就代表是两个不同的保险库（主密码不同）。
 */
export function accountFingerprint(account: Account): string {
  const w = account.wrapped
  const r = account.recovery
  return JSON.stringify([
    account.salt,
    w?.iv ?? '',
    w?.ct ?? '',
    r?.salt ?? '',
    r?.iv ?? '',
    r?.ct ?? '',
  ])
}

/**
 * 两个账户是否指向同一个保险库（可互相解密）。
 *
 * 判据是「能不能拿到同一把 vaultKey」：
 *  - 主密码包裹块一致（salt + wrapped）→ 同一把钥匙；
 *  - 恢复码包裹块一致 → 同一把钥匙（哪怕两台设备设了不同的主密码）。
 * 任一成立即可合并；都不成立说明是两个独立保险库，交给用户裁决，绝不自动覆盖。
 */
export function sameAccount(a: Account | null, b: Account | null): boolean {
  if (!a || !b) return false
  const masterSame = a.salt === b.salt
    && a.wrapped?.iv === b.wrapped?.iv
    && a.wrapped?.ct === b.wrapped?.ct
  const recoverySame = a.recovery?.salt === b.recovery?.salt
    && a.recovery?.iv === b.recovery?.iv
    && a.recovery?.ct === b.recovery?.ct
  return masterSame || recoverySame
}

function updatedAtOf(rec: { updatedAt?: number } | undefined): number {
  const v = rec?.updatedAt
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

/**
 * 跨设备逐条合并密文：同一条目以 updatedAt 更新的那份为准。
 *
 * 为什么不整块覆盖：各设备的本地 rev 计数器互不可比（都从 1 开始），
 * 整块覆盖会把「另一台设备刚加的条目」连同「本机更新的条目」一起抹掉。
 * 逐条合并后，两端条目集合取并集，各自的新修改都保留。
 *
 * 注意 merged 保留「只在本地存在」的条目 —— 它们随后会被推回云端，
 * 使云端最终收敛到两端并集。
 */
export function mergeStoredItems(
  local: StoredItems,
  remote: StoredItems,
): { items: StoredItems; fromRemote: number; changed: boolean } {
  const merged: StoredItems = { ...local }
  let fromRemote = 0
  for (const [id, r] of Object.entries(remote)) {
    const l = local[id]
    if (!l) {
      merged[id] = r
      fromRemote++
      continue
    }
    if (updatedAtOf(r) > updatedAtOf(l)) {
      merged[id] = r
      fromRemote++
    }
  }
  return { items: merged, fromRemote, changed: fromRemote > 0 }
}

/** 两份条目集合是否完全一致（比较 id + 密文 + 墓碑标记）。 */
export function sameItems(a: StoredItems, b: StoredItems): boolean {
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  if (ka.length !== kb.length) return false
  for (const id of ka) {
    const x = a[id]
    const y = b[id]
    if (!x || !y) return false
    if (x.iv !== y.iv || x.ct !== y.ct || !!x.deleted !== !!y.deleted) return false
  }
  return true
}

export type PushDecision =
  | { kind: 'create' }                 // 云端无此记录，expected_revision=0
  | { kind: 'update'; base: number }   // 与上次同步版本一致，可 CAS 更新
  | { kind: 'stale'; remote: number; local: number } // 云端被其他端更新过，须先拉取

/**
 * 上传前判据：用「上次成功同步时记录的后端 revision」判断云端是否被别的设备改过。
 * localCloudRevision=0 且云端有记录 => stale（本机从未同步，不能盲目覆盖）。
 */
export function decidePush(
  remoteRevision: number | null,
  localCloudRevision: number,
): PushDecision {
  if (remoteRevision === null) return { kind: 'create' }
  if (remoteRevision === localCloudRevision) return { kind: 'update', base: remoteRevision }
  return { kind: 'stale', remote: remoteRevision, local: localCloudRevision }
}

export type PullDecision =
  | { kind: 'up-to-date' }   // 两端逻辑时钟一致
  | { kind: 'apply' }        // 云端更新，可应用
  | { kind: 'older' }        // 云端比本地旧，应用会回退，须显式确认

/** 下载前判据：比较 blob.rev 与本地 sk.rev（条目级逻辑时钟）。 */
export function decidePull(remoteRev: number, localRev: number): PullDecision {
  if (remoteRev === localRev) return { kind: 'up-to-date' }
  if (remoteRev < localRev) return { kind: 'older' }
  return { kind: 'apply' }
}

/** 远端 blob 覆盖本地（账户 + 条目密文 + 逻辑时钟）。 */
export function applyCloudBlob(store: StorageAdapter, blob: CloudVaultBlob): Account {
  setAccount(store, blob.account)
  setItems(store, blob.items)
  setRev(store, blob.rev)
  return blob.account
}

/** 只落地条目密文（账户不变，用于同库合并）。 */
export function applyMergedItems(store: StorageAdapter, items: StoredItems, rev: number): void {
  setItems(store, items)
  if (rev > curRev(store)) setRev(store, rev)
}

/** 采集本地密封结构快照，用于生成远端摘要前的对比（不返回明文）。 */
export function snapshotLocal(store: StorageAdapter): { rev: number; itemCount: number; hasAccount: boolean } {
  return {
    rev: curRev(store),
    itemCount: Object.keys(getItems(store)).length,
    hasAccount: !!getAccount(store),
  }
}

/** 由远端记录生成 UI 摘要。 */
export function toRemoteSummary(
  exists: boolean,
  blob: CloudVaultBlob | null,
  meta: { revision: number; updatedAt: string; device: string | null } | null,
): RemoteSummary {
  if (!exists || !blob || !meta) {
    return {
      exists: false, revision: 0, blobRev: 0, itemCount: 0,
      updatedAt: '', device: null, savedAt: 0,
    }
  }
  return {
    exists: true,
    revision: meta.revision,
    blobRev: blob.rev,
    itemCount: Object.keys(blob.items).length,
    updatedAt: meta.updatedAt,
    device: meta.device,
    savedAt: blob.savedAt,
  }
}
