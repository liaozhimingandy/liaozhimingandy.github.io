/**
 * Widget SFC 编译类型（构建阶段使用，不进入组件运行时）。
 */
export interface WidgetSfcIssue {
  message: string
  block: 'file' | 'template' | 'script' | 'style' | 'config' | 'manifest'
  line?: number
  column?: number
}

export interface WidgetSfcDescriptor {
  filename: string
  template: string
  script: string
  style: string
  config: string
  manifest: string
}

export interface WidgetSfcScriptObject {
  name?: string
  state?: () => Record<string, unknown>
  computed?: Record<string, (...args: unknown[]) => unknown>
  watch?: Record<string, unknown>
  methods?: Record<string, (...args: unknown[]) => unknown>
  onWidgetCreate?: () => void | Promise<void>
  onWidgetMount?: () => void | Promise<void>
  onWidgetActivate?: () => void | Promise<void>
  onWidgetUpdate?: (changes: unknown) => void | Promise<void>
  onWidgetDeactivate?: () => void | Promise<void>
  onWidgetUnmount?: () => void | Promise<void>
  onWidgetDestroy?: () => void | Promise<void>
}

export interface WidgetSfcCompileOptions {
  filename: string
  /** 运行时 component.ts 的导入路径；相对 .widget 源文件目录。function 模式忽略。 */
  runtimeImport: string
  /**
   * 输出格式：
   * - module（默认）：ESM，构建期产物使用；
   * - function：无 import/export 的函数体，供社区运行时注入 createWidgetComponent 后执行。
   */
  format?: 'module' | 'function'
  /**
   * 可选运行时注册 tag 覆盖：社区组件同包多版本共存时，
   * 用安装级唯一 tag 避免 customElements 重复注册冲突。
   * 覆盖后会同步写入生成 Manifest，保证 defineWidget 校验一致。
   */
  tag?: string
}

export interface WidgetSfcCompileResult {
  code: string
  manifest: import('../widgets/widget-contract.ts').WidgetManifest
  templateSource: string
  configDefaults: Record<string, unknown>
  scriptSource: string
}
