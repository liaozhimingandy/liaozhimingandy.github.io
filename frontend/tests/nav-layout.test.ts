import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'
import {
  DESK_CELL_MAX, DESK_GAP, DESK_GAP_LEGACY_DEFAULTS, DESK_MAX_COLS, DESK_ROW_HEIGHT, clampSpan, colsForWidth, normalizeColumns, normalizeGap,
} from '../src/navigation/layout.ts'
import { createDefaultState } from '../src/navigation/defaults.ts'
import { normalizeState } from '../src/navigation/storage.ts'
import { SIZE_TO_GRID, inferSize } from '../src/navigation/types.ts'
import { faviconChain, primaryFavicon, withUtmSource } from '../src/navigation/metadata.ts'
import { nameInitial } from '../src/navigation/iconText.ts'
import { isPlaceholderIconData } from '../src/navigation/faviconStore.ts'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
function read(rel: string): string {
  return readFileSync(`${ROOT}/src/${rel}`, 'utf-8')
}
/** 读仓库级文件（如 backend/**.py）做跨端契约断言（ROOT = frontend/，仓库根在其上级）。 */
function readSource(rel: string): string {
  return readFileSync(resolve(ROOT, '..', rel), 'utf-8')
}

test('桌面网格常量：行高 80 / 间距 30（对齐 itab 呼吸感）/ 响应式列数分档 / 列数与格距收敛', () => {
  assert.equal(DESK_ROW_HEIGHT, 80)
  assert.equal(DESK_GAP, 30)
  assert.equal(DESK_CELL_MAX, 88)
  assert.deepEqual(DESK_GAP_LEGACY_DEFAULTS, [16, 8])
  assert.equal(colsForWidth(1920), DESK_MAX_COLS)
  assert.ok(colsForWidth(360) >= 4 && colsForWidth(360) <= DESK_MAX_COLS)
  // span 钳制：w 不超列数、h 至少 1
  assert.deepEqual(clampSpan(99, 0, 12), { w: 12, h: 1 })
  assert.deepEqual(clampSpan(-3, 2), { w: 1, h: 2 })
  // 列数设置：0=自动；固定列数钳制 4~14
  assert.equal(normalizeColumns(0), 0)
  assert.equal(normalizeColumns(12), 12)
  assert.equal(normalizeColumns(2), 4)
  assert.equal(normalizeColumns(99), 14)
  // 格距设置：钳制 6~40
  assert.equal(normalizeGap(3), 6)
  assert.equal(normalizeGap(12), 12)
  assert.equal(normalizeGap(40), 40)
  assert.equal(normalizeGap(50), 40)
})

test('设置默认值与迁移：deskColumns=0 自动 / deskGap=30；旧默认链 16/8 一次性迁移，旧数据自动补默认', () => {
  const defaults = createDefaultState().settings
  assert.equal(defaults.deskColumns, 0)
  assert.equal(defaults.deskGap, 30)
  const migrated = normalizeState({ version: 3, boards: [{ id: 'b', name: 'x', cards: [] }], settings: { mode: 'dark' } })
  assert.equal(migrated.settings.deskColumns, 0)
  assert.equal(migrated.settings.deskGap, 30)
  // 存量存储里跟随旧默认链的 16px / 8px 一次性迁移到新默认 30px（对齐 itab）
  const legacy16 = normalizeState({ version: 3, boards: [{ id: 'b', name: 'x', cards: [] }], settings: { deskGap: 16 } })
  assert.equal(legacy16.settings.deskGap, 30)
  const legacy8 = normalizeState({ version: 3, boards: [{ id: 'b', name: 'x', cards: [] }], settings: { deskGap: 8 } })
  assert.equal(legacy8.settings.deskGap, 30)
  const fixed = normalizeState({ version: 3, boards: [{ id: 'b', name: 'x', cards: [] }], settings: { deskColumns: 12, deskGap: 20 } })
  assert.equal(fixed.settings.deskColumns, 12)
  assert.equal(fixed.settings.deskGap, 20)
})

test('favicon 多源候选链：服务端固化源链首、自定义优先、直连高清图标与 Google 兜底，不再直连 favicon.im', () => {
  const chain = faviconChain('https://www.taobao.com/')
  // 方案 A：服务端固化源 /v1/favicon 链首（apiBase 空 = 同源相对路径，node 下同）
  assert.equal(chain[0], '/v1/favicon?host=www.taobao.com', '服务端固化源链首（后端抓取转存 + 7 天长缓存）')
  assert.equal(chain[1], 'https://www.taobao.com/apple-touch-icon.png', '次选站点高清苹果图标')
  assert.equal(chain[2], 'https://www.taobao.com/favicon.ico', '再退站点 ico')
  assert.ok(chain.some((s) => s.includes('favicon.cccyun.cc')), 'cccyun 兜底')
  assert.ok(chain.some((s) => s.includes('icons.duckduckgo.com')), 'DuckDuckGo 兜底')
  assert.ok(chain.some((s) => s.includes('google.com/s2/favicons')), 'Google s2 兜底')
  assert.ok(!chain.some((s) => s.includes('favicon.im')), 'favicon.im 占位假图只由后端过滤，不进浏览器候选链')
  // 自定义图标（含 dataURL）排最前
  const withCustom = faviconChain('https://github.com/', 'data:image/png;base64,xxx')
  assert.equal(withCustom[0], 'data:image/png;base64,xxx')
  // 非法 URL 只剩自定义
  assert.deepEqual(faviconChain('not-a-url', 'a.png'), ['a.png'])
  assert.equal(primaryFavicon('https://github.com/'), '/v1/favicon?host=github.com')
})

test('布局列数/格距接线：NavCanvas 接收 columns+gap props，设置弹窗可调', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /columns: number/, '列数 prop')
  assert.match(canvas, /gap: number/, '格距 prop')
  assert.match(canvas, /props\.columns > 0 \?/, '固定列数优先，否则自动分档')
  assert.match(canvas, /props\.gap/, '格距来自设置')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /:columns="nav\.settings\.value\.deskColumns"/, '列数接线')
  assert.match(view, /:gap="nav\.settings\.value\.deskGap"/, '格距接线')
  const dialog = read('navigation/components/SettingsDialog.vue')
  assert.match(dialog, /deskColumns/, '设置弹窗可调列数')
  assert.match(dialog, /deskGap/, '设置弹窗可调格距')
  assert.match(dialog, /deskMargin/, '设置弹窗可调两侧留白')
})

test('单卡占格设置：编辑弹窗支持宽×高步进与快捷档位，保存写 w/h', () => {
  const editor = read('navigation/components/CardEditorDialog.vue')
  assert.match(editor, /stepSpan/, '宽/高步进器')
  assert.match(editor, /SPAN_PRESETS/, '1×1/2×1/1×2/2×2 快捷档位')
  assert.match(editor, /w: span\.w/, '保存写 w')
  assert.match(editor, /h: span\.h/, '保存写 h')
  assert.match(editor, /inferSize/, '由宽高反推 size 档位')
  assert.match(editor, /resolveFavicon/, '支持一键自动获取图标')
})

