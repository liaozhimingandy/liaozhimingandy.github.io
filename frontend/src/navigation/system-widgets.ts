/** 系统组件迁移：把历史 `widget` 卡片转成后台系统包引用。 */

import type { WidgetPackage } from '../services/widgets.ts'
import { isBuiltinWidgetKind, type NavBoard } from './types.ts'
import { officialWidgetByKey } from '../widgets/official-widgets.ts'

const FOLDER_WIDGET_VERSION = officialWidgetByKey('folder')?.version ?? '1.0.0'

/**
 * 文件夹是高频内置组件：历史卡片即使来自早期社区包，也统一迁回本地
 * `also.folder` 实现，避免继续加载带旧样式的远端运行时。
 */
function migrateBuiltinFolderCards(boards: NavBoard[]): number {
  let changed = 0
  for (const board of boards) {
    for (const card of board.cards) {
      if (card.kind !== 'widget') continue
      const fromLegacyFolder = card.widget === 'folder' || card.widgetId === 'also.folder'
      const communityDesc = card.community
        ? `${card.community.tag ?? ''} ${card.community.slug ?? ''} ${card.community.name ?? ''}`
        : ''
      const fromCommunityFolder = Boolean(card.community && /folder|文件夹/i.test(communityDesc))
      if (!fromLegacyFolder && !fromCommunityFolder) continue
      let dirty = false
      if (card.community) { delete card.community; dirty = true }
      if (card.widget !== 'folder') { card.widget = 'folder'; dirty = true }
      if (card.widgetId !== 'also.folder') { card.widgetId = 'also.folder'; dirty = true }
      if (card.widgetVersion !== FOLDER_WIDGET_VERSION) { card.widgetVersion = FOLDER_WIDGET_VERSION; dirty = true }
      if (dirty) changed += 1
    }
  }
  return changed
}

/**
 * 社区组件版本迁移：
 *  - 历史系统组件卡片：转成后台系统包引用；
 *  - 已安装的社区组件：升级到最新已发布版本，确保拿到发布时预编译的
 *    `runtime/` 函数体，导航页不再为了旧版本源码加载 SFC 编译器；
 *  - 保留卡片 data 与配置，只更新版本和 manifest 元信息。
 */
export function migrateSystemWidgetCards(boards: NavBoard[], packages: WidgetPackage[]): number {
  const bySlug = new Map(packages.map((pkg) => [pkg.slug, pkg]))
  const byId = new Map(packages.map((pkg) => [pkg.id, pkg]))
  let changed = migrateBuiltinFolderCards(boards)
  for (const board of boards) {
    for (const card of board.cards) {
      // 已安装社区组件：有更新的已发布版本就跟随，保留 data。
      if (card.community) {
        const pkg = byId.get(card.community.packageId)
        if (!pkg || pkg.latest_version <= 0) continue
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
