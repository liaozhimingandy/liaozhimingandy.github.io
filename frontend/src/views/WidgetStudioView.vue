<script setup lang="ts">
/**
 * Widget Studio：开发、预览、上传与版本管理。
 *
 * 当前主路径是 `.widget` 单文件 SFC：
 *  - 源码编辑器里写 template / script / config / style / manifest；
 *  - 预览用仓库同一个 SFC 编译器在 Studio 宿主内编译并挂载；
 *  - 已有的自包含 ESM/JS 组件包仍保留 iframe 沙箱预览，历史版本可继续载入。
 *
 * 安全边界：
 *  - 历史 raw 脚本仍放在 sandbox="allow-scripts" 的 iframe 中（无 same-origin）；
 *  - SFC 预览只用于开发宿主，发布时前端编译成 function 产物并存档；
 *  - 服务端只保存源码、编译产物与 sha256，不执行、不编译。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StudioSfcPreview from '@/views/StudioSfcPreview.vue'
import { compileWidgetSfc } from '@/widget-sfc/compiler.ts'
import clockExample from '@/widget-studio/examples/clock.widget?raw'
import todoExample from '@/widget-studio/examples/todo.widget?raw'
import { cloudConfig } from '@/config.ts'
import {
  createVersion, createWidget, deleteWidget, downloadScript, getWidget,
  listMyWidgets, patchWidget, publishVersion,
  type WidgetManifest, type WidgetPackage, type WidgetVersion,
} from '@/services/widgets.ts'

type StudioTheme = 'light' | 'dark'
const THEME_KEY = 'also.widget-studio.theme'

const router = useRouter()
/** 平台主题：首次进入默认亮色；用户切换后记住选择。 */
const theme = ref<StudioTheme>('light')
const packages = ref<WidgetPackage[]>([])
const selected = ref<WidgetPackage | null>(null)
const versions = ref<WidgetVersion[]>([])
const loading = ref(false)
const busy = ref('')
const error = ref('')
const notice = ref('')

const tab = ref<'code' | 'manifest'>('code')
const form = reactive({
  slug: 'my-widget',
  name: '我的小组件',
  description: '',
  author_name: '',
  visibility: 'private' as 'private' | 'public',
})
const manifest = reactive({
  tag: 'also-my-widget',
  defaultSize: 'medium' as 'small' | 'medium' | 'large',
  permissions: [] as Array<'storage' | 'http' | 'location' | 'router' | 'clipboard' | 'fullscreen' | 'auth'>,
})
const code = ref('')
const previewSrc = ref('')
const previewKey = ref(0)
const logs = ref<string[]>([])
const previewReady = ref(false)
const validationState = ref<{ ok: boolean; text: string } | null>(null)
const aiPromptCopied = ref(false)
type SfcPreviewHandle = { run(): void; cleanup(): void }
const sfcPreview = ref<SfcPreviewHandle | null>(null)
const isSfc = computed(() => /<template[\s>]/.test(code.value) && /<manifest[\s>]/.test(code.value))
let logTimer: ReturnType<typeof setTimeout> | null = null
let autoPreviewTimer: ReturnType<typeof setTimeout> | null = null
let aiPromptTimer: ReturnType<typeof setTimeout> | null = null

/** 编辑 .widget 后自动预览：350ms 防抖，避免每个键都重编译。 */
watch(code, () => {
  validationState.value = null
  aiPromptCopied.value = false
  if (!isSfc.value) return
  if (autoPreviewTimer) clearTimeout(autoPreviewTimer)
  autoPreviewTimer = setTimeout(() => {
    if (isSfc.value) runPreview()
  }, 350)
})

const PERMISSIONS = [
  { id: 'storage', label: '本地存储' },
  { id: 'http', label: 'HTTP 请求' },
  { id: 'location', label: '定位' },
  { id: 'router', label: '打开链接' },
  { id: 'clipboard', label: '剪贴板' },
  { id: 'fullscreen', label: '全屏' },
  { id: 'auth', label: '登录信息' },
] as const

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/
const TAG_RE = /^[a-z][a-z0-9]*-[a-z0-9-]+$/

/** 新组件脚手架：单文件 .widget，template / script / config / manifest / style 一体。 */
function starter(slug = form.slug, tag = manifest.tag): string {
  const dark = theme.value === 'dark'
  const boxBg = dark
    ? 'linear-gradient(135deg,#1e293b,#0f172a)'
    : 'linear-gradient(135deg,#f8fafc,#e2e8f0)'
  const textColor = dark ? '#fff' : '#0f172a'
  const mutedColor = dark ? 'rgba(255,255,255,.68)' : 'rgba(15,23,42,.66)'
  return `<template>
  <div class="box">
    <h3>Hello Widget 👋</h3>
    <p>{{ title }} · v1</p>
  </div>
</template>

<script>
export default {
  state() {
    return { clicks: 0 }
  },
  computed: {
    title() {
      return this.props.title || '${form.name || '我的小组件'}'
    },
  },
  methods: {
    tap() {
      this.state.clicks += 1
      this.emitUpdate({ clicks: this.state.clicks })
    },
  },
}
</${'script'}>

<config>
{
  "title": {
    "type": "string",
    "label": "标题",
    "default": "${form.name || '我的小组件'}"
  }
}
</config>

<manifest>
{
  "id": "studio.${slug}",
  "name": "${form.name || '我的小组件'}",
  "description": "${form.description || '由 Widget Studio 创建的 .widget 组件'}",
  "tag": "${tag}",
  "version": "1.0.0",
  "defaultSize": "${manifest.defaultSize}",
  "permissions": ${JSON.stringify(manifest.permissions)}
}
</manifest>

<style>
:host {
  display: block;
  width: 100%;
  height: 100%;
  container-type: size;
}

.box {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 100%;
  padding: 14px;
  color: ${textColor};
  background: ${boxBg};
  border-radius: inherit;
  font-family: var(--widget-font, system-ui, -apple-system, sans-serif);
  cursor: pointer;
}

h3 {
  margin: 0;
  font-size: clamp(14px, 5cqw, 20px);
}

p {
  margin: 0;
  font-size: clamp(10px, 3.4cqw, 12px);
  color: ${mutedColor};
}
</style>
`
}