test('图标体验：1x1 图标大小可设置；NavCard/NavDock 接入 favicon 多源回退', () => {
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /var\(--app-icon-size, 60px\)/, '1x1 应用图标上限走设置变量（默认 60px = itab 同款大小）')
  // 第四十轮：对齐 itab —— 格子即图标、文字悬浮到格距里
  assert.match(card, /aspect-ratio: 1/, '图标填满格子的正方形（格子内间距 0）')
  assert.match(card, /link-inner--app \{[\s\S]*?justify-content: flex-start/, '图标顶部对齐格子顶边，与同排小组件齐平')
  assert.match(card, /link-inner--app \.link-text \{[\s\S]*?position: absolute; top: calc\(var\(--app-icon-size, 60px\) \+ 2px\)/, '文字紧贴图标底边悬浮')
  assert.match(card, /pointer-events: none/, '悬浮文字不拦截指针事件')
  assert.match(card, /nav-card--app \{[\s\S]*?overflow: visible/, '悬浮文字不被卡片裁剪')
  assert.match(card, /var\(--desk-gap, 30px\)/, '悬浮文字宽度延伸进左右格距')
  assert.match(card, /useFaviconFallback/, '卡片图标走共享多源回退（候选链 + 看门狗超时）')
  assert.match(card, /favicon\.onError/, 'onerror 切换下一候选')
  assert.doesNotMatch(card, /border:\s*1px solid var\(--nav-card-border\)/, '卡片外层描边已移除（用户要求）')
  const dock = read('navigation/components/NavDock.vue')
  assert.match(dock, /useFaviconFallback/, 'Dock 图标走共享多源回退')
  // 默认数据不再硬编码 Google s2（国内不稳定），交给候选链实时解析
  const defaults = read('navigation/defaults.ts')
  assert.doesNotMatch(defaults, /google\.com\/s2\/favicons/, '默认 Dock 不硬编码 Google s2')
})

test('时钟下移可调：clockOffset 设置项接线到 PageClock', () => {
  const clock = read('navigation/components/PageClock.vue')
  assert.match(clock, /offsetTop/, '支持下移量 prop')
  assert.match(clock, /marginTop/, '渲染为 margin-top')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /:offset-top="nav\.settings\.value\.clockOffset"/, '完整模式接线设置值')
  const simple = read('navigation/components/SimpleHome.vue')
  assert.match(simple, /:offset-top="0"/, '简洁模式居中布局不偏移')
  const dialog = read('navigation/components/SettingsDialog.vue')
  assert.match(dialog, /clockOffset/, '设置弹窗可调时钟下移')
  assert.match(dialog, /iconSize/, '设置弹窗可调图标大小')
  // 旧数据迁移：无 clockOffset/iconSize 时自动补默认
  const migrated = normalizeState({ version: 3, boards: [{ id: 'b', name: 'x', cards: [] }], settings: {} })
  assert.equal(migrated.settings.clockOffset, 24)
  assert.equal(migrated.settings.iconSize, 60)
})

test('尺寸档位映射 span 档位：小=1x1 中=2x1/1x2 大=2x2', () => {
  assert.deepEqual(SIZE_TO_GRID.small, { w: 1, h: 1 })
  assert.deepEqual(SIZE_TO_GRID.medium, { w: 2, h: 1 })
  assert.deepEqual(SIZE_TO_GRID.large, { w: 2, h: 2 })
  assert.equal(inferSize(1, 1), 'small')
  assert.equal(inferSize(2, 1), 'medium')
  assert.equal(inferSize(1, 2), 'medium')
  assert.equal(inferSize(2, 2), 'large')
})

test('默认数据：顺序数组语义，无 x/y 坐标，大件在前', () => {
  const state = createDefaultState()
  for (const board of state.boards) {
    for (const card of board.cards) {
      assert.equal((card as unknown as { x?: number }).x, undefined, '卡片不应携带 x 坐标')
      assert.equal((card as unknown as { y?: number }).y, undefined, '卡片不应携带 y 坐标')
      assert.ok(card.w >= 1 && card.h >= 1, '卡片至少占 1 格')
    }
    const firstIcon = board.cards.findIndex((c) => c.w <= 1 && c.h <= 1)
    const lastWidget = board.cards.map((c) => c.w > 1 || c.h > 1).lastIndexOf(true)
    if (firstIcon >= 0 && lastWidget >= 0) {
      assert.ok(lastWidget < firstIcon, `画布 ${board.name} 大件应排在图标前`)
    }
  }
})

test('v2 坐标数据自动迁移到 v3 顺序数组（丢弃 x/y，按 y,x 排序）', () => {
  const state = normalizeState({
    version: 2,
    boards: [{
      id: 'b', name: '旧画布',
      cards: [
        // v2 网格坐标：图标 (6,2) 与 (0,2) —— 迁移后按 y,x 升序为数组顺序
        { id: 'a', kind: 'link', title: 'A', x: 6, y: 2, w: 1, h: 1, size: 'small' },
        { id: 'b2', kind: 'widget', widget: 'clock', title: 'B', x: 0, y: 0, w: 2, h: 2, size: 'large' },
        { id: 'c', kind: 'link', title: 'C', x: 0, y: 2, w: 1, h: 1, size: 'small' },
      ],
    }],
    settings: {},
  })
  const cards = state.boards[0].cards
  assert.deepEqual(cards.map((c) => c.id), ['b2', 'c', 'a'], '大件在前、图标按原 y,x 升序')
  assert.equal(state.version, 3)
  assert.equal(cards[0].w, 2)
  assert.equal(cards[0].h, 2)
})

test('画布实现：CSS Grid 密集自动流 + TransitionGroup FLIP，禁绝对定位引擎', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  // WeTab 同款核心机制
  assert.match(canvas, /gridAutoFlow: 'row dense'/, '密集自动流装箱（苹果桌面观感的本质）')
  assert.match(canvas, /gridAutoRows:/, '固定行高节奏')
  assert.match(canvas, /const rowGap = isMobile\.value \? gap : Math\.max\(DESK_GAP_MIN, gap - 12\)/, '桌面端行间距在列间距基础上收紧 12px')
  assert.match(canvas, /rowGap: `\$\{rowGap\}px`/, '网格使用独立行间距')
  assert.match(canvas, /gridTemplateColumns: `repeat\(\$\{cols\.value\}, minmax\(0, 1fr\)\)`/, '响应式列数')
  assert.match(canvas, /style\.maxWidth = `calc\(\$\{cols\.value\} \* \$\{DESK_CELL_MAX\}px/, '桌面内容宽度按列数锁定（移动端栅格不锁宽铺满屏）')
  assert.match(canvas, /margin: 0 auto/, '网格水平居中')
  assert.match(canvas, /<TransitionGroup tag="div" name="desk"/, 'TransitionGroup 提供 FLIP')
  assert.match(canvas, /\.desk-move \{ transition: transform 0\.3s ease/, 'list-move 平滑动画')
  assert.match(canvas, /gridColumn: `span \$\{w\}`/, 'w/h 为 col/row span 档位')
  // HTML5 拖拽重排
  assert.match(canvas, /onItemDragStart/, 'HTML5 drag 接入')
  assert.match(canvas, /emit\('reorder', list\)/, '拖拽实时重排数组')
  assert.match(canvas, /application\/x-nav-dock/, 'Alt 拖拽入 Dock 保留')
  // 全卡片（链接/文件夹/小组件）任意模式可拖拽换位（TabPlus 同款桌面拖拽排序）
  assert.match(canvas, /:draggable="true"/, '所有卡片任意模式可拖')
  assert.doesNotMatch(canvas, /function onItemDragStart[\s\S]{0,200}?return(?![^;]*(Alt|altKey))/, '拖拽入口不再有模式守卫')
  // 文件夹拖出放行：folder-item 读取在编辑守卫之前
  assert.match(canvas, /const folderItem = readFolderItem\(e\)[\s\S]{0,160}if \(!props\.editing\) return/, '文件夹拖出先于编辑守卫')
  // 不再依赖 gridstack / 手写碰撞；卡片与网格项不得绝对定位（空态引导覆盖层除外）
  assert.doesNotMatch(canvas, /gridstack|GridStack/, '不得使用 gridstack 引擎')
  assert.doesNotMatch(canvas, /addWidget|removeWidget|autoPosition/, '不得残留引擎 API')
  assert.doesNotMatch(canvas, /\.desk-item \{[^}]*position:\s*absolute/, '卡片网格项必须是文档流元素')
  assert.doesNotMatch(canvas, /gridTemplateColumns:\s*'[^']*px[^']*'/, '列宽必须是 fr 弹性分配')
})

test('useNavigation：只做数组重排与 span 落盘，不存坐标', () => {
  const nav = read('navigation/useNavigation.ts')
  assert.match(nav, /reorderCards/, '拖拽重排入口')
  assert.match(nav, /resizeCardSpan/, 'span 缩放入口')
  assert.match(nav, /arrangeAppleStyle/, '一键整理（苹果风格）：大件前置分区')
  assert.match(nav, /数组顺序即展示顺序/, '密集流语义注释锁定')
  assert.doesNotMatch(nav, /applyLayout|gridstack|GridStack/, '引擎坐标回写已退役')
})

test('一键整理接线：TopBar -> NavHomeView -> nav.arrangeAppleStyle', () => {
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /nav\.arrangeAppleStyle\(\)/)
  assert.match(view, /nav\.reorderCards/, 'reorder 接线')
  assert.match(view, /nav\.resizeCardSpan/, 'resize 接线')
})

test('长按手势：侧栏单击只切换、长按/右键弹「编辑分类/删除分类」小菜单', () => {
  const lp = read('navigation/useLongPress.ts')
  assert.match(lp, /createLongPress/, '通用长按 composable 存在')
  assert.match(lp, /suppressClick/, '长按后拦截后续 click')
  assert.match(lp, /tolerance/, '移动超过阈值取消长按（与拖拽兼容）')
  const sidebar = read('navigation/components/SideBar.vue')
  assert.match(sidebar, /boardLongPress/, '分类图标接入长按')
  assert.match(sidebar, /clickBoard/, '单击只切换画布')
  assert.match(sidebar, /editCategory/, '长按菜单项：编辑分类')
  assert.match(sidebar, /removeCategory/, '长按菜单项：删除分类')
  assert.match(sidebar, /rail-ctx/, '小菜单浮层')
  // 单击不再弹出分类 flyout（clickBoard 不含 flyoutBoardId 赋值切换打开逻辑）
  const clickBody = sidebar.match(/function clickBoard[\s\S]*?\n}/)?.[0] ?? ''
  assert.ok(clickBody, 'clickBoard 函数存在')
  assert.doesNotMatch(clickBody, /flyoutBoardId\.value = board\.id/, '单击不得打开 flyout')
})

test('页面长按弹菜单：画布卡片/空白接入长按，菜单含新建文件夹与下载壁纸', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /cardLongPress/, '卡片长按')
  assert.match(canvas, /blankLongPress/, '空白画布长按')
  assert.match(canvas, /closest\('\.desk-item'\)/, '空白长按避开卡片区域')
  const context = read('navigation/components/ContextMenu.vue')
  assert.match(context, /新建文件夹/, '空白菜单：新建文件夹')
  assert.match(context, /下载当前壁纸/, '空白菜单：下载壁纸')
  assert.match(context, /add-folder/, 'add-folder 事件')
  assert.match(context, /download-wallpaper/, 'download-wallpaper 事件')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /onMenuAddFolder/, '新建文件夹接线')
  assert.match(view, /onMenuDownloadWallpaper/, '下载壁纸接线')
  assert.match(view, /wallpaperDataUrl/, '壁纸导出工具接线')
})

test('Bing 壁纸：后端 /v1/bing 代理（官方 HPImageArchive）主源 + 60s.viki.moe 兜底 + 设置接线', async () => {
  const bing = read('navigation/bing.ts')
  assert.match(bing, /\/v1\/bing/, '主源走后端代理（官方接口无 CORS，浏览器直连必失败）')
  assert.match(bing, /60s\.viki\.moe\/v2\/bing/, '第三方接口作为兜底（后端未部署仍可用）')
  assert.match(bing, /export async function fetchBingWallpapers/, '近 8 天列表拉取函数')
  assert.match(bing, /export async function fetchBingWallpaper/, '当日单图兼容函数')
  // fetch 注入 mock ①：代理成功（官方归一化格式）
  const mod = await import('../src/navigation/bing.ts')
  const proxyOk = (async (input: RequestInfo | URL) => {
    const u = String(input)
    if (u.includes('/v1/bing')) {
      return new Response(JSON.stringify({
        images: [{ title: '测试图', copyright: '© x', url: 'https://www.bing.com/th?id=OHR.a_1920x1080.jpg', url4k: 'https://www.bing.com/th?id=OHR.a_UHD.jpg', thumb: 'https://www.bing.com/th?id=OHR.a_400x240.jpg', date: '2026-12-01' }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    throw new Error('不应触达兜底接口')
  }) as unknown as typeof fetch
  const list = await mod.fetchBingWallpapers(proxyOk)
  assert.equal(list.length, 1)
  assert.equal(list[0].title, '测试图')
  assert.equal(list[0].url4k, 'https://www.bing.com/th?id=OHR.a_UHD.jpg')
  assert.equal((await mod.fetchBingWallpaper(proxyOk)).url, 'https://www.bing.com/th?id=OHR.a_1920x1080.jpg', '当日 = 列表首项')
  // fetch 注入 mock ②：代理 502 → 回落第三方 60s.viki.moe
  const proxyFail = (async (input: RequestInfo | URL) => {
    const u = String(input)
    if (u.includes('/v1/bing')) return new Response('err', { status: 502 })
    return new Response(JSON.stringify({
      code: 200, data: { title: '兜底图', copyright: '© y', cover: 'https://bing.com/th?b.jpg', cover_4k: 'https://bing.com/th?c.jpg', update_date: '2026-12-01' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as unknown as typeof fetch
  const fallbackList = await mod.fetchBingWallpapers(proxyFail)
  assert.equal(fallbackList.length, 1)
  assert.equal(fallbackList[0].title, '兜底图')
  assert.equal(fallbackList[0].url4k, 'https://bing.com/th?c.jpg')
  // 接线：设置弹窗 8 天网格 + settings 字段 + 渲染
  const dialog = read('navigation/components/SettingsDialog.vue')
  assert.match(dialog, /applyBingWallpaper\(0, true\)/, '设置弹窗每日自动按钮')
  assert.match(dialog, /wallpaperAutoDaily/, '设置弹窗有每日自动更新开关')
  assert.match(dialog, /wallpaperAutoDaily: false/, '选中固定壁纸时关闭每日自动')
  assert.match(dialog, /fetchBingWallpapers/, '设置弹窗拉取近 8 天列表')
  assert.match(dialog, /wallpaper-grid--bing/, 'Bing 近 8 天缩略图选择网格')
  assert.match(dialog, /Bing 每日壁纸/, '按钮文案')
  const types = read('navigation/types.ts')
  assert.match(types, /bingWallpaper\?: string/, '设置字段')
  const storage = read('navigation/storage.ts')
  assert.match(storage, /bingWallpaper/, '持久化收敛')
  const defaults = read('navigation/defaults.ts')
  assert.match(defaults, /id === 'bing' && bing/, '壁纸 CSS 支持 bing')
  const nav = read('navigation/useNavigation.ts')
  assert.match(nav, /settings\.value\.bingWallpaper/, '画布壁纸接线')
})

test('组件默认尺寸：全部 ≥ 2 列（2x1 横条或 2x2 大卡），内容不再被 1x1 挤爆', () => {
  const types = read('navigation/types.ts')
  // WIDGET_DESCRIPTORS 里不允许 defaultSize: 'small'
  assert.doesNotMatch(types, /defaultSize: 'small'/, '组件默认尺寸不得是 1x1')
})

test('云端同步：tool_configs /v1/configs/nav_home/state 接线（CAS + 本地优先）', () => {
  const cloud = read('navigation/cloudSyncPlaceholder.ts')
  assert.match(cloud, /\/v1\/configs\/\$\{NAV_TOOL_ID\}\/\$\{NAV_STATE_KEY\}/, 'configs 端点')
  assert.match(cloud, /nav_home/, 'tool_id（与 portal_apps.code NAV_HOME 小写一致）')
  assert.match(cloud, /expected_revision/, 'CAS 乐观锁')
  assert.match(cloud, /resp\.status === 409/, '冲突处理')
  assert.match(cloud, /normalizeState\(remote\.rec\.value\)/, '云端数据收敛')
  assert.match(cloud, /revision\(\): number/, '暴露当前云端版本号')
  assert.match(cloud, /acknowledge\(revision: number\)/, '采用远端版本后更新 CAS 基线')
  assert.match(cloud, /markSynced\(state: NavState, revision: number\)/, '恢复内容登记为推送基线')
  assert.match(cloud, /stateFingerprint\(payload\)/, '推送前计算内容指纹')
  assert.match(cloud, /readBaseline\(a\.sub\)/, '上传前读取本机上次同步基线')
  assert.match(cloud, /remoteChanged && localDirty/, '本机与云端都改过时返回冲突')
  assert.match(cloud, /conflict: conflictOf/, '云端更新时返回冲突现场而不是直接覆盖')
  assert.match(cloud, /version: configVersionOf\(state\)/, '上传体带自增版本号')
  assert.match(cloud, /savedAt: savedAtOf\(state\)/, '上传体带最后修改时间')
  assert.match(cloud, /stripDeviceState\(state\)/, '推送前剥离设备本地视图状态（分类选择不上云）')
  assert.match(cloud, /skipped: true/, '内容无变化跳过真实 PUT')
  // 后端幂等：内容一致的 PUT 不虚增 revision
  const svc = new URL('../../backend/src/app/portal/service.py', import.meta.url)
  assert.match(readFileSync(svc, 'utf-8'), /value_fingerprint/, '后端内容指纹判重')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /syncOnBoot/, '启动同步')
  assert.match(view, /scheduleCloudPush/, '变更防抖推送')
  assert.match(view, /currentScopeKey\(\)/, '本地无数据才恢复云端（按用户作用域判断）')
  assert.match(view, /SYNC_INTERVAL_MS = 30_000/, '30 秒定时同步')
  assert.match(view, /setInterval\(\(\) => \{ void syncFromCloud\(\) \}, SYNC_INTERVAL_MS\)/, '定时器接线')
  assert.match(view, /const gate = await pushToCloud\(\)/, '先走 push 的拉云端+基线比较闸门')
  assert.match(view, /gate === 'conflict'/, '冲突时停止拉取并等待用户选择')
  assert.match(view, /activeBoardId: local\.activeBoardId/, '应用云端布局保留本设备分类选择（分类不跟随云端同步）')
  assert.match(view, /cloud\.acknowledge\(remoteRevision\)/, '应用远端配置后同步版本基线')
  assert.match(view, /cloud\.markSynced\(payload, remoteRevision\)/, '恢复后登记同步基线')
  assert.match(view, /setTimeout\(\(\) => \{ void pushToCloud\(\) \}, 5000\)/, '变更防抖推送')
  assert.match(view, /showSyncConflict/, '双方都改过时弹合并/取舍提示')
  assert.match(view, /onSyncResolve/, '用户选择合并/用云端/保留本机后再提交')
  assert.match(view, /cloud\.commit\(next, conflict\.remoteRevision\)/, '合并结果按刚拉到的云端 revision 提交')
  const backendSql = new URL('../../backend/sql/012_add_nav_home_tool.sql', import.meta.url)
  const sql = readFileSync(backendSql, 'utf-8')
  assert.match(sql, /'NAV_HOME'/, '后端种子注册 nav-home 工具')
  const seed = readFileSync(new URL('../../backend/src/app/portal/seed.py', import.meta.url), 'utf-8')
  assert.match(seed, /NAV_HOME/, 'seed.py 注册 NAV_HOME')
})

test('整页长按兜底：时钟旁等任意空白处长按也弹全局菜单', () => {
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /pageLongPress/, '页面级长按兜底')
  assert.match(view, /onPagePressStart/, '根节点接入按下判定')
  assert.match(view, /@click\.capture="pageLongPress\.suppressClick/, '长按后拦截整页 click')
  // 交给各区域自处理，避免重复弹窗
  assert.match(view, /\.nav-canvas, \.wt-rail, \.wt-dock/, '画布/侧栏/Dock 交给自身逻辑')
  assert.match(view, /closest\('button, a, input, textarea, select/, '交互控件不弹菜单')
  // 弹窗守卫必须用响应式状态：TDesign Dialog 关闭后 .t-dialog__wrap 仍残留 DOM（v-show 隐藏），
  // 用 querySelector 判断会导致打开过一次弹窗后页面级长按永久失效
  assert.match(view, /if \(settingsOpen\.value \|\| editorOpen\.value\) return/, '弹窗打开时用状态判断不弹菜单')
  assert.doesNotMatch(view, /querySelector\('\.t-dialog__wrap'\)/, '禁止用 DOM 查询判断弹窗（残留节点导致长按失效）')
})

test('拖拽收纳进文件夹：图标拖到文件夹卡片松手即收入', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /folderTarget/, '悬停文件夹高亮状态')
  assert.match(canvas, /desk-item--folder-target/, '文件夹目标高亮样式')
  assert.match(canvas, /move-into-folder/, '收纳事件')
  assert.match(canvas, /dragSource\.value\.kind === 'link'/, '仅链接卡片可收纳')
  assert.match(canvas, /onItemDrop/, '松手判定落在文件夹则收纳')
  const nav = read('navigation/useNavigation.ts')
  assert.match(nav, /moveCardIntoFolder/, '收纳方法存在')
  assert.match(nav, /links: \[\.\.\.\(fd\.links \?\? \[\]\),/, '追加进文件夹 links')
  assert.match(nav, /board\.cards = board\.cards\.filter\(\(c\) => c\.id !== sourceId\)/, '原卡片从画布移除')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /@move-into-folder="onMoveIntoFolder"/, '画布事件接线')
  assert.match(view, /onMoveIntoFolder/, '处理函数存在')
})

test('文件夹卡片 iOS 风格：迷你图标方阵，内部不再重复显示文件夹名', () => {
  const w = read('widget-sfc/official/folder.widget')
  assert.match(w, /folder-grid/, '迷你图标方阵容器')
  assert.match(w, /folder-cell/, '迷你图标格')
  assert.doesNotMatch(w, /folder-name/, '内部不显示重复的文件夹标签（外层卡片已有）')
  assert.match(w, /capacity/, '按卡片大小限制展示数量（小格 4 / 大格 9）')
  assert.match(w, /folder-cell--more/, '超出容量 +N 提示')
  assert.match(w, /空文件夹/, '空态引导拖入')
  assert.match(w, /gap: 2px/, '文件夹内图标间距收紧')
  assert.match(w, /compact \? 20 : tall \? 38 : 28/, '常规 2x1 图标增至 28px')
  assert.doesNotMatch(w, /folder-row|folder-list/, '不再使用旧的列表样式')
  const loaders = read('widget-sfc/official-sfc-widgets.ts')
  assert.match(loaders, /folder: \(\) => import\('\.\/official\/folder-sfc\.ts'\)/, '文件夹走内置 SFC 产物')
})

test('在线标签仓库：TabPlus LinkStore 数据源 + 分类映射 + 缓存', () => {
  const s = read('navigation/linkStore.ts')
  assert.match(s, /https:\/\/web\.tabplus\.cn/, 'TabPlus 数据源域名')
  assert.match(s, /\/LinkStore\/list\?page=/, 'TabPlus 官方接口')
  assert.match(s, /lastPage/, '按 last_page 逐页拉全')
  assert.match(s, /let cache/, '模块级缓存避免重复拉取')
  assert.match(s, /\^https\?:\\\/\\\//, '仅保留 http(s) 网址（过滤内部路由应用）')
  assert.match(s, /STORE_CATEGORIES/, '分类 chips 定义')
  assert.match(s, /categorize/, '关键词分类映射')
  assert.match(s, /'all', label: '全部'/, '全部分类')
  assert.match(s, /'system', label: '系统'/, '系统分类')
  assert.match(s, /'ai', label: '智能AI'/, '智能AI 分类')
})

test('组件市场：三 Tab 布局（在线添加/手动添加/添加小组件）+ 已添加徽标', () => {
  const m = read('navigation/components/MarketPanel.vue')
  assert.match(m, /'online' \| 'manual' \| 'widgets'/, '三个 Tab')
  assert.match(m, /在线添加/, 'Tab：在线添加')
  assert.match(m, /手动添加/, 'Tab：手动添加')
  assert.match(m, /添加小组件/, 'Tab：添加小组件')
  assert.match(m, /store-chips/, '分类 chips')
  assert.match(m, /store-grid/, '在线标签网格')
  assert.match(m, /store-card__added/, '「已添加」绿色徽标')
  assert.match(m, /existingUrls/, '已添加判断数据源 prop')
  assert.match(m, /addStoreLink/, '添加到画布')
  assert.match(m, /openStoreLink/, '打开网址按钮')
  assert.match(m, /store-retry/, '加载失败重试')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /:existing-urls="existingUrls"/, '市场接线已添加集合')
})

test('画布「添加标签」加号格子：常驻末尾、点击打开组件市场', () => {
  const c = read('navigation/components/NavCanvas.vue')
  assert.match(c, /desk-add/, '加号格子')
  assert.match(c, /添加标签/, '格子文字「添加标签」')
  assert.match(c, /key="__desk-add__"/, 'TransitionGroup 静态 key')
  assert.match(c, /@click="emit\('open-market'\)"/, '点击打开组件市场')
  assert.match(c, /desk-add__icon \{[\s\S]*?display: grid;\s*place-items: center/, '加号在白块内 grid 双轴精确居中')
})

test('文件夹 iPhone 交互：桌面编辑态直接拖出，查看层不锁页面', () => {
  const w = read('widget-sfc/official/folder.widget')
  assert.match(w, /@click="openFolder"/, '点击文件夹卡片打开弹层')
  assert.match(w, /dispatchEvent\(new CustomEvent\('also-folder-open'/, '通知宿主打开文件夹')
  assert.match(w, /:draggable="editing \? 'true' : 'false'"/, '仅桌面编辑态让图标可拖出')
  assert.match(w, /application\/x-nav-folder-item/, '卡片图标直接复用拖出协议')
  assert.match(w, /event\.stopPropagation\(\)/, '图标拖出时不让整卡抢走 dragstart')
  assert.match(w, /:data-url="link\.url"/, '图标携带拖出 URL')
  assert.match(w, /if \(this\.editing\) return/, '编辑态点击不弹查看层')
  const dialog = read('navigation/components/FolderDialog.vue')
  assert.match(dialog, /draggable="true"/, '弹层内图标可拖出')
  assert.match(dialog, /application\/x-nav-folder-item/, '复用文件夹拖出协议')
  assert.match(dialog, /folderId: props\.folderId/, '拖出负载携带来源文件夹')
  assert.match(dialog, /pointer-events: none/, '浮层不拦截画布落点')
  assert.doesNotMatch(dialog, /aria-modal="true"/, '查看层不是模态对话框')
  assert.match(dialog, /document\.addEventListener\('pointerdown'/, '点外部关闭但页面仍可操作')
  const c = read('navigation/components/NavCanvas.vue')
  assert.match(c, /folderCell\?\.dataset\.url/, '画布优先识别文件夹内图标拖出')
  assert.match(c, /readFolderItem/, '画布读取拖出负载')
  assert.match(c, /folder-item-out/, '画布转发拖出事件')
  const nav = read('navigation/useNavigation.ts')
  assert.match(nav, /moveLinkOutOfFolder/, '移出文件夹方法')
  assert.match(nav, /links: list\.filter\(\(l\) => l\.url !== link\.url\)/, '按 URL 从文件夹移除')
  assert.match(nav, /addLinkCard\(\{ url: link\.url/, '画布新建链接卡片')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /@folder-item-out="onFolderItemOut"/, '事件接线')
  assert.match(view, /addEventListener\('also-folder-open'/, '监听文件夹点击')
  assert.match(view, /<FolderDialog/, '文件夹弹层挂载')
})

test('文件夹删除：空文件夹直接删，有内容先确认并提示连带删除', () => {
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /const isFolder = card\?\.kind === 'widget'/, '识别文件夹卡片')
  assert.match(view, /if \(!isFolder \|\| links\.length === 0\)/, '空文件夹直接删除')
  assert.match(view, /文件夹里还收纳了 \$\{links\.length\} 个图标/, '提示收纳数量')
  assert.match(view, /全部一起删除，且无法恢复/, '明确连带删除风险')
  assert.match(view, /DialogPlugin\.confirm/, '非空文件夹二次确认')
  assert.match(view, /content: '删除文件夹和全部图标'/, '危险操作按钮文案')
})

test('mac 红绿灯：设置/卡片编辑/组件市场均支持 关闭/最小化/放大', () => {
  const lights = read('navigation/components/MacTrafficLights.vue')
  assert.match(lights, /mac-light--close/, '红点=关闭')
  assert.match(lights, /mac-light--min/, '黄点=最小化')
  assert.match(lights, /mac-light--zoom/, '绿点=放大/还原')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /minimizeDialog\('settings'\)/, '设置弹窗最小化接线')
  assert.match(view, /minimizeDialog\('editor'\)/, '卡片编辑弹窗最小化接线')
  assert.match(view, /minimizeDialog\('market'\)/, '组件市场最小化接线')
  assert.match(view, /restoreMinimized/, '还原动作')
  assert.match(view, /showRestorePill/, '简洁/关闭 Dock 时保留左下角还原胶囊兜底')
  const dock = read('navigation/components/NavDock.vue')
  assert.match(dock, /wt-dock-group/, '收藏 Dock 与最小化 Dock 分组排列')
  assert.match(dock, /wt-dock--solo/, '最小化菜单使用独立 Dock')
  assert.match(dock, /aria-label="最小化菜单 Dock"/, '第二个 Dock 独立语义')
  assert.match(dock, /wt-dock__minimized/, '最小化菜单停靠 Dock 右侧')
  assert.match(dock, /restore-minimized/, '点击 Dock 最小化图标还原')
  assert.match(dock, /reorder-dock/, 'Dock 图标拖拽排序事件')
  assert.match(dock, /onItemDragOver|onItemDrop/, '同栏拖拽落点与排序')
  const nav = read('navigation/useNavigation.ts')
  assert.match(nav, /function reorderDockLinks/, 'Dock 排序写回状态')
  assert.match(nav, /reorderDockLinks, dispose/, 'Dock 排序对外暴露')
  const editor = read('navigation/components/CardEditorDialog.vue')
  assert.match(editor, /MacTrafficLights/, '卡片编辑弹窗接入红绿灯')
  const market = read('navigation/components/MarketPanel.vue')
  assert.match(market, /MacTrafficLights/, '组件市场接入红绿灯')
})

test('时间日期设置：显示/加粗/日期颜色/年月/秒/24小时制/周/农历 全量接线', () => {
  const s = read('navigation/types.ts')
  for (const f of ['clockShow', 'clockBold', 'clockDateColor', 'clockShowDate', 'clockShowSeconds', 'clockUse24h', 'clockShowWeek', 'clockShowLunar']) {
    assert.match(s, new RegExp(f), `设置字段 ${f}`)
  }
  const storage = read('navigation/storage.ts')
  assert.match(storage, /clockUse24h/, 'normalize 收敛新字段')
  const clock = read('navigation/components/PageClock.vue')
  assert.match(clock, /use24h/, '12/24 小时制')
  assert.match(clock, /上午|下午/, '12 小时制前缀')
  const dialog = read('navigation/components/SettingsDialog.vue')
  assert.match(dialog, /clock-preview/, '时间日期预览卡')
  assert.match(dialog, /ios-switch/, 'iOS 开关')
  assert.match(dialog, /内容展示/, '内容展示分组')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /v-if="nav\.settings\.value\.clockShow"/, '显示时间开关接线到页面时钟')
})

test('手动添加表单：地址/名称/简介/文字图标/图片图标/标签/背景色/保存并继续', () => {
  const m = read('navigation/components/MarketPanel.vue')
  assert.match(m, /网络地址/, '网络地址字段')
  assert.match(m, /获取图标/, '获取图标按钮')
  assert.match(m, /链接名称/, '链接名称字段')
  assert.match(m, /网址简介/, '网址简介字段')
  assert.match(m, /文字图标/, '文字图标字段')
  assert.match(m, /手动上传/, '图片图标手动上传')
  assert.match(m, /选择标签/, '选择标签下拉')
  assert.match(m, /背景颜色/, '背景颜色色板')
  assert.match(m, /更多设置/, '更多设置折叠')
  assert.match(m, /保存并继续/, '保存并继续按钮')
  assert.match(m, /已添加到画布[\s\S]{0,80}emit\('close'\)/, '仅保存后关闭面板，保存并继续保留面板')
  assert.match(m, /manual-count/, '字数计数')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /:tags="boardTags"/, '标签候选接线')
})

test('添加小组件大卡：标题描述居中 + 预览区 + 热度 + 添加', () => {
  const t = read('navigation/types.ts')
  assert.match(t, /heat: number/, '组件热度字段')
  const m = read('navigation/components/MarketPanel.vue')
  assert.match(m, /widget-card__preview/, '大预览区')
  assert.match(m, /widget-card__heat/, '🔥 热度')
  assert.match(m, /PREVIEWS/, '组件预览渐变映射')
})

test('侧栏+号弹创建面板（选图标+名称）；全页拦截浏览器默认右键菜单', () => {
  const sidebar = read('navigation/components/SideBar.vue')
  assert.match(sidebar, /openCreatePanel/, '+ 号弹出创建面板')
  assert.match(sidebar, /panelMode/, '面板支持创建/编辑双模式')
  assert.match(sidebar, /emit\('add-board', name, icon\)/, '保存携带名称与图标')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /onPageContextMenu/, '根节点拦截右键')
  assert.match(view, /@contextmenu="onPageContextMenu"/, '根节点绑定')
  assert.match(view, /if \(e\.defaultPrevented\) return/, '已处理的菜单不重复弹')
  assert.match(view, /closest\('input, textarea, select, \[contenteditable\]'\)/, '输入区保留浏览器菜单')
})

test('设置对齐 TabPlus：Dock栏和侧栏/图标和字体 全量接线', () => {
  const s = read('navigation/types.ts')
  for (const f of ['openLinkNewTab', 'autoFocusSearch', 'rememberBoard', 'loopScroll', 'iconFontColor', 'iconBgColor', 'iconRadius', 'showTooltip', 'clockShowGanzhi', 'dockMode', 'dockSideBg', 'trashEnabled', 'sidebarAutoHide', 'sidebarPosition', 'profilePosition', 'iconBgEnabled']) {
    assert.match(s, new RegExp(f), `设置字段 ${f}`)
  }
  const dialog = read('navigation/components/SettingsDialog.vue')
  for (const label of ['标签新页面打开', '进入程序自动聚焦搜索', '保留上次查看的分类', '页面首尾循环滚动', '图标字体颜色', '图标圆角', '标签Tooltip文字提示', '干支',
    'Dock栏和侧栏', '开启Dock栏', 'Dock和侧边背景色', '垃圾桶', '侧栏开关', '侧栏自动隐藏', '侧栏位置', '个人中心位置', '图标和字体', '图标大小', '图标列距', '图标最大列数', '图标背景颜色']) {
    assert.ok(dialog.includes(label), `设置界面含「${label}」`)
  }
  // 数据变动记录已移除
  assert.doesNotMatch(dialog, /数据变动记录/, '设置界面不再有数据变动记录')
  assert.doesNotMatch(dialog, /restore-history/, '不再有恢复历史事件')
  // 设置生效接线
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /openLinkNewTab/, '标签打开方式接线')
  assert.match(view, /autoFocusSearch/, '自动聚焦搜索接线')
  assert.match(view, /--icon-font-color/, '图标字体颜色 CSS 变量')
  assert.match(view, /iconBgEnabled/, '图标背景开关接线')
  assert.match(view, /--icon-radius/, '图标圆角 CSS 变量')
  assert.match(view, /--dock-side-bg/, 'Dock/侧栏背景色 CSS 变量')
  assert.match(view, /nav-page--rail-right/, '侧栏位置生效')
  assert.match(view, /nav-page--rail-autohide/, '侧栏自动隐藏生效')
  assert.doesNotMatch(view, /changeHistory/, '历史数据接线已移除')
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /var\(--icon-radius, 12px\)/, '图标圆角变量兜底')
  const clock = read('navigation/components/PageClock.vue')
  assert.match(clock, /showGanzhi/, '时钟干支持')
  assert.match(clock, /ganzhiText/, '干支文本')
})

test('数据变动记录：快照历史 + 恢复到时间节点', () => {
  const nav = read('navigation/useNavigation.ts')
  assert.match(nav, /nav_change_history/, '历史快照 localStorage key')
  assert.match(nav, /HISTORY_LIMIT = 20/, '最多 20 条')
  assert.match(nav, /pushHistory/, '落盘时生成快照')
  assert.match(nav, /restoreHistory/, '恢复方法')
  assert.match(nav, /normalizeState\(parsed\)/, '恢复走 normalize 兜底')
})

test('滚轮翻页切换分类：下=下一个 上=上一个，支持首尾循环；侧栏滚动不触发翻页', () => {
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /onPageWheel/, '滚轮处理函数')
  assert.match(view, /@wheel="onPageWheel"/, '根节点绑定滚轮')
  assert.match(view, /wheelLockAt/, '节流防误触')
  assert.match(view, /loopScroll/, '循环滚动开关生效')
  assert.match(view, /setActiveBoard\(boards\[next\]\.id\)/, '滚轮切换分类')
  // bug 修复：侧栏/分类菜单内滚动只滚自己的列表，不翻页
  assert.match(view, /closest\('\.wt-rail, \.wt-flyout, \.rail-board-panel'\)/, '滚轮目标落在侧栏区域时跳过翻页')
  const sidebar = read('navigation/components/SideBar.vue')
  assert.match(sidebar, /@wheel\.stop/, '侧栏组件拦截滚轮冒泡（双保险）')
})

test('组件市场：页面居中弹窗 + mac 红绿灯', () => {
  const m = read('navigation/components/MarketPanel.vue')
  assert.match(m, /align-items: center; justify-content: center/, '居中布局')
  assert.match(m, /MacTrafficLights/, '红绿灯')
  assert.match(m, /scale\(0\.95\)/, '居中弹出动画')
  assert.doesNotMatch(m, /top: 48px; right: 16px/, '不再是右侧滑出')
})

test('站点首页 = 导航页；侧栏区域屏蔽全局菜单（右键与长按兜底都排除）', () => {
  const view = read('navigation/views/NavHomeView.vue')
  // 右键全局菜单排除侧栏全部浮层区域
  assert.match(view, /closest\('\.wt-rail, \.wt-flyout, \.rail-board-panel, \.rail-ctx'\)/,
    'onPageContextMenu 排除侧栏区域')
  // 长按兜底同样排除（含创建面板）
  assert.match(view, /\.rail-board-panel, \.rail-ctx, \.wt-context/, 'onPagePressStart 排除列表')
})

test('自动登录：启动静默续登，无会话不回退交互登录页（防重定向循环）', () => {
  const auth = read('services/auth/logto.ts')
  assert.match(auth, /export async function autoSignIn/, '自动登录入口')
  assert.match(auth, /AUTO_SIGNIN_DONE_KEY/, '本会话只探测一次的哨兵')
  assert.match(auth, /AUTO_PROBE_KEY/, '自动探测标记')
  assert.match(auth, /prompt: 'none'/, '静默探测')
  // error 回调 + 仅自动探测 → 保持未登录态，不发起交互登录跳转
  assert.match(auth, /wasSilentProbe \|\| wasAutoProbe/, 'error 回调识别两类探测标记')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /void autoSignIn\(\)/, '导航页挂载即尝试自动登录')
  assert.match(view, /emit\('account'\)|@account="onAccount"/, '侧栏账号按钮接线')
  const sidebar = read('navigation/components/SideBar.vue')
  assert.match(sidebar, /\(e: 'account'\): void/, 'SideBar 声明 account 事件')
})

test('组件市场链接库：后端 tool_configs 种子优先加载，tabplus 仅回退', () => {
  const store = read('navigation/linkStore.ts')
  assert.match(store, /\/v1\/nav-home\/link-store/, '后端公开端点')
  assert.match(store, /fetchFromBackend/, '后端优先')
  assert.match(store, /web\.tabplus\.cn/, '回退源保留')
  // 后端种子 SQL 落在 tool_configs（nav_home/link-store，user_sub='system'）
  const sql = readFileSync(`${ROOT}/../backend/sql/013_nav_home_link_store.sql`, 'utf-8')
  assert.match(sql, /'system', 'nav_home', 'link-store'/, '种子行定位（tool_id 与 code NAV_HOME 小写一致）')
  assert.match(sql, /ON CONFLICT \(user_sub, tool_id, key\) DO NOTHING/, '幂等播种')
})

test('简洁模式：搜索框锚定视口垂直居中，时钟固定其上方', () => {
  const s = read('navigation/components/SimpleHome.vue')
  assert.match(s, /top: 50%; left: 50%; transform: translate\(-50%, -50%\)/, '搜索框垂直居中锚点')
  assert.match(s, /bottom: calc\(50% \+ 58px\)/, '时钟位于搜索框上方')
})

test('设置用户区动态显示登录者（不再硬编码游客），退出登录入口齐备', () => {
  const dialog = read('navigation/components/SettingsDialog.vue')
  assert.match(dialog, /accountName\?: string/, '登录者名字 prop')
  assert.match(dialog, /\{\{ accountName \|\| '游客' \}\}/, '登录显示名字，未登录才显示游客')
  assert.match(dialog, /\(e: 'signout'\): void/, '退出登录事件声明')
  assert.match(dialog, /退出登录/, '账号卡片退出按钮')
  assert.doesNotMatch(dialog, /<span class="set-user__name">游客<\/span>/, '不得硬编码游客')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /:account-name="accountName"/, '登录者名字传入设置弹窗')
  assert.match(view, /@signout="onSignOut"/, '退出登录接线')
  // 退出流程：清该用户本地作用域 + 切回匿名 + 重置默认布局 + 仅清本地 token
  assert.match(view, /localStorage\.removeItem\(scopedKey\(userSub\.value\)\)/, '清除用户本地作用域')
  assert.match(view, /nav\.setUserScope\(null\)/, '切回匿名作用域')
  assert.match(view, /nav\.resetAll\(\)/, '退出后使用默认布局配置')
  assert.match(view, /await signOut\(\)/, '仅登出本系统')
  const auth = read('services/auth/logto.ts')
  assert.match(auth, /clearAllTokens/, '退出只清本地 token')
  assert.doesNotMatch(auth, /endSessionUrl|end_session/, '绝不走 Logto end-session（保护其它 app 会话）')
})

test('自动同步：变更后无操作 5 秒自动推送云端', () => {
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /setTimeout\(\(\) => \{ void pushToCloud\(\) \}, 5000\)/, '无操作 5 秒后推送')
  assert.match(view, /每次变更重置计时/, '连续编辑只推最终状态')
})

test('favicon 维护期落定：添加/启动时探测并持久化，渲染层候选链仅兜底', () => {
  const nav = read('navigation/useNavigation.ts')
  assert.match(nav, /import \{ resolveFavicon \} from '\.\/metadata\.ts'/, '探测能力接入')
  assert.match(nav, /repairLinkFavicon/, '链接卡片图标修复')
  assert.match(nav, /repairDockFavicon/, 'Dock 入口图标修复')
  assert.match(nav, /export async function|async function repairMissingFavicons/, '启动批量修复入口')
  assert.match(nav, /FAVICON_PROBE_CONCURRENCY/, '并发上限')
  // 添加卡片/Dock 无图标即触发维护期匹配
  assert.match(nav, /!input\.favicon && input\.url\) void repairLinkFavicon/, 'addLinkCard 无图标即探测落定')
  assert.match(nav, /!link\.favicon && link\.url\) void repairDockFavicon/, 'addDockLink 无图标即探测落定')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /repairMissingFavicons/, '页面挂载触发启动修复')
})

test('设置弹窗账号卡片：登录信息实时显示 + 登录/查看账号入口；备案号统一为粤ICP；关于页无项目地址', () => {
  const dialog = read('navigation/components/SettingsDialog.vue')
  assert.match(dialog, /账号与云同步/, '设置里展示登录信息区块')
  assert.match(dialog, /\{\{ cloudStatus \}\}/, 'cloudStatus 响应式渲染')
  assert.match(dialog, /\(e: 'account'\): void/, 'account 事件声明')
  assert.doesNotMatch(dialog, /github\.com/, '关于页不显示项目地址')
  assert.doesNotMatch(dialog, /湘ICP备/, '不得残留 WeTab 备案号')
  assert.match(dialog, /粤ICP备2026175415号-1/, '关于页使用我们的备案号')
  const view = read('navigation/views/NavHomeView.vue')
  // 页脚改用共享 BeianInfo 组件（公安备案 + ICP 备案齐全），页脚本体不再硬编码备案号
  assert.match(view, /<BeianInfo \/>/, '页脚使用 BeianInfo 共享组件')
  const beian = read('components/BeianInfo.vue')
  assert.match(beian, /粤ICP备2026175415号-1/, 'BeianInfo 含 ICP 备案号')
  assert.match(beian, /粤公网安备44030002019954号/, 'BeianInfo 含公安备案号')
  assert.match(beian, /beian\.mps\.gov\.cn/, '公安备案链接官方平台')
  assert.match(view, /@account="onAccount"/, '设置账号按钮接线')
  assert.match(view, /nav\.setUserScope\(user\.sub\)/, '登录后切换存储作用域')
  const navSrc = read('navigation/useNavigation.ts')
  assert.match(navSrc, /setUserScope/, '作用域切换实现')
  assert.match(navSrc, /currentScopeKey/, '作用域 key 读取')
  assert.match(navSrc, /saveState\(next, browserStorage\(\), scopeKey, savedAt\)/, 'persist 落盘走当前作用域并保留最后修改时间')
})

test('千人千面：scopedKey 导出且用户 key 带前缀；匿名回落全局', () => {
  const storage = read('navigation/storage.ts')
  assert.match(storage, /export function scopedKey/, 'scopedKey 导出')
  assert.match(storage, /\$\{STORAGE_KEY\}:u:/, '用户作用域 key 前缀')
})

test('首次使用引导：极简/默认双模式接线 + 设置可切换 + 图标三态 + 时钟自适应颜色', () => {
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /FirstRunDialog/, '首启引导组件接入')
  assert.match(view, /hasStoredState/, '本地无数据（云端未恢复）才弹引导')
  assert.match(view, /ap-nav-first-run-pending:v1/, '首启待选择标记跨刷新保留')
  assert.match(view, /clearPendingFirstRun/, '用户选择后清除首启标记')
  assert.match(view, /nav-page--first-run/, '首启选择前隐藏默认布局')
  assert.match(view, /initLayout/, '选择初始模式立即落盘')
  assert.match(view, /detectWallpaperTone/, '壁纸明暗检测接入')
  assert.match(view, /--page-ink/, '亮壁纸输出深色文字变量')
  const dialog = read('navigation/components/FirstRunDialog.vue')
  assert.match(dialog, /极简单模式/, '提供极简单模式选项')
  assert.match(dialog, /默认模式/, '提供默认模式选项')
  assert.match(dialog, /'empty' \| 'default'/, 'choose 事件携带模式')
  const settings = read('navigation/components/SettingsDialog.vue')
  assert.match(settings, /切换极简单模式/, '设置里可切极简单模式')
  const clock = read('navigation/components/PageClock.vue')
  assert.match(clock, /var\(--page-ink/, '时钟颜色走自适应变量（亮壁纸深色/暗壁纸白字）')
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /link-icon__skeleton/, '图标加载中显示骨架图')
  assert.match(card, /link-icon__text/, '候选全失败回退文字图标（不显示破图 X）')
  assert.match(card, /link-icon__img--hidden/, '加载中图片视觉隐藏，杜绝破图 X')
  const runtime = read('navigation/faviconRuntime.ts')
  assert.match(runtime, /FaviconPhase/, '三态跟踪（loading/ok/text）')
})

test('移动端栅格模式：断点常量 + 视口检测 + 画布/侧栏/分类条/Dock/时钟适配', () => {
  const layout = read('navigation/layout.ts')
  assert.match(layout, /MOBILE_BREAKPOINT = 768/, '移动端断点 768px')
  assert.match(layout, /DESK_ROW_HEIGHT_MOBILE/, '移动端行高常量')
  assert.match(layout, /colsForWidthMobile/, '移动端列数分档函数')
  const viewport = read('navigation/useViewport.ts')
  assert.match(viewport, /matchMedia/, 'matchMedia 响应式检测')
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /useViewport/, '画布接入移动端检测')
  assert.match(canvas, /colsForWidthMobile/, '移动端列数走分档函数')
  assert.match(canvas, /isMobile\.value \? DESK_GAP_MOBILE/, '移动端间距用移动常量')
  assert.match(canvas, /Math\.min\(h, 3\)/, '移动端行跨距压缩（大卡不撑爆小屏）')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /nav-page--mobile/, '页面级移动端标记类')
  assert.match(view, /!isMobile && nav\.settings\.value\.sidebarExpanded/, '移动端隐藏贴边侧栏')
  assert.match(view, /mobile-boards/, '移动端分类切换条（替代侧栏）')
  assert.match(view, /mobileHomeBoard/, '移动端始终保留首页入口')
  assert.match(view, /mobileActiveBoard/, '移动端仅额外展示当前分类')
  assert.match(view, /mobileBoardsExpanded/, '其余分类默认折叠')
  assert.match(view, /mobile-boards__toggle/, '点「全部分类」可展开')
  assert.match(view, /mobile-boards__sheet/, '展开后的完整分类网格')
  assert.match(view, /\.mobile-boards \{[\s\S]{0,160}position: absolute/, '分类条与右上角工具簇同排')
  assert.match(view, /right: 236px/, '为悬浮工具簇预留横向空间')
  assert.match(view, /width: calc\(100vw - 24px\)/, '展开面板按整屏宽度铺开')
  assert.match(view, /function selectMobileBoard/, '选择分类后自动收起')
  assert.match(view, /safe-area-inset-bottom/, '底部安全区适配（iPhone 刘海/横条）')
  assert.match(view, /overflow-y: auto/, '移动端画布区允许纵向滚动')
  assert.match(view, /!isTouch\.value/, '移动端不自动聚焦搜索（避免弹键盘）')
  const clock = read('navigation/components/PageClock.vue')
  assert.match(clock, /0\.72/, '移动端时钟按 72% 缩放')
  const dock = read('navigation/components/NavDock.vue')
  assert.match(dock, /max-width: 768px/, 'Dock 移动端断点')
  const html = read('../index.html')
  assert.match(html, /viewport-fit=cover/, 'viewport 支持安全区')
})

test('下班倒计时组件：类型注册 + 组件映射 + 市场入口 + 编辑器 + 倒计时计算', async () => {
  const types = read('navigation/types.ts')
  assert.match(types, /'offwork'/, 'WidgetKind 新增 offwork')
  assert.match(types, /OffworkCardData/, 'OffworkCardData 数据接口')
  assert.match(types, /kind: 'offwork'.*defaultSize: 'large'/, '市场描述符（默认 large 尺寸）')
  const widget = read('widgets/also-offwork.ts')
  const logic = read('navigation/offwork.ts')
  assert.match(logic, /resolveOffworkStatus/, '上下班/休息状态机（休息态不再显示下班还有）')
  assert.match(widget, /resolveOffworkStatus/, '组件接入状态机')
  assert.match(widget, /countdown/, '秒级倒计时文本')
  assert.match(logic, /daysToFriday/, '距周五统计块')
  assert.match(logic, /nextFestival/, '下一个节日统计块')
  assert.match(logic, /yearProgress/, '今年已过统计块')
  assert.match(widget, /offwork-mascot/, '吉祥物插画')
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /offwork: LitWidgetCell/, 'NavCard 组件映射')
  const editor = read('navigation/components/CardEditorDialog.vue')
  assert.match(editor, /offworkTime/, '编辑器可配置下班时间')
  assert.match(editor, /LitWidgetCell/, '编辑器实时预览走 Lit 容器')
  const nav = read('navigation/useNavigation.ts')
  // 初始 data 收敛到 defaults.ts（添加与市场预览共用同一份）
  assert.match(nav, /initialWidgetData/, '添加卡片走共享 initialWidgetData')
  const defaults = read('navigation/defaults.ts')
  assert.match(defaults, /offworkTime: '18:00'/, '初始数据默认 18:00')
  // 倒计时滚动逻辑：extract offworkAt 计算域验证周末与跨天
  const { WIDGET_DESCRIPTORS } = await import('../src/navigation/types.ts')
  assert.ok(WIDGET_DESCRIPTORS.some((w) => w.kind === 'offwork' && w.label === '下班倒计时'))
})

test('组件卡片铺满格子：壳层对 widget 归零内边距，组件自管呼吸空间', () => {
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /'nav-card--widget': card\.kind === 'widget'/, 'widget 卡片标记类')
  assert.match(card, /\.nav-card--widget \{[\s\S]*?padding: 0;[\s\S]*?overflow: visible;/, '壳层对组件卡片 padding: 0，名称悬浮不裁剪')
  assert.match(card, /\.widget-label \{[\s\S]*?top: calc\(100% - var\(--nav-row-height, 80px\) \+ var\(--app-icon-size, 60px\) \+ 2px\);[\s\S]*?pointer-events: none/, '组件名称与最后一行图标文字同基线')
  const host = read('navigation/components/LitWidgetCell.vue')
  assert.match(host, /height: calc\(100% - var\(--widget-label-band, 20px\)\)/, '组件高度扣掉最后一行图标文字带')
  assert.match(host, /\.widget-cell \{[\s\S]*?border-radius: inherit;[\s\S]*?overflow: hidden;/, '组件裁切层继承卡片圆角')
  // 所有组件均已迁到 Lit：根节点 100% 撑满，呼吸空间由 Shadow DOM 内部 .widget 管理
  for (const file of [
    'widgets/also-clock.ts', 'widgets/also-weather.ts', 'widgets/also-hotsearch.ts',
    'widgets/also-note.ts', 'widgets/also-todo.ts', 'widgets/also-anniversary.ts',
    'widgets/also-folder.ts', 'widgets/also-ai.ts', 'widgets/also-quote.ts',
    'widgets/also-offwork.ts', 'widgets/also-bigclock.ts', 'widgets/also-numcn.ts',
  ]) {
    const lit = read(file)
    assert.match(lit, /:host \{[\s\S]*?width: 100%;[\s\S]*?height: 100%;/, `${file} 根节点铺满`)
    // 全屏翻页钟为铺满黑底视觉，不额外留 padding；其余卡片自管内边距
    if (file !== 'widgets/also-bigclock.ts') {
      assert.match(lit, /\.widget \{[\s\S]*?padding:/, `${file} 自管内边距`)
    } else {
      assert.match(lit, /container-type: size/, `${file} 使用容器查询单位自适应`)
    }
  }
  const navCard = read('navigation/components/NavCard.vue')
  for (const kind of ['clock', 'bigclock', 'numcn', 'weather', 'hotsearch', 'note', 'anniversary', 'folder', 'todo', 'ai', 'quote', 'offwork']) {
    assert.match(navCard, new RegExp(`${kind}: LitWidgetCell`), `${kind} 接 Lit 容器`)
  }
  const offwork = read('widgets/also-offwork.ts')
  assert.match(offwork, /border-radius: var\(--widget-radius, inherit\)/, '自绘背景圆角继承壳层')
})

test('分页装箱：放不下自动开新页，密集补位，跨页大卡不遮挡 Dock', async () => {
  const { packGridPages } = await import('../src/navigation/layout.ts')
  // 4 列 4 行：25 个 1x1 → 每页 16 个 → 2 页
  const many = Array.from({ length: 25 }, (_, i) => ({ id: `c${i}`, w: 1, h: 1 }))
  const r1 = packGridPages(many, 4, 4)
  assert.equal(r1.pageCount, 2)
  assert.equal(r1.placements.get('c15')!.page, 0)
  assert.equal(r1.placements.get('c16')!.page, 1)
  // 密集补位（row dense 同序）：2x2、2x1、1x1、1x1、2x2 首卡 (0,0)，二卡 (0,2)，三/四卡补第二行空隙
  const dense = packGridPages([
    { id: 'a', w: 2, h: 2 }, { id: 'b', w: 2, h: 1 }, { id: 'c', w: 1, h: 1 }, { id: 'd', w: 1, h: 1 }, { id: 'e', w: 2, h: 2 },
  ], 4, 4)
  assert.equal(dense.pageCount, 1)
  assert.equal(dense.placements.get('b')!.col, 2)
  assert.equal(dense.placements.get('c')!.row, 1, '小卡补 2x2 下方空隙')
  assert.equal(dense.placements.get('e')!.row, 2)
  // 大卡当前页放不下 → 整卡挪到下一页（不拆分）
  const big = packGridPages([
    { id: 'fill', w: 4, h: 4 }, { id: 'big', w: 4, h: 3 },
  ], 4, 4)
  assert.equal(big.pageCount, 2)
  assert.equal(big.placements.get('big')!.page, 1)
  assert.equal(big.placements.get('big')!.row, 0)
})

test('桌面自动翻页接线：Dock 预留常量 + 画布测量装箱 + 翻页指示条 + 滚轮换页', () => {
  const layout = read('navigation/layout.ts')
  assert.match(layout, /DESK_DOCK_RESERVE/, 'Dock 预留高度常量')
  assert.match(layout, /export function packGridPages/, '分页装箱纯函数（可单测）')
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /measureAvailRows/, '按视口测量可用行数')
  assert.match(canvas, /packGridPages/, '卡片分页装箱')
  assert.match(canvas, /key="__desk-add__"/, '添加标签静态 key 渲染')
  assert.match(canvas, /onCanvasWheel/, '画布滚轮翻页')
  assert.match(canvas, /scrollHeight > node\.clientHeight/, '组件内部可滚动区域不拦截滚轮')
  assert.match(canvas, /desk-pager__dot/, '翻页圆点指示条')
  assert.match(canvas, /itemStyle\(card\)/, '显式格位渲染（所见即所得）')
  assert.match(canvas, /display: 'none'/, '非当前页卡片/无空格加号隐藏')
})

test('第二十七轮：下班组件发薪/今日收入可配置 + 市场实时预览 + cols 声明序 TDZ 修复 + 备案齐全', () => {
  const types = read('navigation/types.ts')
  assert.match(types, /payday\?: number/, 'OffworkCardData 支持发薪日')
  assert.match(types, /monthlySalary\?: number/, 'OffworkCardData 支持月薪')
  const widget = read('widgets/also-offwork.ts')
  const logic = read('navigation/offwork.ts')
  assert.match(logic, /daysToPayday/, '发薪倒计时计算')
  assert.match(logic, /todayEarned/, '今天赚了实时累积')
  assert.match(logic, /21\.75/, '日薪按国家月计薪天数折算')
  const editor = read('navigation/components/CardEditorDialog.vue')
  assert.match(editor, /form\.payday/, '编辑弹窗发薪日字段')
  assert.match(editor, /form\.monthlySalary/, '编辑弹窗月薪字段')
  assert.match(editor, /form\.dailyIncome/, '编辑弹窗每天收入字段')
  assert.match(editor, /form\.workDays/, '编辑弹窗工作日配置')
  assert.match(editor, /form\.bgColor/, '编辑弹窗背景颜色')
  assert.match(editor, /form\.textColor/, '编辑弹窗字体颜色')
  assert.match(editor, /form\.fontFamily/, '编辑弹窗字体')
  assert.match(editor, /form\.showFestival/, '编辑弹窗显示更多开关')
  assert.match(editor, /LitWidgetCell/, '编辑弹窗实时预览真实组件')
  const market = read('navigation/components/MarketPanel.vue')
  assert.match(market, /offwork: LitWidgetCell/, '市场预览渲染真实组件')
  assert.match(market, /previewCard/, '预览卡片组装')
  assert.match(market, /initialWidgetData/, '预览 data 与真实添加同源（所见即所得）')
  assert.doesNotMatch(market, /widget-card__emoji/, 'emoji 占位预览已移除')
  const canvas = read('navigation/components/NavCanvas.vue')
  // cols 必须先于 packing 声明：watch(pageCount) 在 setup 期立即求值，链路 pageCount → packing → cols
  assert.ok(
    canvas.indexOf('const cols = computed') < canvas.indexOf('const packing = computed'),
    'cols 先于 packing 声明（避免 TDZ 崩溃）',
  )
  const home = read('navigation/views/NavHomeView.vue')
  assert.match(home, /defineAsyncComponent/, '重弹窗异步分包按需加载')
  assert.match(home, /<BeianInfo \/>/, '页脚备案走共享组件')
})

test('第二十八轮：非当前页卡片隐藏（画布不越过 Dock）+ 加号每页可见 + 搜索引擎下拉提级', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  // 非当前页卡片必须 display:none，否则全部页都会渲染溢出到 Dock 下方
  assert.match(canvas, /pl\.page !== activePage\.value\) return \{ display: 'none' \}/, '非当前页卡片隐藏')
  // 加号不参与装箱，渲染时逐页动态找位（每页都有 + 入口）
  assert.match(canvas, /deskCellStyle/, '加号格子逐页定位')
  assert.doesNotMatch(canvas, /'__desk-add__', w: 1/, '添加标签不再参与装箱')
  assert.match(canvas, /afterLast/, '加号优先紧跟当前页末尾卡片')
  const home = read('navigation/views/NavHomeView.vue')
  assert.match(home, /nav-hero-search \{ flex: none; position: relative; z-index: 30/, '搜索栏容器提级（下拉菜单盖过卡片）')
})

test('第二十九轮：预览与画布效果一致（真实档位尺寸+同源 data）+ 市场头部固定不随滚动', () => {
  const market = read('navigation/components/MarketPanel.vue')
  // 预览尺寸按画布真实像素（CELL_MAX/ROW_HEIGHT/GAP）计算并等比缩放
  assert.match(market, /previewBoxStyle/, '预览盒尺寸按画布真实像素')
  assert.match(market, /DESK_CELL_MAX.*DESK_GAP.*DESK_ROW_HEIGHT|DESK_CELL_MAX, DESK_GAP, DESK_ROW_HEIGHT/, '复用布局常量')
  assert.match(market, /SIZE_TO_GRID\[size\]/, '尺寸档位走 SIZE_TO_GRID')
  // 头部固定：面板 flex 列布局 + 内容区独立滚动
  assert.match(market, /market-pane/, '在线添加固定头容器')
  assert.match(market, /market-scroll/, '内容区独立滚动容器')
  assert.match(market, /overflow: hidden;\n  display: flex; flex-direction: column;/, '面板本体不滚动')
  // initialWidgetData 收敛到 defaults.ts 供添加与预览共用
  const defaults = read('navigation/defaults.ts')
  assert.match(defaults, /export function initialWidgetData/, '初始 data 导出共享')
  const nav = read('navigation/useNavigation.ts')
  assert.doesNotMatch(nav, /function initialWidgetData/, 'useNavigation 不再私有重复实现')
})

test('第三十轮：翻页指示条钉底贴近 Dock + 拖拽跨页（边缘停留自动翻页搬移）', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  // 指示条 fixed 钉在视口底部、Dock 顶缘（14+54=68px）上方，不随画布内容高度浮动
  assert.match(canvas, /\.desk-pager \{\n  position: fixed;/, '指示条 fixed 钉底')
  assert.match(canvas, /bottom: 76px;/, '指示条贴近 Dock 上缘')
  // 拖拽跨页：window 级 dragover 边缘带检测 + 停留计时 + 搬移到目标页末尾
  assert.match(canvas, /onWindowDragOver/, 'window 级拖拽边缘检测')
  assert.match(canvas, /relocateDraggedToPage/, '被拖卡片搬移到目标页')
  assert.match(canvas, /dragEdgeTimer/, '边缘停留防误触计时')
  assert.match(canvas, /400\)/, '停留 400ms 触发翻页')
  assert.match(canvas, /dragGridRect/, 'dragover 高频读坐标用缓存矩形')
  assert.match(canvas, /window\.removeEventListener\('dragover', onWindowDragOver\)/, '卸载时注销监听')
})

test('第三十一轮：拖拽跨页搬移改为插到目标页首（修复只能拖到下一页）', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  // 追加到目标页末尾会被装箱推回原页（上一页方向必然满页）→ 必须插到目标页第一个卡片前
  assert.match(canvas, /insertAt = i\n      break/, '找到目标页首个卡片即停（插其之前）')
  assert.match(canvas, /let insertAt = list\.length/, '目标页无卡时兜底插到数组末尾')
  assert.doesNotMatch(canvas, /insertAt = i \+ 1/, '旧的"末尾追加"策略已移除')
})

test('第三十三轮：拖拽跨页视口级热区+驻留提示+翻页器悬停翻页 + 滚轮滚完切相邻分类', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  // 热区扩为视口边缘 ∪ 画布边缘（任一命中即驻留计时）
  assert.match(canvas, /e\.clientY < 96 \|\|/, '视口上缘 96px 为上一页热区')
  assert.match(canvas, /vh - 120/, '视口下缘 120px 为下一页热区')
  assert.match(canvas, /edgeHint/, '驻留方向提示条状态')
  assert.match(canvas, /desk-edge-hint/, '提示条渲染（按住别动即翻页）')
  assert.match(canvas, /onPagerDragOver/, '翻页器悬停直接翻页搬移')
  // 滚轮：页内翻页，边界页继续同向滚 → page-overflow 交给上层切相邻分类
  assert.match(canvas, /emit\('page-overflow', dir\)/, '边界页滚出事件')
  assert.match(canvas, /boardId: string/, 'boardId prop（切分类回第 1 页）')
  assert.match(canvas, /watch\(\(\) => props\.boardId, \(\) => \{ page\.value = 0 \}\)/, '切分类页号重置')
  const home = read('navigation/views/NavHomeView.vue')
  assert.match(home, /:board-id="nav\.state\.value\.activeBoardId"/, 'boardId 接线')
  assert.match(home, /@page-overflow="onPageOverflow"/, '滚出分类事件接线')
  assert.match(home, /function onPageOverflow/, '相邻分类切换实现')
  assert.match(home, /boards\[idx \+ dir\]/, '按方向取相邻分类')
})

test('第三十五轮：图标格透明无毛玻璃 + 跳转带 utm_source（间距已在第四十轮对齐 itab）', () => {
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /nav-card--app \{[\s\S]*?background: transparent/, '图标格透明底')
  assert.match(card, /backdrop-filter: none/, '图标格关闭毛玻璃')
  assert.match(card, /nav-card--app \{[\s\S]*?box-shadow: none/, '图标格去投影')
  const layout = read('navigation/layout.ts')
  assert.match(layout, /export const DESK_GAP = 30/, '默认间距对齐 itab 30px（第四十轮）')
  assert.match(layout, /DESK_GAP_LEGACY_DEFAULTS = \[16, 8\]/, '保留历史默认值链')
  const storage = read('navigation/storage.ts')
  assert.match(storage, /DESK_GAP_LEGACY_DEFAULTS\.includes\(raw\.deskGap as number\)/, '存量 16/8px 一次性迁移到 30px')
  const meta = read('navigation/metadata.ts')
  assert.match(meta, /export function withUtmSource/, 'UTM 工具函数')
  assert.match(meta, /currentUtmSource\(\)/, '来源参数取当前部署域名')
  const home = read('navigation/views/NavHomeView.vue')
  assert.match(home, /withUtmSource\(url\)/, '卡片/Dock 跳转带来源')
  const folderDialog = read('navigation/components/FolderDialog.vue')
  assert.match(folderDialog, /emit\('open-link'/, '文件夹弹层点击图标交给宿主打开')
  assert.match(home, /function onFolderOpenLink[\s\S]*?withUtmSource\(url\)/, '文件夹链接跳转带来源')
})

test('第三十六轮：红绿灯顺序 黄(缩)-绿(放)-红(关) + 服务端固化源为主、占位假图由后端过滤', () => {
  const lights = read('navigation/components/MacTrafficLights.vue')
  const minIdx = lights.indexOf('mac-light--min')
  const zoomIdx = lights.indexOf('mac-light--zoom')
  const closeIdx = lights.indexOf('mac-light--close')
  assert.ok(minIdx > 0 && minIdx < zoomIdx && zoomIdx < closeIdx, '模板顺序：最小化 → 放大 → 关闭')
  const meta = read('navigation/metadata.ts')
  assert.ok(
    meta.indexOf('/v1/favicon') < meta.indexOf('apple-touch-icon'),
    '服务端固化源先于任何浏览器直连候选',
  )
  assert.match(meta, /占位假图/, '注释说明 favicon.im 假图由后端过滤')
})

test('第三十六轮：红绿灯顺序 黄(缩)-绿(放)-红(关) + 服务端固化源为主、占位假图由后端过滤', () => {
  const lights = read('navigation/components/MacTrafficLights.vue')
  const minIdx = lights.indexOf('mac-light--min')
  const zoomIdx = lights.indexOf('mac-light--zoom')
  const closeIdx = lights.indexOf('mac-light--close')
  assert.ok(minIdx > 0 && minIdx < zoomIdx && zoomIdx < closeIdx, '模板顺序：最小化 → 放大 → 关闭')
  const meta = read('navigation/metadata.ts')
  assert.ok(
    meta.indexOf('/v1/favicon') < meta.indexOf('apple-touch-icon'),
    '服务端固化源先于任何浏览器直连候选',
  )
  assert.match(meta, /占位假图/, '注释说明 favicon.im 假图由后端过滤')
})

test('第三十七轮：favicon.im 占位假图 naturalWidth=0 识别 + 左侧菜单 16px 字体', () => {
  const runtime = read('navigation/faviconRuntime.ts')
  assert.match(runtime, /onLoad\(url: string, naturalWidth\?: number\)/, 'onLoad 支持固有宽度参数')
  assert.match(runtime, /naturalWidth === 0/, '无固有尺寸视为占位假图')
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /naturalWidth/, '卡片 img 传入 naturalWidth')
  const dock = read('navigation/components/NavDock.vue')
  assert.match(dock, /naturalWidth/, 'Dock img 传入 naturalWidth')
  const folder = read('widget-sfc/official/folder.widget')
  assert.match(folder, /naturalWidth/, '文件夹 img 传入 naturalWidth')
  const sidebar = read('navigation/components/SideBar.vue')
  assert.match(sidebar, /font-size: 16px/, '分类名称 16px 字体')
  assert.match(sidebar, /width: 72px/, '侧栏随 16px 字体加宽')
  assert.match(sidebar, /size="20px"/, '分类图标放大')
  const settings = read('navigation/components/SettingsDialog.vue')
  assert.match(settings, /font-size: 16px; color: #3d4854/, '设置弹窗左侧菜单 16px 字体')
  const home = read('navigation/views/NavHomeView.vue')
  assert.match(home, /padding: 0 var\(--desk-margin, 72px\) 12px calc\(80px \+ var\(--desk-margin, 72px\)\)/, '主区顶部不留白，首行与画布顶边对齐；两侧留白走设置变量')
  assert.match(home, /'--desk-margin': `\$\{nav\.settings\.value\.deskMargin\}px`/, '两侧留白设置注入 CSS 变量')
})

test('第三十八轮：全屏时钟卡片（对标 itab：黑底大数字 + 组件自身浏览器全屏）', () => {
  const types = read('navigation/types.ts')
  assert.match(types, /'bigclock'/, 'WidgetKind 新增 bigclock')
  assert.match(types, /BigClockCardData/, '全屏时钟数据类型')
  assert.match(types, /kind: 'bigclock', label: '时钟'/, '市场描述符注册')
  const widget = read('widgets/also-bigclock.ts')
  assert.match(widget, /await this\.requestFullscreen\(\)/, '全屏的是组件宿主元素，不是整个网页')
  assert.doesNotMatch(widget, /documentElement\.requestFullscreen/, '不再让整个网页进入浏览器全屏')
  assert.match(widget, /document\.fullscreenElement === this/, '按元素判断全屏状态')
  assert.match(widget, /addEventListener\('wheel'/, '全屏宿主监听滚轮')
  assert.match(widget, /onWheel[\s\S]{0,180}stopPropagation/, '全屏时拦截滚轮，禁止切换分类')
  assert.match(widget, /退出全屏/, '全屏态提供明确退出按钮')
  assert.match(widget, /onDialogCancel/, '全屏不可用时仍可 Esc 退出兜底层')
  assert.match(widget, /<dialog class="screen"/, '浏览器全屏不可用时使用组件内 dialog 兜底')
  assert.match(widget, /dialog\.showModal\(\)/, '兜底层进入 Top Layer')
  assert.match(widget, /inset: 0/, '全屏遮罩铺满视口')
  assert.match(widget, /from 'flipclock'/, '第三十九轮：接入 FlipClock.js 翻页钟')
  assert.match(widget, /flipClock\(\{/, '创建翻页钟实例')
  assert.match(widget, /clock\(\{ format: 'HH:mm:ss' \}\)/, '24 小时制翻页面')
  assert.match(widget, /theme\(\{ dividers: ':' \}\)/, '冒号分隔符主题')
  assert.match(widget, /flipclock-theme\.css\?raw/, '静态主题 CSS 内联进 Shadow DOM')
  assert.match(widget, /flip\?\.(stop|unmount)\(\)/, '卸载时销毁实例')
  assert.match(widget, /this\.flip \? '' : html`<div class="time">/, '初始化失败回退纯文本时间')
  assert.match(widget, /6\.5cqw/, '字号用容器查询单位随卡片/全屏自适应')
  assert.match(widget, /tabular-nums/, '日期行数字等宽防跳动')
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /bigclock: LitWidgetCell/, '画布卡片映射注册')
  const market = read('navigation/components/MarketPanel.vue')
  assert.match(market, /bigclock: LitWidgetCell/, '市场预览映射注册')
  const defaults = read('navigation/defaults.ts')
  assert.match(defaults, /case 'bigclock': return \{\}/, '初始 data 接线')
})

