/**
 * 社区 `.widget` 的运行时装载与注册。
 *
 * 卡片只保存 packageId + version + 配置；正式运行时必须是发布时由 Studio
 * 预编译好的函数体（`format=function`）。这里不引入 SFC 编译器：
 *  - 编译只发生在开发工具 Widget Studio，不进导航首页；
 *  - 历史版本若只有源码没有 compiled，说明缺预编译产物，直接提示升级/重装；
 *  - 生成本安装唯一 tag 后执行 `new Function(...)` 并注册 customElement。
 *
 * 约束：社区组件必须是自包含 SFC，不允许 `<script>` 顶层 import 裸模块。
 */
import { createWidgetComponent } from './runtime/component.ts'
import type { WidgetManifest } from '../widgets/widget-contract.ts'
import type { CommunityWidgetRef } from '../navigation/types.ts'

export interface CommunityRuntimeWidget {
  tag: string
  manifest: WidgetManifest
  version: string
}

export interface CommunityRuntimePayload {
  code: string
  format: 'function' | 'sfc'
  sha256?: string
  /** 源码 sha256；预编译产物和源码路径用同一个安装级 tag。 */
  sourceSha256?: string
}

/** 运行时加载器可注入，便于测试或未来换成本地缓存实现。 */
export type CommunitySourceLoader = (
  ref: CommunityWidgetRef,
) => Promise<string | CommunityRuntimePayload>

const pending = new Map<string, Promise<CommunityRuntimeWidget>>()
const registered = new Map<string, CommunityRuntimeWidget>()
const installed = new Map<string, CommunityRuntimeWidget>()

function installKey(ref: CommunityWidgetRef): string {
  return `${ref.packageId}@${ref.version}`
}

async function loadCommunitySource(ref: CommunityWidgetRef): Promise<CommunityRuntimePayload> {
  try {
    // 运行时按需加载，避免纯编译测试/Node 环境静态解析前端服务层别名。
    const { downloadRuntime, listPublishedWidgets } = await import('../services/widgets.ts')
    const payload = await downloadRuntime(ref.packageId, ref.version)
    if (payload.format !== 'sfc') return payload

    // 历史安装卡片可能指向旧版源码。优先跟到最新已发布版本（Studio 发布时
    // 已预编译），仍然拿不到函数体时由上层给出“重装组件”提示，不加载编译器。
    const catalog = await listPublishedWidgets()
    const pkg = catalog.find((item) => item.id === ref.packageId)
    if (pkg && pkg.latest_version > ref.version) {
      return await downloadRuntime(pkg.id, pkg.latest_version)
    }
    return payload
  } catch (error) {
    const reason = error instanceof Error ? error.message : '网络请求失败'
    throw new Error(`组件运行时产物加载失败：${reason}`)
  }
}

function shortHash(value: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36).padStart(6, '0').slice(-6)
}

/** 安装级唯一 tag：同包不同版本、不同源码都能并存。 */
export function communityRuntimeTag(ref: CommunityWidgetRef, source = ''): string {
  const slug = ref.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '') || 'widget'
  const digest = (ref.sha256 || '').replace(/[^a-f0-9]/gi, '').slice(0, 6) || shortHash(source)
  return `also-community-${slug}-v${ref.version}-${digest}`
}

interface ExecutedWidgetModule {
  widget: CustomElementConstructor
  manifest?: WidgetManifest
}

/** 执行 function 模式产物；tag 是安装级唯一值，编译产物本身不写死 tag。 */
function executeWidgetModule(code: string, tag: string): ExecutedWidgetModule {
  const factory = new Function('createWidgetComponent', 'tag', code) as (
    create: typeof createWidgetComponent,
    runtimeTag: string,
  ) => ExecutedWidgetModule | CustomElementConstructor
  const result = factory(createWidgetComponent, tag)
  if (typeof result === 'function') return { widget: result }
  if (!result || typeof result.widget !== 'function') {
    throw new Error('编译产物未返回组件构造器')
  }
  return result
}

async function compileAndRegister(
  ref: CommunityWidgetRef,
  loadSource: CommunitySourceLoader,
): Promise<CommunityRuntimeWidget> {
  const loaded = await loadSource(ref)
  const payload: CommunityRuntimePayload = typeof loaded === 'string'
    ? { code: loaded, format: 'sfc' }
    : loaded
  const code = payload.code.trim()
  if (!code) throw new Error('组件运行时产物为空，无法安装')

  const tagRef = payload.sourceSha256
    ? { ...ref, sha256: payload.sourceSha256 }
    : ref
  const tag = communityRuntimeTag(tagRef, code)
  const cachedManifest = registered.get(tag)
  if (cachedManifest) return cachedManifest
  if (customElements.get(tag)) {
    throw new Error(`组件 tag 冲突：<${tag}> 已由其他实现注册，请刷新页面后重试`)
  }

  const executable = code
  if (payload.format === 'sfc') {
    // 旧版本只有源码、没有发布时预编译产物。导航页不承担编译职责，
    // 编译器只在 Widget Studio 里按需加载；这里提示版本过旧即可。
    throw new Error('该组件版本缺少预编译运行时，请到组件中心重新安装最新版本')
  }

  const executed = executeWidgetModule(executable, tag)
  const runtimeManifest = executed.manifest
  if (!runtimeManifest) throw new Error('编译产物缺少 Manifest')
  if (!customElements.get(tag)) throw new Error(`组件注册失败：<${tag}> 不存在`)
  const runtime = { tag, manifest: runtimeManifest, version: String(ref.version) }
  registered.set(tag, runtime)
  return runtime
}

export async function ensureCommunityWidget(
  ref: CommunityWidgetRef,
  loadSource: CommunitySourceLoader = loadCommunitySource,
): Promise<CommunityRuntimeWidget> {
  const key = installKey(ref)
  const alreadyLoaded = installed.get(key)
  if (alreadyLoaded) return alreadyLoaded

  const cached = pending.get(key)
  if (cached) return cached
  const task = compileAndRegister(ref, loadSource).then((runtime) => {
    installed.set(key, runtime)
    return runtime
  })
  pending.set(key, task)
  try {
    return await task
  } catch (error) {
    pending.delete(key)
    throw error
  }
}
