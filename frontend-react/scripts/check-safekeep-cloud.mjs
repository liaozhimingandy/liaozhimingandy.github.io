#!/usr/bin/env node
/**
 * 锦囊云同步纯逻辑自检（零依赖：只用项目已装的 typescript 转译 + node:assert）。
 *
 * 覆盖跨设备合并、墓碑、blob 解析严格性、内容签名、账户一致性、CAS 判据等
 * 容易回归的判定逻辑。运行：npm run check:cloud
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const srcRoot = join(here, '..', 'src', 'core', 'services', 'safekeep')
const outDir = join(tmpdir(), 'safekeep-cloud-check')
const files = ['cloudBlob.ts', 'cloudTypes.ts', 'storage.ts', 'types.ts']

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'package.json'), '{"type":"commonjs"}\n')
for (const file of files) {
  const source = require('node:fs').readFileSync(join(srcRoot, file), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: file,
  })
  writeFileSync(join(outDir, file.replace(/\.ts$/, '.js')), outputText)
}

const blob = require(join(outDir, 'cloudBlob.js'))
const storage = require(join(outDir, 'storage.js'))

const acct = (salt) => ({
  v: 1, app: 'safekeep-local', mode: 'local', createdAt: 1,
  salt, kdf: { alg: 'PBKDF2-SHA256', iterations: 600000 },
  wrapped: { iv: 'iv-' + salt, ct: 'ct-' + salt },
  recovery: { salt: 'rs-' + salt, iv: 'riv-' + salt, ct: 'rct-' + salt },
  lastBackupAt: null,
})
const rec = (id, ct, updatedAt, deleted = false) => ({
  id, rev: 1, iv: 'iv-' + id, ct, deleted, ...(updatedAt === undefined ? {} : { updatedAt }),
})

const checks = []
const check = (name, fn) => checks.push([name, fn])

check('同一条目：远端更新则取远端', () => {
  const r = blob.mergeStoredItems({ a: rec('a', 'old', 100) }, { a: rec('a', 'new', 200) })
  assert.equal(r.items.a.ct, 'new')
  assert.equal(r.fromRemote, 1)
  assert.equal(r.changed, true)
})

check('同一条目：远端更旧则保留本地', () => {
  const r = blob.mergeStoredItems({ a: rec('a', 'new', 200) }, { a: rec('a', 'old', 100) })
  assert.equal(r.items.a.ct, 'new')
  assert.equal(r.fromRemote, 0)
  assert.equal(r.changed, false)
})

check('两端各自新增：取并集', () => {
  const r = blob.mergeStoredItems({ a: rec('a', 'la', 100) }, { b: rec('b', 'rb', 100) })
  assert.deepEqual(Object.keys(r.items).sort(), ['a', 'b'])
  assert.equal(r.fromRemote, 1)
})

check('旧记录无 updatedAt：视为最旧，同值保留本地', () => {
  const r = blob.mergeStoredItems({ a: rec('a', 'local') }, { a: rec('a', 'remote') })
  assert.equal(r.items.a.ct, 'local')
  assert.equal(r.fromRemote, 0)
})

check('墓碑（彻底删除）压过旧的存活密文', () => {
  const local = { a: { id: 'a', rev: 2, iv: '', ct: '', deleted: true, updatedAt: 300 } }
  const r = blob.mergeStoredItems(local, { a: rec('a', 'live', 200) })
  assert.equal(r.items.a.deleted, true)
  assert.equal(r.items.a.ct, '')
})

check('sameItems：密文不同即视为不同', () => {
  const a = { x: rec('x', 'c', 1) }
  assert.equal(blob.sameItems(a, { x: rec('x', 'c', 1) }), true)
  assert.equal(blob.sameItems(a, { x: rec('x', 'd', 1) }), false)
  assert.equal(blob.sameItems(a, {}), false)
})

check('内容签名：忽略 savedAt，随内容变化', () => {
  const account = acct('s1')
  const items = { a: rec('a', 'c', 1) }
  assert.equal(
    blob.blobContentSig(blob.buildCloudBlob(account, items, 3, 1000)),
    blob.blobContentSig(blob.buildCloudBlob(account, items, 3, 2000)),
  )
  assert.notEqual(
    blob.blobContentSig(blob.buildCloudBlob(account, items, 3, 1000)),
    blob.blobContentSig(blob.buildCloudBlob(account, { a: rec('a', 'c2', 1) }, 3, 1000)),
  )
})

check('blob 解析：结构非法一律拒绝', () => {
  const good = blob.buildCloudBlob(acct('s1'), { a: rec('a', 'c', 1) }, 3)
  assert.equal(blob.parseCloudBlob(JSON.parse(JSON.stringify(good))).items.a.id, 'a')
  assert.throws(() => blob.parseCloudBlob({ ...good, fmt: 'other' }), /不是锦囊的云端数据格式/)
  assert.throws(() => blob.parseCloudBlob({ ...good, items: { a: { id: 'a' } } }), /缺少密文字段/)
  assert.throws(() => blob.parseCloudBlob(null), /不是对象/)
})

check('账户一致性：密封字段相同才是同一个保险库', () => {
  assert.equal(blob.sameAccount(acct('s1'), acct('s1')), true)
  assert.equal(blob.sameAccount(acct('s1'), acct('s2')), false)
  assert.equal(blob.sameAccount(acct('s1'), null), false)
})

check('账户一致性：主密码不同但恢复码相同仍是同一把钥匙', () => {
  const a = acct('s1')
  const b = acct('s2')
  b.recovery = a.recovery // 同一把恢复码包裹同一把 vaultKey
  assert.equal(blob.sameAccount(a, b), true)
})

check('账户一致性：只刷新恢复码不影响同一保险库判定', () => {
  const a = acct('s1')
  const b = acct('s1')
  b.recovery = { salt: 'rs-new', iv: 'riv-new', ct: 'rct-new' }
  assert.equal(blob.sameAccount(a, b), true, '主密码包裹块没变，仍是同一个保险库')
})

check('落盘：合并结果写回本地，逻辑时钟取较大值', () => {
  const store = storage.memoryStorage()
  storage.setAccount(store, acct('s1'))
  storage.setItems(store, { a: rec('a', 'ctA', 100) })
  storage.setRev(store, 5)
  blob.applyMergedItems(store, { ...storage.getItems(store), c: rec('c', 'ctC', 100) }, 9)
  assert.equal(storage.curRev(store), 9)
  assert.ok(storage.getItems(store).c)
  const snap = blob.snapshotLocal(store)
  assert.equal(snap.hasAccount, true)
  assert.equal(snap.itemCount, 2)
})

check('CAS 判据：创建 / 更新 / 陈旧', () => {
  assert.equal(blob.decidePush(null, 0).kind, 'create')
  assert.equal(blob.decidePush(4, 4).kind, 'update')
  assert.equal(blob.decidePush(5, 4).kind, 'stale')
  assert.equal(blob.decidePull(5, 5).kind, 'up-to-date')
  assert.equal(blob.decidePull(6, 5).kind, 'apply')
  assert.equal(blob.decidePull(4, 5).kind, 'older')
})

let failed = 0
for (const [name, fn] of checks) {
  try {
    fn()
    console.log(`  ✓ ${name}`)
  } catch (e) {
    failed++
    console.error(`  ✗ ${name}\n    ${e.message}`)
  }
}
rmSync(outDir, { recursive: true, force: true })
if (failed) {
  console.error(`\n❌ 锦囊云同步自检失败：${failed}/${checks.length} 项未通过`)
  process.exit(1)
}
console.log(`\n✅ 锦囊云同步自检通过：${checks.length}/${checks.length} 项`)