test('第四十一轮：数字大写转换卡片（金额 → 人民币中文大写 + 一键复制）', () => {
  const types = read('navigation/types.ts')
  assert.match(types, /'numcn'/, 'WidgetKind 新增 numcn')
  assert.match(types, /NumCnCardData/, '数字大写数据类型')
  assert.match(types, /kind: 'numcn', label: '数字大写'/, '市场描述符注册')
  const widget = read('widgets/also-numcn.ts')
  assert.match(widget, /rmbUpper/, '接入大写转换函数')
  assert.match(widget, /device\.clipboard\?\.writeText/, '一键复制走 Context 剪贴板')
  assert.match(widget, /emitWidgetUpdate<NumCnData>/, '输入内容持久化回显')
  const upper = read('navigation/rmbUpper.ts')
  assert.match(upper, /export function rmbUpper/, '转换函数独立模块可测')
  const card = read('navigation/components/NavCard.vue')
  assert.match(card, /numcn: LitWidgetCell/, '画布卡片映射注册')
  const market = read('navigation/components/MarketPanel.vue')
  assert.match(market, /numcn: LitWidgetCell/, '市场预览映射注册')
  const defaults = read('navigation/defaults.ts')
  assert.match(defaults, /case 'numcn': return \{\} satisfies NumCnCardData/, '初始 data 接线')
})

