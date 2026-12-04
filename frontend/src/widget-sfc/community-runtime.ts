/**
 * 社区 `.widget` 的浏览器端动态编译与注册。
 *
 * 卡片只保存 packageId + version + 配置；源码由这里按需从后端脚本接口加载：
 *  1. `downloadScript(packageId, version)` 取 `.widget` 源文本；
 *  2. 用与 Studio / 构建脚本相同的 compiler 编译；
 *  3. 生成本安装唯一 tag（同包多版本可共存，避免 customElements 重复注册）；
 *  4. 用 `new Function` 注入同一个 createWidgetComponent，完成运行时注册。
 *
 * 约束：社区组件必须是自包含 SFC，不允许 `<script>` 顶层 import 裸模块。
 */
import { compileWidgetSfc } from './compiler.ts'
import { createWidgetComponent } from './runtime/component.ts'
import type { WidgetManifest } from '../widgets/widget-contract.ts'
import type { CommunityWidgetRef } from '../navigation/types.ts'

export interface CommunityRuntimeWidget {
  tag: string
  manifest: WidgetManifest
  version: string
}

/** 源码加载器可注入，便于测试或未来换成本地缓存实现。 */
export type CommunitySourceLoader = (ref: CommunityWidgetRef) => Promise<string>

const pending = new Map<string, Promise<CommunityRuntimeWidget>>()
const registered = new Map<string, CommunityRuntimeWidget>()
const installed = new Map<string, CommunityRuntimeWidget>()

function installKey(ref: CommunityWidgetRef): string {
  return `${ref.packageId}@${ref.version}`
}

async function loadCommunitySource(ref: CommunityWidgetRef): Promise<string> {
  try {
    // 运行时按需加载，避免纯编译测试/Node 环境静态解析前端服务层别名。
    const { downloadScript } = await import('../services/widgets.ts')
    return await downloadScript(ref.packageId, ref.version)
  } catch (error) {
    const reason = error instanceof Error ? error.message : '网络请求失败'
    throw new Error(`组件源码加载失败：${reason}`)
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

function stripGeneratedModule(code: string): string {
  const withoutImport = code.replace(
    /^import \{ createWidgetComponent \} from ([\s\S]*?)\n/m,
    '',
  )
  if (withoutImport === code) {
    throw new Error('动态编译产物缺少 runtime import，无法在浏览器内执行')
  }
  const withoutExport = withoutImport.replace(/\nexport default __Widget\s*$/m, '')
  if (withoutExport === withoutImport) {
    throw new Error('动态编译产物缺少默认导出，无法在浏览器内执行')
  }
  // script.header 可能带 import；浏览器 new Function 不能解析静态 import。
  if (/^\s*import\s/m.test(withoutExport)) {
    throw new Error('社区组件必须是自包含 SFC：请在 .widget 的 <script> 中移除 import 依赖')
  }
  return withoutExport
}

function executeWidgetModule(code: string): void {
  const body = `${stripGeneratedModule(code)}\nreturn __Widget`
  const factory = new Function('createWidgetComponent', body) as (
    create: typeof createWidgetComponent,
  ) => void
  factory(createWidgetComponent)
}

async function compileAndRegister(
  ref: CommunityWidgetRef,
  loadSource: CommunitySourceLoader,
): Promise<CommunityRuntimeWidget> {
  const source = await loadSource(ref)
  if (!source.trim()) throw new Error('组件源码为空，无法安装')

  const tag = communityRuntimeTag(ref, source)
  const cachedManifest = registered.get(tag)
  if (cachedManifest) return cachedManifest
  if (customElements.get(tag)) {
    throw new Error(`组件 tag 冲突：<${tag}> 已由其他实现注册，请刷新页面后重试`)
  }

  const result = compileWidgetSfc(source, {
    filename: `${ref.slug}-v${ref.version}.widget`,
    // 生成代码里的 import 会在执行前被剥离，这里仅提供可识别的占位路径。
    runtimeImport: '__COMMUNITY_RUNTIME__',
    tag,
  })
  const issue = result.issues[0]
  if (issue) throw new Error(`[${issue.block}] ${issue.message}`)
  if (!result.manifest) throw new Error('组件 Manifest 解析失败')
  if (!result.code) throw new Error('组件编译结果为空')

  executeWidgetModule(result.code)
  if (!customElements.get(tag)) throw new Error(`组件注册失败：<${tag}> 不存在`)
  const runtime = { tag, manifest: result.manifest, version: String(ref.version) }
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
