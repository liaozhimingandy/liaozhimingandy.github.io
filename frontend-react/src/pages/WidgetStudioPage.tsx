import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { compileWidgetSfc } from '@/widget-sfc/compiler'
import {
  createVersion,
  createWidget,
  deleteWidget,
  downloadScript,
  getWidget,
  listMyWidgets,
  patchWidget,
  publishVersion,
  type WidgetManifest,
  type WidgetPackage,
  type WidgetVersion,
} from '@/core/services/widgets'
import { cloudConfig } from '@/core/config'
import { PortalApiError } from '@/core/services/portal/api'
import { StudioSfcPreview, type StudioPreviewHandle } from '@/widget-studio/StudioSfcPreview'
import { EXAMPLE_SOURCES, buildStarter, type StudioTheme } from '@/widget-studio/starter'
import { buildWidgetAiPrompt } from '@/widget-studio/aiPrompt'
import '@/styles/widget-studio.css'

const THEME_KEY = 'also.widget-studio.theme'
const MAX_SOURCE_BYTES = 1_500_000
const MAX_COMPILED_BYTES = 2_000_000
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/
const TAG_RE = /^[a-z][a-z0-9]*-[a-z0-9-]+$/

const PERMISSIONS = [
  { id: 'storage', label: '本地存储' },
  { id: 'http', label: 'HTTP 请求' },
  { id: 'location', label: '定位' },
  { id: 'router', label: '打开链接' },
  { id: 'clipboard', label: '剪贴板' },
  { id: 'fullscreen', label: '全屏' },
  { id: 'auth', label: '登录信息' },
] as const

function readTheme(): StudioTheme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch { /* localStorage 不可用时保持亮色 */ }
  return 'light'
}