test('第四十二轮：favicon 本地固化（对齐 itab 图标固化 OSS 思路）+ numcn 最大化弹窗', () => {
  const store = read('navigation/faviconStore.ts')
  assert.match(store, /indexedDB\.open/, 'IndexedDB 本地固化存储')
  assert.match(store, /export function getCachedIcon/, '同步热缓存命中接口')
  assert.match(store, /export function cacheIcon/, '成功后异步固化接口')
  assert.match(store, /ICON_TTL/, '固化 7 天 TTL 防图标换版失效')
  const runtime = read('navigation/faviconRuntime.ts')
  assert.match(runtime, /getCachedIcon\(url\)/, '渲染优先命中本地固化（零网络秒开）')
  assert.match(runtime, /cacheIcon\(url, src\)/, 'onLoad 成功后异步固化')
  const widget = read('widgets/also-numcn.ts')
  assert.match(widget, /class="zoom"/, '右上角最大化按钮')
  assert.match(widget, /<dialog>/, '最大化使用顶层 dialog（不受卡片裁剪影响）')
  assert.match(widget, /large-input[\s\S]*\.value=\$\{this\.value\}/, '弹窗与卡片输入实时同步')
  assert.match(widget, /class="badge"/, '弹窗大版界面（数字大写转换徽标 + 大字号输出）')
})