/** 把用户脚本安全地嵌进 srcdoc：只防 script 结束标签提前闭合，不做代码改写。 */
function scriptForPreview(source: string): string {
  return source.replace(/<\/script/gi, '<\\/script')
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function previewSize(): { width: string; height: string } {
  if (manifest.defaultSize === 'small') return { width: '180px', height: '180px' }
  if (manifest.defaultSize === 'large') return { width: '380px', height: '380px' }
  return { width: '380px', height: '180px' }
}

function buildPreviewHtml(): string {
  const tag = escapeHtml(manifest.tag.trim())
  const source = scriptForPreview(code.value)
  const dark = theme.value === 'dark'
  const previewBg = dark ? '#0d1422' : '#f4f7fb'
  const previewText = dark ? '#e6ebf3' : '#1f2937'
  const emptyText = dark ? '#94a3b8' : '#64748b'
  return `<!doctype html>
<html data-theme="${theme.value}"><head><meta charset="utf-8" />
<style>
  html,body { margin:0; width:100%; height:100%; background:${previewBg}; color:${previewText}; }
  body { display:grid; place-items:center; font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; }
  #stage { width:100%; height:100%; }
  #stage > * { display:block; width:100%; height:100%; }
  .empty { color:${emptyText}; font-size:12px; display:grid; place-items:center; height:100%; }
</style></head>
<body>
  <div id="stage"><${tag}></${tag}></div>
  <script>
    const post = (level, message) => parent.postMessage({ __alsoStudio: true, level, message }, '*')
    window.addEventListener('error', (e) => post('error', e.message + ' @ ' + (e.filename || 'inline')))
    window.addEventListener('unhandledrejection', (e) => post('error', 'Promise: ' + (e.reason && e.reason.message ? e.reason.message : e.reason)))
    const _define = customElements.define.bind(customElements)
    customElements.define = (name, ctor, options) => {
      try { _define(name, ctor, options); post('info', '已注册自定义元素 <' + name + '>') }
      catch (e) { post('error', 'customElements.define 失败: ' + e.message); throw e }
    }
    setTimeout(() => {
      if (!customElements.get('${tag}')) post('error', '未找到自定义元素 <${tag}>：请检查代码里的 customElements.define 与清单 tag 是否一致')
      else if (!document.querySelector('${tag}')) post('error', '元素已注册但没有挂到页面：请检查根节点')
      else post('ok', '预览已渲染')
    }, 500)
  <\/script>
  <script type="module">${source}<\/script>
</body></html>`
}

function runPreview(): void {
  logs.value = []
  previewReady.value = false
  if (isSfc.value) {
    previewSrc.value = ''
    sfcPreview.value?.run()
    return
  }
  sfcPreview.value?.cleanup()
  previewSrc.value = buildPreviewHtml()
  previewKey.value += 1
}

/** 读取上次主题；没有记录时保持默认亮色。 */
function readTheme(): void {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') theme.value = saved
  } catch {
    // localStorage 不可用时使用默认亮色，不影响开发
  }
}

/** 切换平台主题：页面、预览沙箱与后续插入的脚手架一起跟随。 */
function setTheme(next: StudioTheme): void {
  if (theme.value === next) return
  theme.value = next
  try { localStorage.setItem(THEME_KEY, next) } catch { /* 忽略 */ }
  runPreview()
}

function pushLog(level: string, message: string): void {
  const prefix = level === 'error' ? '✗' : level === 'ok' ? '✓' : 'ℹ'
  logs.value = [...logs.value.slice(-30), `${prefix} ${message}`]
  if (level === 'ok' || (level === 'info' && message.includes('已注册自定义元素'))) previewReady.value = true
  if (logTimer) clearTimeout(logTimer)
  logTimer = setTimeout(() => { /* 仅保留日志，不再自动清空 */ }, 1000)
}

function onPreviewMessage(event: MessageEvent): void {
  const source = event.data as { __alsoStudio?: boolean; level?: string; message?: string } | null
  if (!source?.__alsoStudio || typeof source.message !== 'string') return
  // sandbox iframe 的 origin 为 null，不能靠 origin 判定；只接受预览窗口发来的消息
  const frame = document.querySelector<HTMLIFrameElement>('#widget-preview-frame')
  if (frame?.contentWindow && event.source !== frame.contentWindow) return
  pushLog(source.level ?? 'info', source.message.slice(0, 300))
}

function resetDraft(): void {
  selected.value = null
  versions.value = []
  form.slug = 'my-widget'
  form.name = '我的小组件'
  form.description = ''
  form.author_name = ''
  form.visibility = 'private'
  manifest.tag = 'also-my-widget'
  manifest.defaultSize = 'medium'
  manifest.permissions = []
  code.value = starter()
  runPreview()
  error.value = ''
  notice.value = '已新建 .widget 草稿，可直接编辑'
}

/** 载入仓库内示例：源码就是 Studio 正在使用的同一份 .widget。 */
function loadExample(name: 'clock' | 'todo'): void {
  selected.value = null
  versions.value = []
  const source = name === 'clock' ? clockExample : todoExample
  code.value = source
  const tag = source.match(/"tag"\s*:\s*"([^"]+)"/)?.[1]
  if (tag) manifest.tag = tag
  const size = source.match(/"defaultSize"\s*:\s*"([^"]+)"/)?.[1]
  if (size === 'small' || size === 'medium' || size === 'large') manifest.defaultSize = size
  error.value = ''
  notice.value = `已载入 ${name}.widget 示例（template / script / manifest / style 单文件）`
  void nextTick(() => runPreview())
}

async function refreshPackages(): Promise<void> {
  packages.value = await listMyWidgets()
}

