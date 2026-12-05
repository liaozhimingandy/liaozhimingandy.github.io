/** 系统组件迁移：把历史 `widget` 卡片转成后台系统包引用。 */

import type { WidgetPackage } from '../services/widgets.ts'
import { isBuiltinWidgetKind, type NavBoard } from './types.ts'

/**
 * 只迁移非内置组件：时钟 / 下班倒计时 / 天气预报继续走前端 Registry。
 * 源码不写入卡片；运行时由 `LitWidgetCell` 按 packageId + version 拉取。
 */
export function migrateSystemWidgetCards(boards: NavBoard[], packages: WidgetPackage[]): number {
  const bySlug = new Map(packages.map((pkg) => [pkg.slug, pkg]))
  const byId = new Map(packages.map((pkg) => [pkg.id, pkg]))
  let changed = 0
  for (const board of boards) {
    for (const card of board.cards) {
      // 已是后台系统组件：随系统包发布的新版本（例如新增预编译产物）平滑升级，保留 data。
      if (card.community) {
        const pkg = byId.get(card.community.packageId)
        if (!pkg || !pkg.slug.startsWith('system-') || pkg.latest_version <= 0) continue
        if (card.community.version === pkg.latest_version) continue
        card.community = {
          ...card.community,
          version: pkg.latest_version,
          name: pkg.name || card.community.name,
          tag: pkg.manifest?.tag || card.community.tag,
          ...(pkg.description ? { description: pkg.description } : {}),
          ...(pkg.manifest?.permissions?.length ? { permissions: pkg.manifest.permissions } : {}),
        }
        delete card.community.sha256
        changed += 1
        continue
      }
      const kind = card.widget
      if (card.kind !== 'widget' || !kind || isBuiltinWidgetKind(kind)) continue
      const pkg = bySlug.get(`system-${kind}`)
      if (!pkg || pkg.latest_version <= 0) continue
      card.community = {
        packageId: pkg.id,
        version: pkg.latest_version,
        slug: pkg.slug,
        name: pkg.name || card.title,
        tag: pkg.manifest?.tag || `also-${kind}`,
        ...(pkg.description ? { description: pkg.description } : {}),
        ...(pkg.author_name ? { author: pkg.author_name } : {}),
        ...(pkg.manifest?.permissions?.length ? { permissions: pkg.manifest.permissions } : {}),
      }
      delete card.widget
      delete card.widgetId
      delete card.widgetVersion
      changed += 1
    }
  }
  return changed
}