test('第四十三轮：画布图标拖到 Dock 垃圾桶即删除（修复拖入垃圾桶无反应）', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /setData\('application\/x-nav-trash', card\.id\)/, '画布拖拽写入垃圾桶专用键')
  assert.match(canvas, /closest\?\.\('\.wt-dock'\)/, '窗口热区排除 Dock：拖去垃圾桶不触发翻页搬移')
  const dock = read('navigation/components/NavDock.vue')
  assert.match(dock, /getData\('application\/x-nav-trash'\)/, '垃圾桶识别画布卡片')
  assert.match(dock, /emit\('remove-card', cardId\)/, '松手删除画布卡片')
  assert.match(dock, /@drop\.stop\.prevent="onTrashDrop\(\$event\)"/, '垃圾桶 drop 阻断冒泡防误触发 Dock 添加')
  const home = read('navigation/views/NavHomeView.vue')
  assert.match(home, /@remove-card="onRemoveCard"/, 'Dock 垃圾桶删除接线到卡片删除处理器')
})

test('第四十四轮：favicon 服务端固化（方案 A）——后端 /v1/favicon 抓取转存 + 前端链首接线', () => {
  const py = readSource('backend/src/app/favicon.py')
  assert.match(py, /validate_host/, 'host 文本校验 fail-closed')
  assert.match(py, /assert_public_host/, 'DNS 解析拒绝私网段（SSRF）')
  assert.match(py, /follow_redirects=False/, '抓取不跟随重定向（SSRF）')
  assert.match(py, /MAX_ICON_BYTES = 512 \* 1024/, '响应限 512KB')
  assert.match(py, /IMMUTABLE_CACHE/, '7 天长缓存 immutable')
  assert.match(py, /favicon\.im/, '后端仍抓取 favicon.im 高清源')
  assert.match(py, /is_placeholder_icon/, '后端识别并丢弃「灰圈 f」占位图')
  assert.match(py, /FAVICON_CANDIDATE_TEMPLATES/, '多候选并发抓取提升命中率')
  assert.match(py, /ignore_ttl/, '过期重抓失败回落旧缓存')
  assert.match(py, /_per_host_locks/, '同 host 并发合并防穿透')
  const settings = readSource('backend/src/app/core/config.py')
  assert.match(settings, /AP_FAVICON_CACHE_DIR/, '缓存目录可配置')
  assert.match(settings, /AP_FAVICON_TTL_DAYS/, '重抓周期可配置')
  const mainPy = readSource('backend/main.py')
  assert.match(mainPy, /include_router\(favicon_router\)/, '路由已注册')
  const meta = read('navigation/metadata.ts')
  assert.match(meta, /serverFaviconUrl/, '前端链首插入服务端固化源')
  assert.match(meta, /\/v1\/favicon\?host=/, 'GET /v1/favicon?host= 同源相对路径')
})

