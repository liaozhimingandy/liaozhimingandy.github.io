/**
 * Manifest 生成：保留现有 WidgetManifest 形状。
 * 平台可确定的字段（tag/id/version/sdkVersion/publisherId/entry）自动生成，
 * 开发者通过 <manifest> 覆盖；发布系统后续可补充发布元数据。
 *
 * 本模块同时用于 Node 构建与浏览器 Studio，因此不依赖 node:path。
 */
import {
  WIDGET_DEFAULT_VERSION,
  WIDGET_SDK_VERSION,
  validateWidgetManifest,
  type WidgetCompatibility,
  type WidgetManifest,
  type WidgetPermission,
  type WidgetSizeTier,
} from '../widgets/widget-contract.ts'
import type { WidgetSfcConfig } from './config.ts'
import type { WidgetSfcIssue } from './types.ts'

function fileBaseName(filename: string): string {
  return filename.split(/[\\/]/).pop() ?? 'widget'
}

function defaultBaseName(filename: string): string {
  return fileBaseName(filename).replace(/\.widget$/i, '').replace(/[^a-zA-Z0-9-]/g, '-').toLowerCase()
}

function stringValue(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

export function buildWidgetManifest(
  filename: string,
  raw: Record<string, unknown>,
  config: WidgetSfcConfig,
): { manifest: WidgetManifest; issues: WidgetSfcIssue[] } {
  const issues: WidgetSfcIssue[] = []
  const base = defaultBaseName(filename)
  const manifest: WidgetManifest = {
    id: stringValue(raw.id, `also.${base}`),
    name: stringValue(raw.name, base),
    version: stringValue(raw.version, WIDGET_DEFAULT_VERSION),
    sdkVersion: stringValue(raw.sdkVersion, WIDGET_SDK_VERSION),
    publisherId: stringValue(raw.publisherId, 'also'),
    entry: stringValue(raw.entry, fileBaseName(filename)),
    tag: stringValue(raw.tag, `also-${base}`),
    description: typeof raw.description === 'string' ? raw.description : undefined,
    defaultSize: typeof raw.defaultSize === 'string' ? raw.defaultSize as WidgetSizeTier : undefined,
    permissions: Array.isArray(raw.permissions) ? raw.permissions as WidgetPermission[] : undefined,
    configSchema: raw.configSchema ?? (Object.keys(config).length ? config : undefined),
    dataSchema: raw.dataSchema,
    compatibility: raw.compatibility && typeof raw.compatibility === 'object'
      ? raw.compatibility as WidgetCompatibility
      : undefined,
  }

  for (const error of validateWidgetManifest(manifest)) {
    issues.push({ message: `Manifest 不合法：${error}`, block: 'manifest' })
  }
  return { manifest, issues }
}