async function selectPackage(item: WidgetPackage): Promise<void> {
  selected.value = item
  error.value = ''
  notice.value = `已打开 ${item.name}`
  form.slug = item.slug
  form.name = item.name
  form.description = item.description
  form.author_name = item.author_name
  form.visibility = item.visibility
  try {
    const detail = await getWidget(item.id)
    versions.value = detail.versions
    selected.value = detail.item
    const latest = detail.versions.find((v) => v.status === 'published') ?? detail.versions[0]
    if (latest) {
      manifest.tag = latest.manifest.tag || `also-${item.slug}`
      manifest.defaultSize = latest.manifest.defaultSize || 'medium'
      manifest.permissions = [...(latest.manifest.permissions ?? [])]
      code.value = await downloadScript(item.id, latest.version)
    } else {
      manifest.tag = `also-${item.slug}`
      code.value = starter(item.slug, manifest.tag)
    }
    runPreview()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取组件包失败'
  }
}

const MAX_SOURCE_BYTES = 1_500_000
const MAX_COMPILED_BYTES = 2_000_000

function utf8Size(value: string): number {
  return new TextEncoder().encode(value).length
}

async function sha256Hex(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) return ''
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function manifestSignature(value: Partial<WidgetManifest>): string {
  return JSON.stringify({
    slug: value.slug ?? '',
    name: value.name ?? '',
    description: value.description ?? '',
    tag: value.tag ?? '',
    defaultSize: value.defaultSize ?? 'medium',
    permissions: [...(value.permissions ?? [])].sort(),
    author: value.author ?? '',
  })
}

/** 内容完全一致时复用旧版本，避免“没改任何东西却连点出 v2/v3”。 */
async function sameAsVersion(version: WidgetVersion): Promise<boolean> {
  if (manifestSignature(currentManifest()) !== manifestSignature(version.manifest)) return false
  const digest = await sha256Hex(code.value.trim())
  return Boolean(digest) && digest === version.sha256
}

function validate(): string {
  const slug = form.slug.trim()
  if (!SLUG_RE.test(slug)) return 'slug 只能是小写字母/数字/连字符，3~64 位，首尾不能是连字符'
  if (!form.name.trim()) return '组件名称不能为空'
  if (!TAG_RE.test(manifest.tag.trim())) return 'tag 必须是包含连字符的自定义元素名，如 also-my-widget'
  if (!code.value.trim()) return '源码不能为空'
  if (utf8Size(code.value) > MAX_SOURCE_BYTES) return '源码超过 1.5MB 上限'
  if (!isSfc.value) return '社区发布只支持 .widget 单文件 SFC；历史 ESM/JS 请先改造成 .widget 再发布'
  return ''
}

/** 发布用 function 产物：与运行时同一编译器，但去掉 import/export，并注入安装级 tag 参数。 */
function compileForPublish(source = code.value, tag = manifest.tag.trim(), slug = form.slug.trim()): string {
  const trimmed = source.trim()
  if (!trimmed) throw new Error('源码不能为空')
  if (utf8Size(trimmed) > MAX_SOURCE_BYTES) throw new Error('源码超过 1.5MB 上限')
  if (!/<template[\s>]/.test(trimmed) || !/<manifest[\s>]/.test(trimmed)) {
    throw new Error('社区发布只支持 .widget 单文件 SFC；历史 ESM/JS 请先改造成 .widget 再发布')
  }
  if (!slug || !SLUG_RE.test(slug)) throw new Error('slug 格式不合法，无法生成编译产物')
  if (!tag || !TAG_RE.test(tag)) throw new Error('tag 格式不合法，无法生成编译产物')

  const result = compileWidgetSfc(trimmed, {
    filename: `${slug}.widget`,
    runtimeImport: '',
    format: 'function',
    tag,
  })
  const issues = result.issues.map((issue) => `[${issue.block}] ${issue.message}`)
  if (issues.length) throw new Error(issues.join('；'))
  if (!result.code) throw new Error('编译产物为空')
  const compiled = result.code.trim()
  if (!compiled) throw new Error('编译产物为空')
  if (utf8Size(compiled) > MAX_COMPILED_BYTES) throw new Error(`编译产物 ${Math.round(utf8Size(compiled) / 1024)}KB，超过 2MB 上限`)
  // 只解析不执行：提前拦掉语法错误，避免把损坏的函数体传到后台。
  try {
    new Function('createWidgetComponent', 'tag', compiled)
  } catch (err) {
    throw new Error(`编译产物无法通过语法解析：${err instanceof Error ? err.message : '未知错误'}`)
  }
  return compiled
}

function runValidation(): void {
  error.value = ''
  notice.value = ''
  logs.value = []
  const problem = validate()
  if (problem) {
    validationState.value = { ok: false, text: problem }
    error.value = `本地校验未通过：${problem}`
    pushLog('error', `本地校验未通过：${problem}`)
    return
  }
  try {
    const started = performance.now()
    const compiled = compileForPublish()
    const elapsed = Math.round(performance.now() - started)
    validationState.value = { ok: true, text: `校验通过 · 源码 ${Math.round(utf8Size(code.value) / 1024)}KB → 产物 ${Math.round(utf8Size(compiled) / 1024)}KB · ${elapsed}ms` }
    pushLog('ok', `manifest / 源码大小 / 编译产物 / 语法解析 全部通过（${elapsed}ms）`)
    pushLog('info', `源码 ${Math.round(utf8Size(code.value) / 1024)}KB → 编译产物 ${Math.round(utf8Size(compiled) / 1024)}KB`)
    notice.value = '本地校验通过，可以保存或发布'
  } catch (err) {
    const reason = err instanceof Error ? err.message : '编译失败'
    validationState.value = { ok: false, text: `校验失败 · ${reason}` }
    error.value = `本地校验未通过：${reason}`
    pushLog('error', `本地校验未通过：${reason}`)
  }
}

/**
 * 提示词按需生成：优先走后端 /v1/widgets/prompt/（模板在服务端常驻缓存），
 * 后端不可用时才动态加载本地 ai-prompt 模块兜底。
 * 提示词正文约 6KB，不进入 Studio 首屏包。
 */
