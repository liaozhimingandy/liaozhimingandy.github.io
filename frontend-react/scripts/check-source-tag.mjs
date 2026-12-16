#!/usr/bin/env node
/**
 * 出站链接来源标记（utm_source）自检（零依赖：项目已装的 typescript 转译 + node:assert）。
 *
 * 覆盖动态域名、无 window 兜底、已有 utm 不覆盖（大小写不敏感）、非 http 原样返回等
 * 容易回归的判定逻辑。运行：npm run check:utm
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
const srcFile = join(here, '..', 'src', 'core', 'services', 'portal', 'sourceTag.ts')
const outDir = join(tmpdir(), 'source-tag-check')

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'package.json'), '{"type":"commonjs"}\n')
const source = require('node:fs').readFileSync(srcFile, 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  fileName: 'sourceTag.ts',
})
writeFileSync(join(outDir, 'sourceTag.js'), outputText)
const tag = require(join(outDir, 'sourceTag.js'))

// 模拟浏览器 hostname
const setHost = (hostname) => {
  globalThis.window = { location: { hostname } }
}
const clearHost = () => { delete globalThis.window }

const checks = []
const check = (name, fn) => checks.push([name, fn])

check('无 window 环境回退默认域名 alsoapp.com', () => {
  clearHost()
  assert.equal(tag.currentUtmSource(), 'alsoapp.com')
})

check('当前域名为 openaim.cn 时utm_source 取 openaim.cn', () => {
  setHost('openaim.cn')
  assert.equal(tag.currentUtmSource(), 'openaim.cn')
  const out = new URL(tag.withSourceTag('https://target.com/page'))
  assert.equal(out.searchParams.get('utm_source'), 'openaim.cn')
})

check('go.openaim.cn 收敛到一级域名 openaim.cn', () => {
  setHost('go.openaim.cn')
  assert.equal(tag.currentUtmSource(), 'openaim.cn')
  const out = new URL(tag.withSourceTag('https://target.com'))
  assert.equal(out.searchParams.get('utm_source'), 'openaim.cn')
})

check('www.alsoapp.com 收敛到 alsoapp.com（去 www）', () => {
  setHost('www.alsoapp.com')
  const out = new URL(tag.withSourceTag('https://target.com'))
  assert.equal(out.searchParams.get('utm_source'), 'alsoapp.com')
})

check('二级公共后缀保留三段：www.baidu.com.cn -> baidu.com.cn', () => {
  setHost('www.baidu.com.cn')
  assert.equal(tag.currentUtmSource(), 'baidu.com.cn')
})

check('IP 与 localhost 原样返回', () => {
  setHost('8.134.58.183')
  assert.equal(tag.currentUtmSource(), '8.134.58.183')
  setHost('localhost')
  assert.equal(tag.currentUtmSource(), 'localhost')
})

check('已有 utm_source 则不覆盖原链接', () => {
  setHost('openaim.cn')
  const original = 'https://target.com/?utm_source=mycampaign'
  assert.equal(tag.withSourceTag(original), original)
})

check('已有大写 UTM_SOURCE 同样不重复添加（大小写不敏感）', () => {
  setHost('openaim.cn')
  const original = 'https://target.com/?UTM_SOURCE=mycampaign'
  assert.equal(tag.withSourceTag(original), original)
})

check('保留原有查询参数且不添加 utm_medium', () => {
  setHost('openaim.cn')
  const out = new URL(tag.withSourceTag('https://target.com/a?x=1&y=2'))
  assert.equal(out.searchParams.get('x'), '1')
  assert.equal(out.searchParams.get('y'), '2')
  assert.equal(out.searchParams.get('utm_source'), 'openaim.cn')
  assert.equal(out.searchParams.has('utm_medium'), false)
})

check('非 http(s) 链接原样返回（mailto/相对路径/javascript）', () => {
  setHost('openaim.cn')
  for (const url of ['mailto:a@b.com', '/apps/home', 'javascript:void(0)', '#anchor']) {
    assert.equal(tag.withSourceTag(url), url)
  }
})

check('非法 URL 原样返回不抛异常', () => {
  setHost('openaim.cn')
  assert.equal(tag.withSourceTag('http://'), 'http://')
})

clearHost()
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
  console.error(`\n❌ 来源标记自检失败：${failed}/${checks.length} 项未通过`)
  process.exit(1)
}
console.log(`\n✅ 来源标记自检通过：${checks.length}/${checks.length} 项`)