function utf8Size(value: string): number {
  return new TextEncoder().encode(value).length
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function scriptForPreview(source: string): string {
  return source.replace(/<\/script/gi, '<\\/script')
}

function previewSize(size: WidgetManifest['defaultSize']): { width: string; height: string } {
  if (size === 'small') return { width: '180px', height: '180px' }
  if (size === 'large') return { width: '380px', height: '380px' }
  return { width: '380px', height: '180px' }
}

async function copyText(value: string): Promise<void> {
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '-999px'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  let copied = false
  try { copied = document.execCommand('copy') } catch { copied = false }
  document.body.removeChild(textarea)
  if (copied) return
  if (!navigator.clipboard?.writeText) throw new Error('浏览器不支持剪贴板写入')
  await navigator.clipboard.writeText(value)
}

async function sha256Hex(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) return ''
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

const initialTheme = readTheme()
const initialStarter = buildStarter({
  slug: 'my-widget',
  name: '我的小组件',
  description: '',
  tag: 'also-my-widget',
  defaultSize: 'medium',
  permissions: [],
  theme: initialTheme,
})

export function WidgetStudioPage() {
  const navigate = useNavigate()
  const [theme, setTheme] = useState<StudioTheme>(initialTheme)
  const [packages, setPackages] = useState<WidgetPackage[]>([])
  const [selected, setSelected] = useState<WidgetPackage | null>(null)
  const [versions, setVersions] = useState<WidgetVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<'code' | 'manifest'>('code')
  const [form, setForm] = useState({
    slug: 'my-widget',
    name: '我的小组件',
    description: '',
    author_name: '',
    visibility: 'private' as 'private' | 'public',
  })
  const [manifest, setManifest] = useState<WidgetManifest>({
    slug: 'my-widget',
    name: '我的小组件',
    version: 1,
    tag: 'also-my-widget',
    defaultSize: 'medium',
    permissions: [],
  })
  const [code, setCode] = useState(initialStarter)
  const [previewSrc, setPreviewSrc] = useState('')
  const [previewKey, setPreviewKey] = useState(0)
  const [logs, setLogs] = useState<string[]>([])
  const [previewReady, setPreviewReady] = useState(false)
  const [validationState, setValidationState] = useState<{ ok: boolean; text: string } | null>(null)
  const [aiPromptCopied, setAiPromptCopied] = useState(false)
  const previewRef = useRef<StudioPreviewHandle | null>(null)
  const autoPreviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const aiPromptTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const isSfc = /<template[\s>]/.test(code) && /<manifest[\s>]/.test(code)
  const size = `${(code.length / 1024).toFixed(1)} KB`

  const pushLog = (level: string, message: string) => {
    const prefix = level === 'error' ? '✗' : level === 'ok' ? '✓' : 'ℹ'
    setLogs((prev) => [...prev.slice(-30), `${prefix} ${message}`])
    if (level === 'ok' || (level === 'info' && message.includes('已注册自定义元素'))) setPreviewReady(true)
  }

  const buildPreviewHtml = () => {
    const tag = escapeHtml(manifest.tag.trim())
    const source = scriptForPreview(code)
    const dark = theme === 'dark'
    const previewBg = dark ? '#0d1422' : '#f4f7fb'
    const previewText = dark ? '#e6ebf3' : '#1f2937'
    const emptyText = dark ? '#94a3b8' : '#64748b'
    return `<!doctype html>
<html data-theme="${theme}"><head><meta charset="utf-8" />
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

  const runPreview = () => {
    setLogs([])
    setPreviewReady(false)
    if (isSfc) {
      setPreviewSrc('')
      previewRef.current?.run()
      return
    }
    previewRef.current?.cleanup()
    setPreviewSrc(buildPreviewHtml())
    setPreviewKey((value) => value + 1)
  }

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      const payload = event.data as { __alsoStudio?: boolean; level?: string; message?: string } | null
      if (!payload?.__alsoStudio || typeof payload.message !== 'string') return
      const frame = document.querySelector<HTMLIFrameElement>('#widget-preview-frame')
      if (frame?.contentWindow && event.source !== frame.contentWindow) return
      pushLog(payload.level ?? 'info', payload.message.slice(0, 300))
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])

  useEffect(() => {
    void (async () => {
      try { setPackages(await listMyWidgets()) } catch (e) {
        setError(e instanceof PortalApiError ? (e.status === 401 ? '请先在应用中心登录，再返回组件工作室。' : e.message) : '读取组件列表失败')
      } finally { setLoading(false) }
    })()
    const timer = setTimeout(() => runPreview(), 0)
    return () => clearTimeout(timer)
    // 首次挂载只跑一次预览；后续由源码防抖触发。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    setValidationState(null)
    setAiPromptCopied(false)
    if (!isSfc) return
    if (autoPreviewTimer.current) clearTimeout(autoPreviewTimer.current)
    autoPreviewTimer.current = setTimeout(() => runPreview(), 350)
    return () => {
      if (autoPreviewTimer.current) clearTimeout(autoPreviewTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  useEffect(() => () => {
    previewRef.current?.cleanup()
    if (autoPreviewTimer.current) clearTimeout(autoPreviewTimer.current)
    if (aiPromptTimer.current) clearTimeout(aiPromptTimer.current)
  }, [])

  const currentManifest = useMemo<WidgetManifest>(() => {
    const nextVersion = Math.max(selected?.latest_version ?? 0, versions[0]?.version ?? 0) + 1
    return {
      slug: form.slug.trim(),
      name: form.name.trim(),
      description: form.description.trim(),
      version: nextVersion,
      tag: manifest.tag.trim(),
      defaultSize: manifest.defaultSize,
      permissions: manifest.permissions ?? [],
      author: form.author_name.trim(),
    }
  }, [form, manifest, selected, versions])

  const resetDraft = () => {
    setSelected(null)
    setVersions([])
    setForm({ slug: 'my-widget', name: '我的小组件', description: '', author_name: '', visibility: 'private' })
    setManifest({ slug: 'my-widget', name: '我的小组件', version: 1, tag: 'also-my-widget', defaultSize: 'medium', permissions: [] })
    setCode(buildStarter({
      slug: 'my-widget', name: '我的小组件', description: '', tag: 'also-my-widget',
      defaultSize: 'medium', permissions: [], theme,
    }))
    setError('')
    setNotice('已新建 .widget 草稿，可直接编辑')
  }

  const loadExample = (name: 'clock' | 'todo') => {
    setSelected(null)
    setVersions([])
    const source = EXAMPLE_SOURCES[name]
    setCode(source)
    const tag = source.match(/"tag"\s*:\s*"([^"]+)"/)?.[1]
    if (tag) setManifest((prev) => ({ ...prev, tag }))
    const exampleSize = source.match(/"defaultSize"\s*:\s*"([^"]+)"/)?.[1]
    if (exampleSize === 'small' || exampleSize === 'medium' || exampleSize === 'large') {
      setManifest((prev) => ({ ...prev, defaultSize: exampleSize }))
    }
    setError('')
    setNotice(`已载入 ${name}.widget 示例（template / script / manifest / style 单文件）`)
  }

  const selectPackage = async (item: WidgetPackage) => {
    setSelected(item)
    setError('')
    setNotice(`已打开 ${item.name}`)
    setForm({
      slug: item.slug,
      name: item.name,
      description: item.description,
      author_name: item.author_name,
      visibility: item.visibility,
    })
    try {
      const detail = await getWidget(item.id)
      setVersions(detail.versions)
      setSelected(detail.item)
      const latest = detail.versions.find((v) => v.status === 'published') ?? detail.versions[0]
      if (latest) {
        setManifest({
          ...latest.manifest,
          slug: item.slug,
          name: item.name,
          version: latest.version,
          tag: latest.manifest.tag || `also-${item.slug}`,
          defaultSize: latest.manifest.defaultSize || 'medium',
          permissions: [...(latest.manifest.permissions ?? [])],
        })
        try { setCode(await downloadScript(item.id, latest.version)) } catch { setCode(buildStarter({
          slug: item.slug, name: item.name, description: item.description,
          tag: latest.manifest.tag || `also-${item.slug}`,
          defaultSize: latest.manifest.defaultSize || 'medium',
          permissions: latest.manifest.permissions ?? [], theme,
        })) }
      } else {
        const tag = `also-${item.slug}`
        setManifest({ slug: item.slug, name: item.name, version: 1, tag, defaultSize: 'medium', permissions: [] })
        setCode(buildStarter({ slug: item.slug, name: item.name, description: item.description, tag, defaultSize: 'medium', permissions: [], theme }))
      }
      setTab('code')
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '读取组件包失败')
    }
  }

  const setStudioTheme = (next: StudioTheme) => {
    if (theme === next) return
    setTheme(next)
    try { localStorage.setItem(THEME_KEY, next) } catch { /* ignore */ }
    setTimeout(() => runPreview(), 0)
  }

  const compileForPublish = (source = code, tag = manifest.tag.trim(), slug = form.slug.trim()): string => {
    const trimmed = source.trim()
    if (!trimmed) throw new Error('源码不能为空')
    if (utf8Size(trimmed) > MAX_SOURCE_BYTES) throw new Error('源码超过 1.5MB 上限')
    if (!/<template[\s>]/.test(trimmed) || !/<manifest[\s>]/.test(trimmed)) {
      throw new Error('社区发布只支持 .widget 单文件 SFC；历史 ESM/JS 请先改造成 .widget 再发布')
    }
    if (!slug || !SLUG_RE.test(slug)) throw new Error('slug 格式不合法，无法生成编译产物')
    if (!tag || !TAG_RE.test(tag)) throw new Error('tag 格式不合法，无法生成编译产物')
    const result = compileWidgetSfc(trimmed, { filename: `${slug}.widget`, runtimeImport: '', format: 'function', tag })
    const issues = result.issues.map((issue) => `[${issue.block}] ${issue.message}`)
    if (issues.length) throw new Error(issues.join('；'))
    if (!result.code.trim()) throw new Error('编译产物为空')
    if (utf8Size(result.code) > MAX_COMPILED_BYTES) {
      throw new Error(`编译产物 ${Math.round(utf8Size(result.code) / 1024)}KB，超过 2MB 上限`)
    }
    try { new Function('createWidgetComponent', 'tag', result.code) } catch (err) {
      throw new Error(`编译产物无法通过语法解析：${err instanceof Error ? err.message : '未知错误'}`)
    }
    return result.code
  }

  const validate = (): string => {
    const slug = form.slug.trim()
    if (!SLUG_RE.test(slug)) return 'slug 只能是小写字母/数字/连字符，3~64 位，首尾不能是连字符'
    if (!form.name.trim()) return '组件名称不能为空'
    if (!TAG_RE.test(manifest.tag.trim())) return 'tag 必须是包含连字符的自定义元素名，如 also-my-widget'
    if (!code.trim()) return '源码不能为空'
    if (utf8Size(code) > MAX_SOURCE_BYTES) return '源码超过 1.5MB 上限'
    if (!isSfc) return '社区发布只支持 .widget 单文件 SFC；历史 ESM/JS 请先改造成 .widget 再发布'
    return ''
  }

  const runValidation = () => {
    setError('')
    setNotice('')
    setLogs([])
    const problem = validate()
    if (problem) {
      setValidationState({ ok: false, text: problem })
      setError(`本地校验未通过：${problem}`)
      pushLog('error', `本地校验未通过：${problem}`)
      return
    }
    try {
      const started = performance.now()
      const compiled = compileForPublish()
      const elapsed = Math.round(performance.now() - started)
      setValidationState({
        ok: true,
        text: `校验通过 · 源码 ${Math.round(utf8Size(code) / 1024)}KB → 产物 ${Math.round(utf8Size(compiled) / 1024)}KB · ${elapsed}ms`,
      })
      pushLog('ok', `manifest / 源码大小 / 编译产物 / 语法解析 全部通过（${elapsed}ms）`)
      setNotice('本地校验通过，可以保存或发布')
    } catch (err) {
      const reason = err instanceof Error ? err.message : '编译失败'
      setValidationState({ ok: false, text: `校验失败 · ${reason}` })
      setError(`本地校验未通过：${reason}`)
      pushLog('error', `本地校验未通过：${reason}`)
    }
  }

  const copyAiPrompt = async () => {
    const payload = { slug: form.slug.trim(), tag: manifest.tag.trim(), source: code }
    let prompt: string
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    try {
      const resp = await fetch(`${cloudConfig().apiBase}/v1/widgets/prompt/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      if (!resp.ok) throw new Error(`后端 ${resp.status}`)
      prompt = await resp.text()
      if (!prompt.trim()) throw new Error('后端返回空提示词')
    } catch (remoteError) {
      console.warn('[widget-studio] 后端提示词不可用，改用本地模块:', remoteError)
      prompt = buildWidgetAiPrompt(payload)
    } finally {
      clearTimeout(timeout)
    }
    try {
      await copyText(prompt)
      setAiPromptCopied(true)
      setNotice(`AI 提示词已复制（${Math.round(utf8Size(prompt) / 1024)}KB），粘贴给大模型并在末尾补充需求`)
      pushLog('ok', 'AI 提示词已复制到剪贴板')
      if (aiPromptTimer.current) clearTimeout(aiPromptTimer.current)
      aiPromptTimer.current = setTimeout(() => setAiPromptCopied(false), 4000)
    } catch (err) {
      const reason = err instanceof Error ? err.message : '剪贴板不可用'
      setError(`复制失败：${reason}`)
      pushLog('error', `复制 AI 提示词失败：${reason}`)
    }
  }

  const savePackageMeta = async (item: WidgetPackage): Promise<WidgetPackage> => {
    const updated = await patchWidget(item.id, {
      name: form.name.trim(),
      description: form.description.trim(),
      author_name: form.author_name.trim(),
      visibility: form.visibility,
    })
    setSelected(updated)
    setPackages((prev) => prev.map((p) => p.id === updated.id ? updated : p))
    return updated
  }

  const ensurePackage = async (): Promise<WidgetPackage> => {
    if (selected) return savePackageMeta(selected)
    const item = await createWidget({
      slug: form.slug.trim(),
      name: form.name.trim(),
      description: form.description.trim(),
      author_name: form.author_name.trim(),
      visibility: form.visibility,
    })
    setSelected(item)
    setPackages((prev) => [item, ...prev])
    return item
  }

  const upload = async (publish: boolean) => {
    const problem = validate()
    if (problem) { setError(problem); return }
    setBusy(publish ? 'upload-publish' : 'upload-draft')
    setError('')
    setNotice('')
    let compiled = ''
    try {
      compiled = compileForPublish()
      pushLog('ok', `本地校验通过：源码 ${Math.round(utf8Size(code) / 1024)}KB，编译产物 ${Math.round(utf8Size(compiled) / 1024)}KB`)
    } catch (err) {
      const reason = err instanceof Error ? err.message : '编译失败'
      setError(`本地校验未通过：${reason}`)
      pushLog('error', `本地校验未通过：${reason}`)
      setBusy('')
      return
    }
    try {
      const latest = versions[0]
      if (latest) {
        const digest = await sha256Hex(code.trim())
        if (digest && digest === latest.sha256) {
          if (!publish) {
            setNotice(`内容与最新草稿 v${latest.version} 完全相同，未生成新版本`)
            return
          }
          if (latest.status !== 'published' || selected?.status !== 'published') {
            const published = await publishVersion(selected!.id, latest.version)
            setSelected(published.package)
            setVersions((prev) => prev.map((v) => v.id === published.item.id ? published.item : v))
            await refreshPackages()
            setNotice(`已发布 v${latest.version}（复用相同内容，未生成新版本）`)
            return
          }
          setNotice(`内容与已发布 v${latest.version} 完全相同，未生成新版本`)
          return
        }
      }
      const pkg = await ensurePackage()
      const result = await createVersion(pkg.id, {
        manifest: currentManifest,
        script: code,
        compiled,
        publish,
      })
      setSelected(result.package)
      setVersions((prev) => [result.item, ...prev.filter((v) => v.version !== result.item.version)])
      await refreshPackages()
      if (result.reused) {
        setNotice(result.unchanged
          ? `内容与 v${result.item.version} 完全相同，未生成新版本`
          : `已${publish ? '发布' : '保存'} v${result.item.version}（复用相同内容，未生成新版本）`)
      } else {
        setNotice(publish
          ? `已发布 v${result.item.version}（源码 ${Math.round(result.item.size / 1024)}KB，编译产物 ${Math.round((result.item.compiled_size ?? utf8Size(compiled)) / 1024)}KB）`
          : `已保存草稿 v${result.item.version}，编译产物 ${Math.round((result.item.compiled_size ?? utf8Size(compiled)) / 1024)}KB`)
      }
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '上传失败')
    } finally {
      setBusy('')
    }
  }

  const refreshPackages = async () => {
    setPackages(await listMyWidgets())
  }

  const publishExisting = async (version: WidgetVersion) => {
    if (!selected) return
    setBusy(`publish-${version.version}`)
    setError('')
    let compiled = ''
    try {
      const source = await downloadScript(selected.id, version.version)
      compiled = compileForPublish(source, version.manifest.tag || manifest.tag.trim(), selected.slug)
      pushLog('ok', `v${version.version} 本地校验通过：编译产物 ${Math.round(utf8Size(compiled) / 1024)}KB`)
      if (version.has_compiled) compiled = ''
    } catch (err) {
      const reason = err instanceof Error ? err.message : '编译失败'
      setError(`本地校验未通过：${reason}`)
      pushLog('error', `v${version.version} 本地校验未通过：${reason}`)
      setBusy('')
      return
    }
    try {
      const result = await publishVersion(selected.id, version.version, compiled || undefined)
      setSelected(result.package)
      setVersions((prev) => prev.map((v) => v.id === result.item.id ? result.item : v))
      await refreshPackages()
      setNotice(`已发布 v${version.version}${result.item.has_compiled ? '（含预编译产物）' : ''}`)
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '发布失败')
    } finally {
      setBusy('')
    }
  }

  const removePackage = async () => {
    if (!selected) return
    if (!window.confirm(`删除组件包「${selected.name}」及其全部版本？此操作不可恢复。`)) return
    setBusy('delete')
    try {
      await deleteWidget(selected.id)
      setPackages((prev) => prev.filter((p) => p.id !== selected.id))
      setSelected(null)
      setVersions([])
      setNotice('已删除组件包')
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '删除失败')
    } finally {
      setBusy('')
    }
  }

  const loadVersion = async (version: WidgetVersion) => {
    if (!selected) return
    setBusy(`load-${version.version}`)
    try {
      setCode(await downloadScript(selected.id, version.version))
      setManifest({
        ...version.manifest,
        slug: selected.slug,
        name: selected.name,
        version: version.version,
        tag: version.manifest.tag,
        defaultSize: version.manifest.defaultSize || 'medium',
        permissions: [...(version.manifest.permissions ?? [])],
      })
      setNotice(`已载入 v${version.version} 到编辑器（再保存会创建新版本）`)
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : '读取脚本失败')
    } finally {
      setBusy('')
    }
  }

  const statusText = !selected ? '未保存草稿' : `${selected.status} · latest v${selected.latest_version}`

  return (
    <div className="studio" data-theme={theme}>
      <header className="studio-head">
        <div className="brand">
          <button className="back" type="button" onClick={() => navigate('/')}>← 返回导航</button>
          <div>
            <h1>Widget Studio</h1>
            <p>.widget 单文件组件 · 实时编译预览 · 上传发布 · 版本管理</p>
          </div>
        </div>
        <div className="head-actions">
          <div className="theme-switch" role="group" aria-label="平台主题">
            <button type="button" className={theme === 'light' ? 'active' : ''} onClick={() => setStudioTheme('light')}>☀ 亮色</button>
            <button type="button" className={theme === 'dark' ? 'active' : ''} onClick={() => setStudioTheme('dark')}>☾ 暗色</button>
          </div>
          <span className={`pill${previewReady ? ' ok' : ''}`}>{previewReady ? '预览已运行' : '等待预览'}</span>
          <button className="secondary" type="button" onClick={() => loadExample('clock')}>示例 · 时钟</button>
          <button className="secondary" type="button" onClick={() => loadExample('todo')}>示例 · 待办</button>
          <button className="secondary" type="button" onClick={resetDraft}>新建草稿</button>
        </div>
      </header>

      {error && <div className="banner banner--error">{error}</div>}
      {notice && <div className="banner banner--ok">{notice}</div>}

      <div className="layout">
        <aside className="panel">
          <div className="panel-title"><span>我的组件</span><span className="muted">{packages.length}</span></div>
          {loading ? <div className="empty-line">加载中…</div> : (
            <>
              {!packages.length && <div className="empty-line">还没有组件包，先在右侧填写信息并保存。</div>}
              {packages.map((pkg) => (
                <button key={pkg.id} className={`pkg${selected?.id === pkg.id ? ' active' : ''}`} type="button" onClick={() => void selectPackage(pkg)}>
                  <span className="pkg__name">{pkg.name}</span>
                  <span className="pkg__meta">{pkg.slug} · v{pkg.latest_version} · {pkg.status}</span>
                </button>
              ))}
            </>
          )}

          {selected && (
            <>
              <div className="panel-title panel-title--versions"><span>版本</span><span className="muted">{versions.length}</span></div>
              <div className="versions">
                {versions.map((ver) => (
                  <div key={ver.id} className="ver">
                    <div className="ver__top">
                      <strong>v{ver.version}</strong>
                      <span className={`tag ${ver.status}`}>{ver.status}</span>
                      {ver.has_compiled && <span className="tag compiled">预编译</span>}
                      <span className="ver__size">
                        {(ver.size / 1024).toFixed(1)}KB{ver.has_compiled ? ` / ${((ver.compiled_size || 0) / 1024).toFixed(1)}KB` : ''}
                      </span>
                    </div>
                    <div className="ver__meta">{ver.manifest.tag} · {ver.manifest.defaultSize}</div>
                    <div className="ver__ops">
                      <button type="button" disabled={!!busy} onClick={() => void loadVersion(ver)}>载入</button>
                      {ver.status !== 'published' && (
                        <button type="button" className="primary" disabled={!!busy} onClick={() => void publishExisting(ver)}>发布</button>
                      )}
                    </div>
                  </div>
                ))}
                {!versions.length && <div className="empty-line">还没有版本，保存后会生成 v1。</div>}
              </div>
            </>
          )}
        </aside>

        <section className="main">
          <div className="preview-card">
            <div className="preview-head">
              <span>{isSfc ? 'SFC 实时预览' : '沙箱预览'}</span>
              <span className="muted">{isSfc ? '浏览器端编译 .widget · 与 Registry 同一 compiler' : 'sandbox="allow-scripts" · 无 same-origin'}</span>
              <button className="secondary small" type="button" onClick={runPreview}>刷新预览</button>
            </div>
            <div className="stage" style={previewSize(manifest.defaultSize)}>
              {isSfc ? (
                <StudioSfcPreview
                  ref={previewRef}
                  source={code}
                  theme={theme}
                  size={manifest.defaultSize ?? 'medium'}
                  onLog={pushLog}
                  onReady={() => setPreviewReady(true)}
                />
              ) : (
                <iframe
                  id="widget-preview-frame"
                  key={previewKey}
                  srcDoc={previewSrc}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  title="小组件预览"
                />
              )}
            </div>
            <div className="logs">
              {logs.map((line, index) => <div key={index} className="log">{line}</div>)}
              {!logs.length && <div className="log muted">{isSfc ? '停止输入约 350ms 后自动编译；也可以点「刷新预览」。' : '编辑代码后点「刷新预览」；运行日志会出现在这里。'}</div>}
            </div>
          </div>

          <div className="form-card">
            <div className="grid2">
              <label>slug <input value={form.slug} disabled={!!selected} maxLength={64} placeholder="my-widget" onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label>
              <label>名称 <input value={form.name} maxLength={80} placeholder="我的小组件" onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label>自定义元素 tag <input value={manifest.tag} maxLength={80} placeholder="also-my-widget" onChange={(e) => setManifest({ ...manifest, tag: e.target.value })} /></label>
              <label>默认占格
                <select value={manifest.defaultSize ?? 'medium'} onChange={(e) => setManifest({ ...manifest, defaultSize: e.target.value as WidgetManifest['defaultSize'] })}>
                  <option value="small">small · 1x1</option>
                  <option value="medium">medium · 2x1</option>
                  <option value="large">large · 2x2</option>
                </select>
              </label>
              <label>可见性
                <select value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value as 'private' | 'public' })}>
                  <option value="private">private · 仅自己</option>
                  <option value="public">public · 公开目录</option>
                </select>
              </label>
              <label>作者署名 <input value={form.author_name} maxLength={80} placeholder="可选" onChange={(e) => setForm({ ...form, author_name: e.target.value })} /></label>
            </div>
            <label className="full">简介 <input value={form.description} maxLength={2000} placeholder="一句话介绍这个组件" onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            <div className="perms">
              <span>声明能力：</span>
              {PERMISSIONS.map((permission) => (
                <label key={permission.id} className="check">
                  <input
                    type="checkbox"
                    checked={(manifest.permissions ?? []).includes(permission.id)}
                    onChange={(e) => {
                      const current = manifest.permissions ?? []
                      setManifest({
                        ...manifest,
                        permissions: e.target.checked
                          ? [...current, permission.id]
                          : current.filter((id) => id !== permission.id),
                      })
                    }}
                  />
                  {permission.label}
                </label>
              ))}
            </div>

            <div className="tabs">
              <button type="button" className={tab === 'code' ? 'active' : ''} onClick={() => setTab('code')}>.widget 源码</button>
              <button type="button" className={tab === 'manifest' ? 'active' : ''} onClick={() => setTab('manifest')}>清单预览</button>
              <span className="spacer" />
              <span className="muted">{size} · {statusText}</span>
            </div>
            {tab === 'code' ? (
              <textarea
                className="code"
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="<template> … </template>  +  <script>export default { … }</script>  +  <manifest>…</manifest>"
              />
            ) : (
              <pre className="manifest">{JSON.stringify(currentManifest, null, 2)}</pre>
            )}

            <div className="actions">
              <button className="secondary" type="button" onClick={() => setCode(buildStarter({
                slug: form.slug, name: form.name, description: form.description,
                tag: manifest.tag, defaultSize: manifest.defaultSize ?? 'medium',
                permissions: manifest.permissions ?? [], theme,
              }))}>插入脚手架</button>
              <button className="secondary" type="button" disabled={!!busy} aria-label="复制 AI 提示词" title="复制完整规范与当前源码，可直接发给大模型生成 .widget" onClick={() => void copyAiPrompt()}>
                {aiPromptCopied ? '已复制提示词' : '复制 AI 提示词'}
              </button>
              <button className="secondary" type="button" disabled={!!busy} onClick={runValidation}>校验</button>
              {validationState && (
                <span className={`validation-status ${validationState.ok ? 'ok' : 'fail'}`} role="status" aria-live="polite">
                  {validationState.text}
                </span>
              )}
              <span className="spacer" />
              <button className="secondary" type="button" disabled={!!busy} onClick={() => void upload(false)}>{busy === 'upload-draft' ? '保存中…' : '保存为草稿版本'}</button>
              <button className="primary" type="button" disabled={!!busy} onClick={() => void upload(true)}>{busy === 'upload-publish' ? '发布中…' : '保存并发布'}</button>
              {selected && <button className="danger" type="button" disabled={!!busy} onClick={() => void removePackage()}>删除包</button>}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