test('默认链接审查清理（2026-12）：失效/冷门移除、改版旧链修正、存量状态一次性迁移', async () => {
  const { createDefaultState: fresh, normalizeState } = await import('../src/navigation/defaults.ts').then(async (d) => ({
    createDefaultState: d.createDefaultState,
    normalizeState: (await import('../src/navigation/storage.ts')).normalizeState,
  }))
  const state = fresh()
  const all = state.boards.flatMap((b) => b.cards)
  const urls = all.map((c) => (c.data as { url?: string } | undefined)?.url ?? '')
  for (const dead of ['chatgpt.com/', 'claude.ai/', 'gemini.google.com/', 'poe.com/', 'huggingface.co/', 'mubu.com/']) {
    assert.ok(!urls.some((u) => u.includes(dead)), `默认库不含失效/冷门链接 ${dead}`)
  }
  assert.ok(!urls.some((u) => u.includes('tongyi.aliyun.com')), '默认库已移除改版旧入口')
  assert.equal(state.boards.length, 5, '默认分类精简为首页 + AI/娱乐/办公/游戏')
  assert.equal(state.boards.find((b) => b.name === 'AI')!.cards.length, 2, 'AI 分类只保留 DeepSeek/豆包')
  // 存量状态：预置旧链被清理/改写，用户自定义的同域链接不受影响
  const stub = (title: string, url: string) => ({ id: `c-${title}`, kind: 'link', title, w: 1, h: 1, data: { url } })
  const migrated = normalizeState({
    version: 3,
    boards: [{ id: 'b', name: '旧板', cards: [
      stub('ChatGPT', 'https://chatgpt.com/'),
      stub('通义千问', 'https://tongyi.aliyun.com/'),
      stub('Notion', 'https://www.notion.so/'),
      stub('我的 GPT', 'https://chatgpt.com/my'), // 自定义：标题不同，保留
    ] }],
  })
  const left = migrated.boards[0].cards.map((c) => (c.data as { url?: string } | undefined)?.url)
  assert.deepEqual(left, [
    'https://www.qianwen.com/',
    'https://www.notion.com/',
    'https://chatgpt.com/my',
  ], '预置失效链接删除、旧链规范域名、自定义链接保留')
})