async function buildAiPrompt(): Promise<string> {
  const payload = {
    slug: form.slug.trim(),
    tag: manifest.tag.trim(),
    source: code.value,
  }
  try {
    const resp = await fetch(`${cloudConfig().apiBase}/v1/widgets/prompt/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!resp.ok) throw new Error(`后端 ${resp.status}`)
    const text = await resp.text()
    if (text.trim()) return text
    throw new Error('后端返回空提示词')
  } catch (remoteError) {
    console.warn('[widget-studio] 后端提示词不可用，改用本地动态模块:', remoteError)
    const { buildWidgetAiPrompt } = await import('@/widget-studio/ai-prompt.ts')
    return buildWidgetAiPrompt(payload)
  }
}

/** 复制完整 AI 提示词（含当前 slug/tag 与编辑器源码），供用户直接发给大模型。 */
async function copyAiPrompt(): Promise<void> {
  let prompt: string
  try {
    prompt = await buildAiPrompt()
  } catch (err) {
    const reason = err instanceof Error ? err.message : '提示词生成失败'
    error.value = `复制失败：${reason}`
    pushLog('error', `生成 AI 提示词失败：${reason}`)
    return
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(prompt)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = prompt
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      if (!ok) throw new Error('浏览器拒绝了剪贴板写入')
    }
    aiPromptCopied.value = true
    notice.value = `AI 提示词已复制（${Math.round(utf8Size(prompt) / 1024)}KB），粘贴给大模型并在末尾补充需求`
    pushLog('ok', 'AI 提示词已复制到剪贴板')
    if (aiPromptTimer) clearTimeout(aiPromptTimer)
    aiPromptTimer = setTimeout(() => { aiPromptCopied.value = false }, 4000)
  } catch (err) {
    const reason = err instanceof Error ? err.message : '剪贴板不可用'
    error.value = `复制失败：${reason}`
    pushLog('error', `复制 AI 提示词失败：${reason}`)
  }
}

async function savePackageMeta(): Promise<WidgetPackage | null> {
  if (!selected.value) return null
  const item = await patchWidget(selected.value.id, {
    name: form.name.trim(),
    description: form.description.trim(),
    author_name: form.author_name.trim(),
    visibility: form.visibility,
  })
  selected.value = item
  packages.value = packages.value.map((p) => p.id === item.id ? item : p)
  return item
}

async function ensurePackage(): Promise<WidgetPackage | null> {
  if (selected.value) return savePackageMeta()
  const item = await createWidget({
    slug: form.slug.trim(),
    name: form.name.trim(),
    description: form.description.trim(),
    author_name: form.author_name.trim(),
    visibility: form.visibility,
  })
  selected.value = item
  packages.value = [item, ...packages.value]
  return item
}

function currentManifest(): WidgetManifest {
  // 服务端会按「全部版本最大值 +1」重新分配；这里仅用于清单预览，尽量贴近下一次版本号
  const nextVersion = Math.max(selected.value?.latest_version ?? 0, versions.value[0]?.version ?? 0) + 1
  return {
    slug: form.slug.trim(),
    name: form.name.trim(),
    description: form.description.trim(),
    version: nextVersion,
    tag: manifest.tag.trim(),
    defaultSize: manifest.defaultSize,
    permissions: [...manifest.permissions],
    author: form.author_name.trim(),
  }
}

async function upload(publish: boolean): Promise<void> {
  const problem = validate()
  if (problem) { error.value = problem; return }
  busy.value = publish ? 'upload-publish' : 'upload-draft'
  error.value = ''
  notice.value = ''
  let compiled = ''
  try {
    // 本地预编译 + 语法/大小校验全部通过后，才允许调用上传接口。
    compiled = compileForPublish()
    pushLog('ok', `本地校验通过：源码 ${Math.round(utf8Size(code.value) / 1024)}KB，编译产物 ${Math.round(utf8Size(compiled) / 1024)}KB`)
  } catch (err) {
    const reason = err instanceof Error ? err.message : '编译失败'
    error.value = `本地校验未通过：${reason}`
    pushLog('error', `本地校验未通过：${reason}`)
    busy.value = ''
    return
  }
  try {
    const latest = versions.value[0]
    if (latest && selected.value && await sameAsVersion(latest)) {
      if (!publish) {
        notice.value = `内容与最新草稿 v${latest.version} 完全相同，未生成新版本`
        return
      }
      if (latest.status !== 'published' || selected.value.status !== 'published') {
        const published = await publishVersion(
          selected.value.id,
          latest.version,
          latest.has_compiled ? undefined : compiled,
        )
        selected.value = published.package
        versions.value = versions.value.map((v) => v.id === published.item.id ? published.item : v)
        await refreshPackages()
        notice.value = `已发布 v${latest.version}（复用相同内容，未生成新版本）`
        return
      }
      notice.value = `内容与已发布 v${latest.version} 完全相同，未生成新版本`
      return
    }
    const pkg = await ensurePackage()
    if (!pkg) return
    const result = await createVersion(pkg.id, {
      manifest: currentManifest(),
      script: code.value,
      compiled: compiled,
      publish,
    })
    selected.value = result.package
    versions.value = [result.item, ...versions.value.filter((v) => v.version !== result.item.version)]
    await refreshPackages()
    const archive = result.item.has_compiled
      ? `，编译产物 ${Math.round((result.item.compiled_size ?? utf8Size(compiled)) / 1024)}KB`
      : ''
    if (result.reused) {
      notice.value = result.unchanged
        ? `内容与 v${result.item.version} 完全相同，未生成新版本`
        : `已${publish ? '发布' : '保存'} v${result.item.version}（复用相同内容，未生成新版本）`
    } else {
      notice.value = publish
        ? `已发布 v${result.item.version}（源码 ${Math.round(result.item.size / 1024)}KB${archive}）`
        : `已保存草稿 v${result.item.version}${archive}`
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : '上传失败'
  } finally {
    busy.value = ''
  }
}

async function publishExisting(version: WidgetVersion): Promise<void> {
  if (!selected.value) return
  busy.value = `publish-${version.version}`
  error.value = ''
  const tag = version.manifest.tag || manifest.tag.trim()
  const slug = selected.value.slug
  let compiled = ''
  try {
    // 无论后端是否已有产物，都先在本地按发布版源码重新编译校验；旧草稿通过后补交 compiled。
    const source = await downloadScript(selected.value.id, version.version)
    compiled = compileForPublish(source, tag, slug)
    pushLog('ok', `v${version.version} 本地校验通过：编译产物 ${Math.round(utf8Size(compiled) / 1024)}KB`)
    if (version.has_compiled) compiled = ''
  } catch (err) {
    const reason = err instanceof Error ? err.message : '编译失败'
    error.value = `本地校验未通过：${reason}`
    pushLog('error', `v${version.version} 本地校验未通过：${reason}`)
    busy.value = ''
    return
  }
  try {
    const result = await publishVersion(selected.value.id, version.version, compiled || undefined)
    selected.value = result.package
    versions.value = versions.value.map((v) => v.id === result.item.id ? result.item : v)
    await refreshPackages()
    notice.value = `已发布 v${version.version}${result.item.has_compiled ? '（含预编译产物）' : ''}`
  } catch (err) {
    error.value = err instanceof Error ? err.message : '发布失败'
  } finally {
    busy.value = ''
  }
}

async function removePackage(): Promise<void> {
  if (!selected.value) return
  if (!window.confirm(`删除组件包「${selected.value.name}」及其全部版本？此操作不可恢复。`)) return
  busy.value = 'delete'
  try {
    await deleteWidget(selected.value.id)
    packages.value = packages.value.filter((p) => p.id !== selected.value?.id)
    selected.value = null
    versions.value = []
    notice.value = '已删除组件包'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败'
  } finally {
    busy.value = ''
  }
}

async function loadVersion(version: WidgetVersion): Promise<void> {
  if (!selected.value) return
  busy.value = `load-${version.version}`
  try {
    code.value = await downloadScript(selected.value.id, version.version)
    manifest.tag = version.manifest.tag
    manifest.defaultSize = version.manifest.defaultSize || 'medium'
    manifest.permissions = [...(version.manifest.permissions ?? [])]
    runPreview()
    notice.value = `已载入 v${version.version} 到编辑器（再保存会创建新版本）`
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取脚本失败'
  } finally {
    busy.value = ''
  }
}

const statusText = computed(() => {
  if (!selected.value) return '未保存草稿'
  return `${selected.value.status} · latest v${selected.value.latest_version}`
})
const size = computed(() => `${(code.value.length / 1024).toFixed(1)} KB`)

onMounted(async () => {
  window.addEventListener('message', onPreviewMessage)
  readTheme()
  code.value = starter()
  runPreview()
  loading.value = true
  try { await refreshPackages() } catch (err) {
    error.value = err instanceof Error ? err.message : '读取组件列表失败'
  } finally { loading.value = false }
})
onBeforeUnmount(() => {
  window.removeEventListener('message', onPreviewMessage)
  if (logTimer) clearTimeout(logTimer)
  if (autoPreviewTimer) clearTimeout(autoPreviewTimer)
  if (aiPromptTimer) clearTimeout(aiPromptTimer)
})
</script>

<template>
  <div class="studio" :data-theme="theme">
    <header class="studio-head">
      <div class="brand">
        <button class="back" type="button" @click="router.push('/')">← 返回导航</button>
        <div>
          <h1>Widget Studio</h1>
          <p>.widget 单文件组件 · 实时编译预览 · 上传发布 · 版本管理</p>
        </div>
      </div>
      <div class="head-actions">
        <div class="theme-switch" role="group" aria-label="平台主题">
          <button
            type="button"
            :class="{ active: theme === 'light' }"
            title="亮色主题"
            @click="setTheme('light')"
          >☀ 亮色</button>
          <button
            type="button"
            :class="{ active: theme === 'dark' }"
            title="暗色主题"
            @click="setTheme('dark')"
          >☾ 暗色</button>
        </div>
        <span class="pill" :class="{ ok: previewReady }">{{ previewReady ? '预览已运行' : '等待预览' }}</span>
        <button class="secondary" type="button" @click="loadExample('clock')">示例 · 时钟</button>
        <button class="secondary" type="button" @click="loadExample('todo')">示例 · 待办</button>
        <button class="secondary" type="button" @click="resetDraft">新建草稿</button>
      </div>
    </header>

    <div v-if="error" class="banner banner--error">{{ error }}</div>
    <div v-if="notice" class="banner banner--ok">{{ notice }}</div>

    <div class="layout">
      <aside class="panel">
        <div class="panel-title">
          <span>我的组件</span>
          <span class="muted">{{ packages.length }}</span>
        </div>
        <div v-if="loading" class="empty-line">加载中…</div>
        <div v-else-if="!packages.length" class="empty-line">还没有组件包，先在右侧填写信息并保存。</div>
        <button
          v-for="pkg in packages"
          :key="pkg.id"
          class="pkg"
          :class="{ active: selected?.id === pkg.id }"
          type="button"
          @click="selectPackage(pkg)"
        >
          <span class="pkg__name">{{ pkg.name }}</span>
          <span class="pkg__meta">{{ pkg.slug }} · v{{ pkg.latest_version }} · {{ pkg.status }}</span>
        </button>

        <div v-if="selected" class="panel-title panel-title--versions">
          <span>版本</span>
          <span class="muted">{{ versions.length }}</span>
        </div>
        <div v-if="selected" class="versions">
          <div v-for="ver in versions" :key="ver.id" class="ver">
            <div class="ver__top">
              <strong>v{{ ver.version }}</strong>
              <span class="tag" :class="ver.status">{{ ver.status }}</span>
              <span v-if="ver.has_compiled" class="tag compiled">预编译</span>
              <span class="ver__size">{{ (ver.size / 1024).toFixed(1) }}KB<template v-if="ver.has_compiled"> / {{ ((ver.compiled_size || 0) / 1024).toFixed(1) }}KB</template></span>
            </div>
            <div class="ver__meta">{{ ver.manifest.tag }} · {{ ver.manifest.defaultSize }}</div>
            <div class="ver__ops">
              <button type="button" :disabled="Boolean(busy)" @click="loadVersion(ver)">载入</button>
              <button
                v-if="ver.status !== 'published'"
                type="button"
                class="primary"
                :disabled="Boolean(busy)"
                @click="publishExisting(ver)"
              >发布</button>
            </div>
          </div>
          <div v-if="!versions.length" class="empty-line">还没有版本，保存后会生成 v1。</div>
        </div>
      </aside>

      <section class="main">
        <div class="preview-card">
          <div class="preview-head">
            <span>{{ isSfc ? 'SFC 实时预览' : '沙箱预览' }}</span>
            <span class="muted">{{ isSfc ? '浏览器端编译 .widget · 与 Registry 同一 compiler' : 'sandbox="allow-scripts" · 无 same-origin' }}</span>
            <button class="secondary small" type="button" @click="runPreview">刷新预览</button>
          </div>
          <div class="stage" :style="previewSize()">
            <StudioSfcPreview
              v-if="isSfc"
              ref="sfcPreview"
              :source="code"
              :theme="theme"
              :size="manifest.defaultSize"
              @log="pushLog"
              @ready="previewReady = true"
            />
            <iframe
              v-else
              id="widget-preview-frame"
              :key="previewKey"
              :srcdoc="previewSrc"
              sandbox="allow-scripts"
              referrerpolicy="no-referrer"
              title="小组件预览"
            />
          </div>
          <div class="logs">
            <div v-for="(line, i) in logs" :key="i" class="log">{{ line }}</div>
            <div v-if="!logs.length" class="log muted">{{ isSfc ? '停止输入约 350ms 后自动编译；也可以点「刷新预览」。' : '编辑代码后点「刷新预览」；运行日志会出现在这里。' }}</div>
          </div>
        </div>

        <div class="form-card">
          <div class="grid2">
            <label>slug <input v-model="form.slug" :disabled="Boolean(selected)" maxlength="64" placeholder="my-widget" /></label>
            <label>名称 <input v-model="form.name" maxlength="80" placeholder="我的小组件" /></label>
            <label>自定义元素 tag <input v-model="manifest.tag" maxlength="80" placeholder="also-my-widget" /></label>
            <label>默认占格
              <select v-model="manifest.defaultSize">
                <option value="small">small · 1x1</option>
                <option value="medium">medium · 2x1</option>
                <option value="large">large · 2x2</option>
              </select>
            </label>
            <label>可见性
              <select v-model="form.visibility">
                <option value="private">private · 仅自己</option>
                <option value="public">public · 公开目录</option>
              </select>
            </label>
            <label>作者署名 <input v-model="form.author_name" maxlength="80" placeholder="可选" /></label>
          </div>
          <label class="full">简介 <input v-model="form.description" maxlength="2000" placeholder="一句话介绍这个组件" /></label>
          <div class="perms">
            <span>声明能力：</span>
            <label v-for="p in PERMISSIONS" :key="p.id" class="check">
              <input v-model="manifest.permissions" type="checkbox" :value="p.id" />
              {{ p.label }}
            </label>
          </div>

          <div class="tabs">
            <button type="button" :class="{ active: tab === 'code' }" @click="tab = 'code'">.widget 源码</button>
            <button type="button" :class="{ active: tab === 'manifest' }" @click="tab = 'manifest'">清单预览</button>
            <span class="spacer" />
            <span class="muted">{{ size }} · {{ statusText }}</span>
          </div>
          <textarea
            v-if="tab === 'code'"
            v-model="code"
            class="code"
            spellcheck="false"
            placeholder="<template> … </template>  +  <script>export default { … }</script>  +  <manifest>…</manifest>"
          />
          <pre v-else class="manifest">{{ JSON.stringify(currentManifest(), null, 2) }}</pre>

          <div class="actions">
            <button class="secondary" type="button" @click="code = starter()">插入脚手架</button>
            <button class="secondary" type="button" :disabled="Boolean(busy)" title="复制完整规范与当前源码，可直接发给大模型生成 .widget" @click="copyAiPrompt">
              {{ aiPromptCopied ? '已复制提示词' : '复制 AI 提示词' }}
            </button>
            <button class="secondary" type="button" :disabled="Boolean(busy)" @click="runValidation">
              校验
            </button>
            <span
              v-if="validationState"
              class="validation-status"
              :class="validationState.ok ? 'ok' : 'fail'"
              role="status"
              aria-live="polite"
            >{{ validationState.text }}</span>
            <span class="spacer" />
            <button class="secondary" type="button" :disabled="Boolean(busy)" @click="upload(false)">
              {{ busy === 'upload-draft' ? '保存中…' : '保存为草稿版本' }}
            </button>
            <button class="primary" type="button" :disabled="Boolean(busy)" @click="upload(true)">
              {{ busy === 'upload-publish' ? '发布中…' : '保存并发布' }}
            </button>
            <button v-if="selected" class="danger" type="button" :disabled="Boolean(busy)" @click="removePackage">删除包</button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.studio { min-height: 100vh; box-sizing: border-box; padding: 18px 22px 28px; color: #e6ebf3; background: radial-gradient(1100px 640px at 78% -10%, #21406a 0%, transparent 62%), linear-gradient(160deg, #0b111b, #111827 52%, #0b1220); font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
.studio-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 14px; flex-wrap: wrap; }
.brand { display: flex; align-items: flex-start; gap: 16px; min-width: 0; }
.back { border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.06); color: #cbd5e1; border-radius: 999px; padding: 7px 12px; cursor: pointer; font: inherit; font-size: 12px; white-space: nowrap; }
.back:hover { background: rgba(255,255,255,.12); color: #fff; }
h1 { margin: 0; font-size: 23px; letter-spacing: .01em; }
p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; }
.head-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.theme-switch { display: flex; gap: 2px; padding: 3px; border: 1px solid rgba(148,163,184,.22); border-radius: 999px; background: rgba(255,255,255,.06); }
.theme-switch button { border: 0; border-radius: 999px; background: transparent; color: #94a3b8; padding: 4px 9px; cursor: pointer; font: inherit; font-size: 10.5px; font-weight: 600; white-space: nowrap; }
.theme-switch button.active { background: #2563eb; color: #fff; }
.pill { font-size: 11px; color: #fca5a5; background: rgba(239,68,68,.12); border: 1px solid rgba(239,68,68,.22); border-radius: 999px; padding: 5px 10px; white-space: nowrap; }
.pill.ok { color: #86efac; background: rgba(34,197,94,.12); border-color: rgba(34,197,94,.24); }
.banner { margin-bottom: 10px; border-radius: 10px; padding: 8px 12px; font-size: 12px; }
.banner--error { color: #fecaca; background: rgba(239,68,68,.13); border: 1px solid rgba(239,68,68,.28); }
.banner--ok { color: #bbf7d0; background: rgba(34,197,94,.12); border: 1px solid rgba(34,197,94,.24); }
.layout { display: grid; grid-template-columns: 255px minmax(0, 1fr); gap: 14px; align-items: start; }
/* 窄屏/分屏：头部与工作区改单列，避免主题开关与状态胶囊被挤成竖排 */
@media (max-width: 900px) {
  .studio { padding: 14px 12px 24px; }
  .studio-head { flex-direction: column; align-items: stretch; }
  .layout { grid-template-columns: minmax(0, 1fr); }
  .panel { max-height: none; }
}
.panel, .preview-card, .form-card { border: 1px solid rgba(148,163,184,.16); background: rgba(15,23,42,.62); border-radius: 14px; backdrop-filter: blur(16px); box-shadow: 0 18px 48px rgba(0,0,0,.28); }
.panel { padding: 12px; max-height: calc(100vh - 150px); overflow: auto; }
.panel-title { display: flex; justify-content: space-between; align-items: center; margin: 2px 2px 8px; font-size: 12px; font-weight: 700; color: #cbd5e1; }
.panel-title--versions { margin-top: 14px; }
.muted { color: #7c8ca3; font-weight: 400; font-size: 11px; }
.empty-line { padding: 10px 4px; font-size: 11.5px; color: #7c8ca3; line-height: 1.5; }
.pkg { display: flex; flex-direction: column; gap: 2px; width: 100%; text-align: left; border: 1px solid transparent; background: rgba(255,255,255,.035); color: #e2e8f0; border-radius: 9px; padding: 8px 9px; margin-bottom: 6px; cursor: pointer; font: inherit; }
.pkg:hover { background: rgba(255,255,255,.07); }
.pkg.active { border-color: rgba(96,165,250,.5); background: rgba(59,130,246,.14); }
.pkg__name { font-size: 12.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pkg__meta { font-size: 10.5px; color: #8292a8; }
.versions { display: flex; flex-direction: column; gap: 6px; }
.ver { border: 1px solid rgba(148,163,184,.13); background: rgba(255,255,255,.035); border-radius: 9px; padding: 7px 8px; }
.ver__top { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.tag { font-size: 9.5px; border-radius: 999px; padding: 1px 6px; background: rgba(148,163,184,.18); color: #cbd5e1; }
.tag.published { background: rgba(34,197,94,.16); color: #86efac; }
.tag.draft { background: rgba(234,179,8,.14); color: #fde68a; }
.tag.compiled { background: rgba(56,189,248,.14); color: #7dd3fc; }
.ver__size { margin-left: auto; font-size: 10px; color: #7c8ca3; }
.ver__meta { font-size: 10px; color: #7c8ca3; margin: 2px 0 5px; }
.ver__ops { display: flex; gap: 5px; }
.ver__ops button { border: 1px solid rgba(148,163,184,.2); background: rgba(255,255,255,.06); color: #dbe4ef; border-radius: 6px; padding: 3px 8px; cursor: pointer; font: inherit; font-size: 10.5px; }
.ver__ops button.primary { background: rgba(37,99,235,.85); border-color: transparent; color: #fff; }
.ver__ops button:disabled { opacity: .5; cursor: default; }
.main { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.preview-card { padding: 12px 14px; }
.preview-head { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 700; color: #cbd5e1; }
.preview-head .muted { font-weight: 400; }
.preview-head .secondary { margin-left: auto; }
.stage { margin: 12px auto 0; max-width: 100%; display: grid; place-items: center; border-radius: 12px; background: repeating-conic-gradient(rgba(255,255,255,.05) 0% 25%, transparent 0% 50%) 50% / 18px 18px, #0d1422; border: 1px solid rgba(148,163,184,.12); overflow: hidden; }
.stage iframe { width: 100%; height: 100%; border: 0; background: transparent; }
.studio-sfc-preview { max-width: 100%; border-radius: 12px; overflow: hidden; }
.studio-sfc-preview.is-light { color-scheme: light; }
.studio-sfc-preview.is-dark { color-scheme: dark; }
.logs { margin-top: 10px; max-height: 100px; overflow: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; line-height: 1.6; color: #94a3b8; }
.log { white-space: pre-wrap; word-break: break-word; }
.form-card { padding: 14px; }
.grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
label { display: flex; flex-direction: column; gap: 5px; font-size: 11px; color: #a9b7c9; }
input, select, textarea { box-sizing: border-box; width: 100%; border: 1px solid rgba(148,163,184,.22); border-radius: 8px; background: rgba(2,6,23,.44); color: #e6ebf3; padding: 8px 9px; font: inherit; font-size: 12px; outline: 0; }
input:focus, select:focus, textarea:focus { border-color: rgba(96,165,250,.65); box-shadow: 0 0 0 3px rgba(59,130,246,.12); }
input:disabled { opacity: .55; }
.full { margin-top: 10px; }
.perms { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 10px; font-size: 11px; color: #a9b7c9; }
.check { flex-direction: row; align-items: center; gap: 4px; }
.check input { width: auto; }
.tabs { display: flex; align-items: center; gap: 6px; margin-top: 12px; }
.tabs button { border: 0; background: transparent; color: #8fa0b5; font: inherit; font-size: 12px; cursor: pointer; padding: 5px 2px; border-bottom: 2px solid transparent; }
.tabs button.active { color: #fff; border-bottom-color: #3b82f6; }
.spacer { flex: 1; }
.code { margin-top: 8px; min-height: 380px; resize: vertical; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.55; tab-size: 2; white-space: pre; }
.manifest { margin: 8px 0 0; min-height: 380px; max-height: 560px; overflow: auto; padding: 12px; border: 1px solid rgba(148,163,184,.2); border-radius: 8px; background: rgba(2,6,23,.44); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.55; color: #cbd5e1; }
.actions { display: flex; align-items: center; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
.validation-status { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; border-radius: 7px; padding: 5px 9px; font-size: 11px; line-height: 1.4; }
.validation-status.ok { color: #86efac; background: rgba(34,197,94,.12); border: 1px solid rgba(34,197,94,.28); }
.validation-status.fail { color: #fca5a5; background: rgba(239,68,68,.12); border: 1px solid rgba(239,68,68,.28); }
button.primary { border: 0; border-radius: 8px; background: #2563eb; color: #fff; padding: 8px 14px; cursor: pointer; font: inherit; font-size: 12px; font-weight: 600; }
button.primary:hover { background: #1d4ed8; }
button.secondary { border: 1px solid rgba(148,163,184,.24); border-radius: 8px; background: rgba(255,255,255,.06); color: #dbe4ef; padding: 7px 13px; cursor: pointer; font: inherit; font-size: 12px; }
button.secondary:hover { background: rgba(255,255,255,.12); }
button.small { padding: 4px 9px; font-size: 10.5px; }
button.danger { border: 1px solid rgba(239,68,68,.3); border-radius: 8px; background: rgba(239,68,68,.1); color: #fca5a5; padding: 7px 12px; cursor: pointer; font: inherit; font-size: 11.5px; }
button:disabled { opacity: .55; cursor: default; }

/* ---- 亮色主题（默认）：首次进入使用亮色，仍可在右上角切回暗色 ---- */
.studio[data-theme='light'] {
  color: #1f2937;
  background: radial-gradient(1100px 640px at 78% -10%, #dbeafe 0%, transparent 62%), linear-gradient(160deg, #f8fafc, #eef2f7 52%, #e7edf5);
}
.studio[data-theme='light'] .back { border-color: rgba(15,23,42,.16); background: rgba(255,255,255,.78); color: #475569; }
.studio[data-theme='light'] .back:hover { background: #fff; color: #0f172a; }
.studio[data-theme='light'] p { color: #64748b; }
.studio[data-theme='light'] .panel,
.studio[data-theme='light'] .preview-card,
.studio[data-theme='light'] .form-card {
  border-color: #dbe3ee;
  background: rgba(255,255,255,.82);
  box-shadow: 0 18px 48px rgba(15,23,42,.08);
}
.studio[data-theme='light'] .panel-title { color: #334155; }
.studio[data-theme='light'] .muted,
.studio[data-theme='light'] .empty-line,
.studio[data-theme='light'] .pkg__meta,
.studio[data-theme='light'] .ver__size,
.studio[data-theme='light'] .ver__meta,
.studio[data-theme='light'] .logs { color: #64748b; }
.studio[data-theme='light'] .pkg { background: rgba(248,250,252,.82); color: #1f2937; }
.studio[data-theme='light'] .pkg:hover { background: #f1f5f9; }
.studio[data-theme='light'] .pkg.active { border-color: rgba(2,122,255,.5); background: #e8f1ff; }
.studio[data-theme='light'] .ver { border-color: #e2e8f0; background: #f8fafc; }
.studio[data-theme='light'] .tag { background: #eef2f7; color: #475569; }
.studio[data-theme='light'] .tag.compiled { background: #e0f2fe; color: #0369a1; }
.studio[data-theme='light'] .ver__ops button { border-color: #d6deea; background: #fff; color: #334155; }
.studio[data-theme='light'] .preview-head { color: #334155; }
.studio[data-theme='light'] .stage {
  border-color: #d9e1ec;
  background: repeating-conic-gradient(rgba(15,23,42,.045) 0% 25%, transparent 0% 50%) 50% / 18px 18px, #f4f7fb;
}
.studio[data-theme='light'] label { color: #475569; }
.studio[data-theme='light'] input,
.studio[data-theme='light'] select,
.studio[data-theme='light'] textarea {
  border-color: #d6deea;
  background: #fff;
  color: #0f172a;
}
.studio[data-theme='light'] input:focus,
.studio[data-theme='light'] select:focus,
.studio[data-theme='light'] textarea:focus {
  border-color: rgba(2,122,255,.65);
  box-shadow: 0 0 0 3px rgba(2,122,255,.1);
}
.studio[data-theme='light'] .tabs button { color: #64748b; }
.studio[data-theme='light'] .tabs button.active { color: #0f172a; border-bottom-color: #027aff; }
.studio[data-theme='light'] .manifest { border-color: #dbe3ee; background: #f8fafc; color: #334155; }
.studio[data-theme='light'] .validation-status.ok { color: #15803d; background: #ecfdf3; border-color: #bbf7d0; }
.studio[data-theme='light'] .validation-status.fail { color: #b91c1c; background: #fef2f2; border-color: #fecaca; }
.studio[data-theme='light'] button.secondary { border-color: #d6deea; background: rgba(255,255,255,.9); color: #334155; }
.studio[data-theme='light'] button.secondary:hover { background: #eef4ff; }
.studio[data-theme='light'] .theme-switch { border-color: #d6deea; background: #fff; }
.studio[data-theme='light'] .theme-switch button { color: #64748b; }
.studio[data-theme='light'] .theme-switch button.active { background: #027aff; color: #fff; }
@media (max-width: 900px) {
  .layout { grid-template-columns: 1fr; }
  .panel { max-height: none; }
  .grid2 { grid-template-columns: 1fr; }
}
</style>