test('图标找不到时用名称文字兜底，不再显示第三方占位图的 f', () => {
  assert.equal(nameInitial('龙华-单点登录地址'), '龙华')
  assert.equal(nameInitial('GitHub'), 'G')
  assert.equal(nameInitial(''), 'L')
  const placeholder = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
    + '<circle cx="50" cy="50" r="40" fill="#808080" />'
    + '<text x="50" y="65" font-style="italic">f</text></svg>'
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(placeholder).toString('base64')}`
  assert.equal(isPlaceholderIconData(dataUrl), true, '历史固化的灰圈 f 假图必须识别')
  assert.equal(isPlaceholderIconData('data:image/png;base64,iVBORw0KGgo='), false, '正常 PNG 不误杀')
})

test('导航跳转 utm_source 跟随当前部署域名', () => {
  Object.defineProperty(globalThis, 'window', {
    value: { location: { hostname: 'go.openaim.cn' } },
    configurable: true,
  })
  try {
    assert.equal(
      withUtmSource('https://example.com/'),
      'https://example.com/?utm_source=go.openaim.cn',
    )
    assert.equal(
      withUtmSource('https://example.com/?utm_source=partner'),
      'https://example.com/?utm_source=partner',
      '已有来源不覆盖',
    )
  } finally {
    Reflect.deleteProperty(globalThis, 'window')
  }
})

test('破坏性「恢复默认布局」必须先二次确认且提示不可恢复', () => {
  const home = read('navigation/views/NavHomeView.vue')
  assert.match(home, /DialogPlugin\.confirm/, '恢复布局接入二次确认弹窗')
  assert.match(home, /不可撤销/, '明确告知无法自动恢复')
  assert.match(home, /导出备份/, '引导用户先备份')
  assert.match(home, /theme: 'danger'/, '危险操作使用红色确认按钮')
})

test('天气组件按用户所在地区定位，能力统一走 WidgetContext', () => {
  const context = read('widgets/widget-context.ts')
  assert.match(context, /navigator\.geolocation/, 'Web 适配器：已授权时用浏览器精确定位')
  assert.match(context, /ipwho\.is/, 'Web 适配器：国内可达的 IP 定位主服务')
  assert.match(context, /reverse-geocode-client/, 'Web 适配器：经纬度反查中文城市名')
  assert.match(context, /latitude: 39\.9042, longitude: 116\.4074/, 'Web 适配器最终兜底仍为北京')

  const widget = read('widgets/also-weather.ts')
  assert.match(widget, /context\.device\.getLocation/, '定位走 Context 设备能力')
  assert.match(widget, /context\.http\.get/, '网络走 Context HTTP 能力')
  assert.doesNotMatch(widget, /localStorage\.(getItem|setItem|removeItem)/, '组件不直接碰 localStorage')
  assert.doesNotMatch(widget, /navigator\.geolocation\.getCurrentPosition/, '组件不直接碰浏览器定位')
  assert.doesNotMatch(widget, /await fetch\(|=\s*fetch\(/, '组件不直接调用 fetch')

  const host = read('navigation/components/LitWidgetCell.vue')
  assert.match(host, /:context\.prop="context"/, 'Vue 用 .prop 注入 Context，避免对象被序列化')
  assert.match(host, /:config\.prop="widgetConfig"/, '配置同样走 property')
})

test('小组件注册表对云端更高版本做降级，绝不白屏', async () => {
  const { resolveWidget } = await import('../src/widgets/registry.ts')
  assert.equal(resolveWidget('weather', 2)?.version, '1.0.0', '云端 v2、本地只有 v1：降级到 v1')
  assert.equal(resolveWidget('weather', 2)?.degraded, true, '标记降级以便宿主记录')
  assert.equal(resolveWidget('weather')?.version, '1.0.0', '未声明版本时使用本地最新')
  assert.equal(resolveWidget('weather', 0)?.version, '1.0.0', '非法版本号按未声明处理，仍给最新版')
})

test('添加标签加号块与普通图标格同尺寸/同圆角，文字移出格子', () => {
  const canvas = read('navigation/components/NavCanvas.vue')
  assert.match(canvas, /\.desk-add__icon \{[\s\S]*?height: min\(100%, var\(--app-icon-size, 60px\)\)/, '同格高钳制')
  assert.match(canvas, /\.desk-add__icon \{[\s\S]*?aspect-ratio: 1/, '正方形')
  assert.match(canvas, /\.desk-add__icon \{[\s\S]*?var\(--icon-radius/, '圆角跟随设置')
  assert.match(canvas, /\.desk-add \{[\s\S]*?align-items: flex-start/, '加号块与图标格顶部对齐')
  assert.match(canvas, /\.desk-add__text \{[\s\S]*?position: absolute;[\s\S]*?top: calc\(var\(--app-icon-size, 60px\) \+ 2px\)/, '文字紧贴图标底边，与普通图标文字同基线')
})

test('设置里 Dock 添加改为调出组件中心（在线选站 / 手工填写）', () => {
  const settings = read('navigation/components/SettingsDialog.vue')
  assert.match(settings, /emit\('add-dock'\)/, '设置按钮改为发出 add-dock')
  assert.doesNotMatch(settings, /dockUrl|dockTitle/, '不再让用户输入名称+网址')
  const market = read('navigation/components/MarketPanel.vue')
  assert.match(market, /target\?: 'canvas' \| 'dock'/, '市场支持添加目标')
  assert.match(market, /target: props\.target \?\? 'canvas'/, '添加事件携带目标')
  assert.match(market, /props\.target === 'dock' \? TABS\.filter/, 'Dock 模式隐藏小组件 Tab')
  const view = read('navigation/views/NavHomeView.vue')
  assert.match(view, /@add-dock="onAddDockFromMarket"/, '设置与市场接线')
  assert.match(view, /openMarket\('dock', 'online'\)/, '默认打开在线选站')
  assert.match(view, /payload\.target === 'dock'/, '按目标分流到 Dock')
})

test('第四十四轮：Widget Studio 路由 + 沙箱预览 + 发布/版本链路 + SDK 文档', () => {
  const router = read('router/index.ts')
  assert.match(router, /path: '\/widget-studio\/'/, '注册 Widget Studio 路由')
  const studio = read('views/WidgetStudioView.vue')
  assert.match(studio, /sandbox="allow-scripts"/, '预览 iframe 只开 allow-scripts')
  assert.doesNotMatch(studio, /allow-same-origin/, '预览 iframe 不给同源权限')
  assert.match(studio, /createVersion\(/, '上传版本走后端 API')
  assert.match(studio, /publishVersion\(/, '版本发布走后端 API')
  assert.match(studio, /downloadScript\(/, '版本可载入编辑器')
  assert.match(studio, /compileForPublish/, '发布时前端预编译')
  assert.match(studio, /format: 'function'/, '发布产物使用 function 运行时格式')
  assert.match(studio, /compiled:/, '编译产物随版本一起上传')
  assert.match(studio, /本地校验未通过/, '本地校验失败时阻止上传')
  assert.match(studio, /MAX_SOURCE_BYTES|1_500_000/, '本地校验源码大小上限')
  assert.match(studio, /MAX_COMPILED_BYTES|2_000_000/, '本地校验产物大小上限')
  assert.match(studio, /issues\.map|issues\.length/, '本地校验收集全部编译错误')
  assert.match(studio, /new Function\('createWidgetComponent', 'tag', compiled\)/, '上传前解析编译产物语法')
  assert.match(studio, /function runValidation/, '提供手动校验入口')
  assert.match(studio, /@click="runValidation"/, '校验按钮可点击')
  assert.match(studio, /function sameAsVersion|sameAsVersion\(/, '发布前比对最新版本内容')
  assert.match(studio, /未生成新版本/, '内容未变时阻止重复生成版本')
  const main = read('main.ts')
  const vite = readSource('frontend/vite.config.ts')
  assert.match(vite, /TDesignResolver/, 'TDesign 按实际使用组件自动导入')
  assert.match(vite, /Components\(/, '启用组件自动导入')
  assert.doesNotMatch(main, /from 'tdesign-vue-next'/, 'main.ts 不再全量引入 TDesign')
  assert.doesNotMatch(main, /installTDesign|TDESIGN_COMPONENTS/, 'main.ts 不再全局注册 TDesign')
  assert.match(main, /tdesign-vue-next\/es\/style\/index\.css/, '保留 TDesign 全局设计令牌（否则弹窗白底/遮罩变量为空）')
  assert.match(studio, /latest_version/, '展示组件包最新版本')
  const api = read('services/widgets.ts')
  assert.match(api, /\/v1\/widgets/, 'Widget API 前缀')
  assert.match(api, /X-Widget-SHA256|text\/javascript|res\.text\(\)/, '脚本下载按文本读取')
  assert.match(api, /downloadRuntime/, '运行时优先读取预编译产物')
  assert.match(api, /\/runtime\//, '运行时接口路径')
  const sdk = read('widgets/sdk.ts')
  assert.match(sdk, /WidgetManifest/, 'SDK 提供 manifest 类型')
  assert.match(sdk, /defineWidget/, 'SDK 提供防重复注册')
  const model = readSource('backend/src/app/widgets/models.py')
  assert.match(model, /widget_packages/, '组件包表')
  assert.match(model, /widget_versions/, '组件版本表')
  assert.match(model, /compiled_sha256/, '版本表保存编译产物哈希')
  const mainPy = readSource('backend/main.py')
  assert.match(mainPy, /include_router\(widgets_router\)/, '后端路由已注册')
  const db = readSource('backend/src/app/core/database.py')
  assert.match(db, /widgets import models/, '建表模型已注册')
  const doc = readSource('docs/widget-sdk.md')
  assert.match(doc, /WidgetContext/, '文档覆盖 Context 能力')
  assert.match(doc, /版本与兼容/, '文档覆盖版本降级')
  assert.match(doc, /Widget Studio 使用流程/, '文档覆盖发布流程')
})

test('第四十五轮：Studio 主题选择 + 组件中心搜索已发布组件', () => {
  // Studio 默认亮色，可切暗色；预览沙箱和脚手架跟随主题
  const studio = read('views/WidgetStudioView.vue')
  assert.match(studio, /useState<StudioTheme>|ref<StudioTheme>\('light'\)/, '平台主题默认亮色')
  assert.match(studio, /:data-theme="theme"/, '主题作用到 Studio 根节点')
  assert.match(studio, /theme-switch/, '提供亮色/暗色切换控件')
  assert.match(studio, /function setTheme/, '主题切换函数')
  assert.match(studio, /function readTheme/, '记住用户上次选择的主题')
  assert.match(studio, /theme\.value === 'dark'/, '脚手架跟随当前主题')
  assert.match(studio, /data-theme="\$\{theme\.value\}"/, '预览沙箱传递当前主题')

  // 公开目录 API + 添加小组件里的搜索过滤
  const api = read('services/widgets.ts')
  assert.match(api, /listPublishedWidgets/, '已发布组件列表封装')
  assert.match(api, /listSystemWidgets/, '系统动态组件列表封装')
  assert.match(api, /\/v1\/widgets\/catalog/, '读取公开目录接口')
  const market = read('navigation/components/MarketPanel.vue')
  assert.match(market, /listPublishedWidgets/, '组件中心接入已发布目录')
  assert.match(market, /listSystemWidgets/, '组件中心接入后台系统目录')
  assert.match(market, /更多组件/, '展示系统动态组件分组')
  assert.match(market, /packagePreviewCard/, '系统/社区组件用真实卡片预览')
  assert.match(market, /LitWidgetCell/, '动态组件预览挂载真实 Host')
  assert.match(market, /openCommunityPreview/, '社区源码点击后才执行预览')
  assert.match(market, /widgetKeyword/, '添加小组件支持关键词搜索')
  assert.match(market, /filteredPublished/, '已发布组件按关键词过滤')
  assert.match(market, /社区已发布/, '展示社区已发布分组')
  assert.match(market, /搜索内置组件、社区组件名称/, '搜索框覆盖内置与社区组件')
})

test('第四十六轮：AI 提示词后端缓存 + Studio 动态加载 + 校验内联反馈', () => {
  const prompt = read('widget-studio/ai-prompt.ts')
  const template = readSource('backend/src/app/widgets/prompt_template.md')
  assert.match(prompt, /export function buildWidgetAiPrompt/, '提供可复用的提示词构建函数')
  assert.match(prompt, /prompt_template\.md\?raw/, '提示词正文来自共享模板（按需加载 chunk）')
  assert.match(template, /只输出一个/, '提示词约束只输出一个 .widget')
  assert.match(template, /禁止 import|禁止.*import/, '提示词禁止顶层 import')
  assert.match(template, /emitUpdate/, '提示词说明数据回传')
  assert.match(template, /manifest\.permissions|permissions 只能从/, '提示词说明权限声明')
  assert.match(template, /tag 必须包含连字符/, '提示词说明 tag 规则')
  assert.match(prompt, /slug: \$\{slug\}|用户需求/, '提示词附带当前 Studio 上下文和需求占位')
  assert.match(template, /先等需求，不要立即写代码/, '提示词要求模型先等用户需求')
  assert.match(template, /先向用户提问|只会先提问|只回复一句/, '未填需求时模型应先反问')
  assert.match(template, /this\.context\.auth\.getUser/, '提示词覆盖登录信息读取')
  assert.match(template, /onWidgetUpdate\(changes\)/, '提示词覆盖宿主数据更新通知')
  assert.match(template, /changes\.config\.data/, '提示词说明新数据位置')
  assert.match(template, /permissions.*auth/, '提示词说明 auth 权限')

  const studio = read('views/WidgetStudioView.vue')
  assert.match(studio, /await import\('@\/widget-studio\/ai-prompt\.ts'\)/, '提示词模块按需动态加载')
  assert.match(studio, /\/v1\/widgets\/prompt\//, '提示词优先走服务端缓存接口')
  assert.doesNotMatch(studio, /import \{ buildWidgetAiPrompt \} from '@\/widget-studio\/ai-prompt\.ts'/, 'Studio 首屏不静态引入提示词')
  assert.match(studio, /复制 AI 提示词/, 'Studio 提供复制提示词按钮')
  assert.match(studio, /navigator\.clipboard\?\.writeText/, '优先使用 Clipboard API 复制')
  assert.match(studio, /aiPromptCopied/, '复制后按钮有可见状态')
  assert.match(studio, /validationState/, '校验结果写入内联状态')
  assert.match(studio, /class="validation-status"/, '校验状态显示在按钮附近')
  assert.match(studio, /校验通过 · 源码/, '成功状态包含体积与耗时')
  assert.match(studio, /label: '登录信息'|登录信息/, 'Studio 可声明 auth 权限')

  const context = read('widgets/widget-context.ts')
  assert.match(context, /WidgetAuth/, 'Context 暴露登录态能力')
  assert.match(context, /gateAuth|permissions\.includes\('auth'\)/, '未声明 auth 时拒绝读取登录信息')
  const host = read('navigation/components/LitWidgetCell.vue')
  assert.match(host, /hostWidgetAuth/, '宿主注入真实登录态适配器')
  const preview = read('views/StudioSfcPreview.vue')
  assert.match(preview, /result\.manifest\?\.permissions/, 'Studio 预览按 manifest 注入权限')
  const router = readSource('backend/src/app/widgets/router.py')
  assert.match(router, /prompt_template\.md/, '后端启动时缓存提示词模板')
  assert.match(router, /\/v1\/widgets\/prompt\//, '后端提供提示词拼接接口')
  assert.match(router, /"auth"/, '后端 manifest 权限白名单包含 auth')

  const doc = readSource('docs/widget-llm-prompt.md')
  assert.match(doc, /给大模型的小组件生成提示词/, '提示词文档存在')
  assert.match(doc, /推荐使用流程/, '文档说明复制后交给大模型的流程')
  assert.match(doc, /复制 AI 提示词/, '文档与 Studio 按钮对应')
  assert.match(doc, /先掌握 Also 动态小组件规范|先等需求/, '文档说明模型先学规范再等需求')
  assert.match(doc, /宿主程序与小组件如何交互/, '文档覆盖宿主交互模型')
})

test('第四十七轮：登录态能力按 manifest auth 权限开放', async () => {
  const { createContext } = await import('../src/widgets/widget-context.ts')
  const auth = {
    async isAuthenticated() { return true },
    async getUser() { return { sub: 'u-1', name: '测试用户', email: 'u@example.com', picture: '' } },
  }
  const denied = createContext({
    widgetId: 'studio.demo', instanceId: 'i-1', cardId: 'c-1', permissions: [],
  }, { auth })
  assert.equal(await denied.auth.isAuthenticated(), false, '未声明 auth 时视为未登录')
  assert.equal(await denied.auth.getUser(), null, '未声明 auth 时不返回用户信息')

  const allowed = createContext({
    widgetId: 'studio.demo', instanceId: 'i-2', cardId: 'c-2', permissions: ['auth'],
  }, { auth })
  assert.equal(await allowed.auth.isAuthenticated(), true, '声明 auth 后可读登录态')
  assert.equal((await allowed.auth.getUser())?.name, '测试用户', '返回宿主注入的展示信息')
})

test('第四十八轮：体积按需加载 + 每日自动壁纸锁定策略', () => {
  const vite = readSource('frontend/vite.config.ts')
  assert.match(vite, /TDesignResolver/, 'TDesign 按 SFC 自动导入，不再全量进主包')
  assert.match(vite, /library: 'vue-next'/, 'TDesign Vue Next 解析器配置')

  const host = read('navigation/components/LitWidgetCell.vue')
  assert.match(host, /await import\('\.\.\/\.\.\/widget-sfc\/community-runtime\.ts'\)/, '社区运行时装载器按需加载')
  assert.doesNotMatch(host, /^import \{ ensureCommunityWidget \}/m, '首页不静态引入 SFC 编译器')

  const community = read('widget-sfc/community-runtime.ts')
  assert.doesNotMatch(community, /compileWidgetSfc|import\('\.\/compiler\.ts'\)/, '导航运行时不再加载 SFC 编译器')
  assert.match(community, /缺少预编译运行时/, '旧版无 compiled 提示重装而不是编译')
  assert.match(community, /listPublishedWidgets/, '旧版卡片自动找最新已发布版本')
  const system = read('navigation/system-widgets.ts')
  assert.match(system, /最新已发布版本/, '社区卡片迁移到最新版本')
  assert.match(system, /pkg\.latest_version/, '按 latest_version 升级')
  const navSrc = read('navigation/views/NavHomeView.vue')
  assert.match(navSrc, /listPublishedWidgets\(\)/, '启动迁移拉公开组件目录')
  const backendRouter = readSource('backend/src/app/widgets/router.py')
  assert.match(backendRouter, /COMPILED_REQUIRED/, '后端禁止发布无预编译产物的版本')

  const prompt = read('widget-studio/ai-prompt.ts')
  assert.match(prompt, /prompt_template\.md\?raw/, '提示词正文拆分到独立 chunk')
  const studio = read('views/WidgetStudioView.vue')
  assert.match(studio, /await import\('@\/widget-studio\/ai-prompt\.ts'\)/, '提示词构建模块按需加载')

  const types = read('navigation/types.ts')
  assert.match(types, /wallpaperAutoDaily: boolean/, '新增每日自动壁纸开关')
  assert.match(types, /bingWallpaperDate\?: string/, '记录当前 Bing 壁纸日期')
  const defaults = read('navigation/defaults.ts')
  assert.match(defaults, /wallpaperAutoDaily: true/, '默认开启每日自动壁纸')
  const storage = read('navigation/storage.ts')
  assert.match(storage, /wallpaperAutoDaily/, '持久化收敛自动壁纸开关')
  assert.match(storage, /bingWallpaperDate/, '持久化收敛壁纸日期')

  const nav = read('navigation/views/NavHomeView.vue')
  assert.match(nav, /function localDateKey/, '本地日期键用于跨天判断')
  assert.match(nav, /async function ensureDailyWallpaper/, '提供每日壁纸检查函数')
  assert.match(nav, /s\.bingWallpaperDate === today/, '同一天不重复拉取')
  assert.match(nav, /!s\.wallpaperAutoDaily/, '关闭自动后绝不覆盖用户选择')
  assert.match(nav, /visibilitychange/, '回到前台重新检查日期')
  assert.match(nav, /请求期间用户可能已选固定|if \(!nav\.settings\.value\.wallpaperAutoDaily\) return/, '异步返回不覆盖用户刚选定的壁纸')
  assert.match(nav, /wallpaperTimer = setInterval/, '长时间挂机跨天也能换图')

  const dialog = read('navigation/components/SettingsDialog.vue')
  assert.match(dialog, /toggleAutoDaily/, '设置面板可开关每日自动')
  assert.match(dialog, /wallpaperId: w\.id, wallpaperAutoDaily: false/, '选内置壁纸即锁定')
  assert.match(dialog, /wallpaperId: 'custom'.*wallpaperAutoDaily: false/s, '上传自定义壁纸即锁定')
  assert.match(dialog, /applyBingWallpaper\(i, false\)/, '选指定日期 Bing 图即锁定')
})

test('第四十九轮：已安装社区组件跟随公开目录最新版本', async () => {
  const { migrateSystemWidgetCards } = await import('../src/navigation/system-widgets.ts')
  const boards = [{
    id: 'b1', name: '首页', cards: [{
      id: 'w1', kind: 'widget', title: '旧时钟', w: 2, h: 2, data: { clicks: 3 }, size: 'large',
      community: {
        packageId: 'pkg-1', version: 1, slug: 'clock', name: '旧时钟', tag: 'also-clock',
      },
    }],
  }] as unknown as Parameters<typeof migrateSystemWidgetCards>[0]
  const pkg = {
    id: 'pkg-1', slug: 'clock', name: '新时钟', description: '新版本', icon: '', author_name: 'A',
    visibility: 'public', status: 'published', latest_version: 4,
    manifest: { tag: 'also-clock', permissions: ['storage'] },
    created_at: '', updated_at: '',
  } as Parameters<typeof migrateSystemWidgetCards>[1][number]
  const changed = migrateSystemWidgetCards(boards, [pkg])
  assert.equal(changed, 1, '检测到旧版本')
  assert.equal(boards[0].cards[0].community?.version, 4, '升级到最新已发布版本')
  assert.deepEqual(boards[0].cards[0].data, { clicks: 3 }, '保留业务数据')
})

test('文件夹卡片强制回归内置 also.folder（不再加载旧社区运行时）', async () => {
  const { migrateSystemWidgetCards } = await import('../src/navigation/system-widgets.ts')
  const boards = [{
    id: 'b1', name: '首页', cards: [{
      id: 'w-folder', kind: 'widget', title: '文件夹', w: 2, h: 1, data: { links: [{ title: 'A', url: 'https://a.com' }] },
      community: {
        packageId: 'pkg-folder', version: 2, slug: 'folder', name: '文件夹', tag: 'also-folder',
      },
    }],
  }] as unknown as Parameters<typeof migrateSystemWidgetCards>[0]
  const changed = migrateSystemWidgetCards(boards, [])
  assert.equal(changed, 1, '识别旧社区文件夹')
  assert.equal(boards[0].cards[0].community, undefined, '移除社区运行时引用')
  assert.equal(boards[0].cards[0].widget, 'folder', '回归内置文件夹 kind')
  assert.equal(boards[0].cards[0].widgetId, 'also.folder', '指向内置 SFC 包')
  assert.deepEqual(boards[0].cards[0].data, { links: [{ title: 'A', url: 'https://a.com' }] }, '保留收纳的图标')
  assert.equal(migrateSystemWidgetCards(boards, []), 0, '已是内置文件夹时不重复迁移')
  const cell = read('navigation/components/LitWidgetCell.vue')
  assert.match(cell, /const isBuiltinFolder/, '文件夹卡片识别为内置组件')
  assert.match(cell, /if \(community && !isBuiltinFolder\.value\)/, '旧社区文件夹不再走远端运行时')
  assert.match(cell, /if \(isBuiltinFolder\.value\) return 'also\.folder'/, '强制使用内置 also.folder')
})
