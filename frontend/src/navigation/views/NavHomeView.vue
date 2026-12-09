<script setup lang="ts">
/**
 * 自定义卡片导航首页（纯 Web）——完整模式骨架严格对齐 WeTab 截图：
 *  左侧贴边 52px 分类图标栏（+ 分类菜单 flyout）｜顶部右上角工具簇
 *  ｜中央：大时钟 + 居中搜索框 + 网格画布（图标对齐、可拖拽）
 *  ｜底部居中悬浮药丸 Dock（含垃圾桶）｜右侧滑出组件市场 + 居中弹窗。
 * 浏览模式为默认态；点击右上角「编辑」进入编辑态，点「完成」自动保存。
 * 简洁模式（layout === 'simple'）为用户单独要求的极简布局，仅渲染时钟+搜索+一言。
 */
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DialogPlugin } from 'tdesign-vue-next/es/dialog'
import { MessagePlugin } from 'tdesign-vue-next/es/message'
import NavCanvas from '../components/NavCanvas.vue'
import NavDock from '../components/NavDock.vue'
import TopBar from '../components/TopBar.vue'
import SideBar from '../components/SideBar.vue'
import ContextMenu from '../components/ContextMenu.vue'
import SimpleHome from '../components/SimpleHome.vue'
import PageClock from '../components/PageClock.vue'
import SearchBar from '../components/SearchBar.vue'
import BeianInfo from '@/components/BeianInfo.vue'
// 重弹窗按需异步分包：首屏不加载组件市场/设置/卡片编辑/引导的代码，打开时才拉取对应 chunk（优化加载速度）
const MarketPanel = defineAsyncComponent(() => import('../components/MarketPanel.vue'))
const CardEditorDialog = defineAsyncComponent(() => import('../components/CardEditorDialog.vue'))
const SettingsDialog = defineAsyncComponent(() => import('../components/SettingsDialog.vue'))
const FirstRunDialog = defineAsyncComponent(() => import('../components/FirstRunDialog.vue'))
const SyncConflictDialog = defineAsyncComponent(() => import('../components/SyncConflictDialog.vue'))
const FolderDialog = defineAsyncComponent(() => import('../components/FolderDialog.vue'))
import type { SettingsTab } from '../components/SettingsDialog.vue'
import type { MarketTab } from '../components/MarketPanel.vue'
import { useNavigation } from '../useNavigation.ts'
import { hasStoredState, scopedKey } from '../storage.ts'
import { detectWallpaperTone, type WallpaperTone } from '../wallpaperTone.ts'
import { createLongPress } from '../useLongPress.ts'
import { createNavCloudAdapter } from '../cloudSyncPlaceholder.ts'
import type { NavSyncConflict } from '../cloudSyncPlaceholder.ts'
import { mergeNavStates } from '../syncMerge.ts'
import { stateFingerprint } from '../syncFingerprint.ts'
import { useViewport } from '../useViewport.ts'
import { autoSignIn, displayUser, isAuthenticated, isConfigured, signIn, signOut } from '@/services/auth/logto.ts'
import { buildSearchUrl } from '../search.ts'
import { withUtmSource } from '../metadata.ts'
import { wallpaperDataUrl } from '../defaults.ts'
import { fetchBingWallpaper } from '../bing.ts'
import { listPublishedWidgets, listSystemWidgets, type WidgetPackage } from '@/services/widgets.ts'
import type { CardData, FolderCardData, LinkCardData, NavCard, SearchEngineId } from '../types.ts'

const nav = useNavigation()
const cloud = createNavCloudAdapter()
/** 云端与本机均有改动时的冲突现场：必须用户选择合并/取舍后才继续上传。 */
const syncConflict = ref<NavSyncConflict | null>(null)
const syncConflictOpen = ref(false)
const syncResolving = ref(false)
/** 移动端（≤768px）：侧栏隐藏改分类条、画布转栅格滚动布局（NavCanvas 内部同步感知）。 */
const { isMobile, isTouch } = useViewport()
/** 移动端分类默认只露出首页与当前分类，其余折叠；点「全部分类」再展开。 */
const mobileBoardsExpanded = ref(false)
const mobileHomeBoard = computed(() =>
  nav.state.value.boards.find((b) => b.name === '首页') ?? nav.state.value.boards[0] ?? null,
)
const mobileActiveBoard = computed(() =>
  nav.state.value.boards.find((b) => b.id === nav.state.value.activeBoardId) ?? null,
)
function selectMobileBoard(id: string): void {
  nav.setActiveBoard(id)
  mobileBoardsExpanded.value = false
}
/** 一键整理（苹果风格）：大件前置排序，密集流自动装箱成 mac 桌面布局。 */
function onArrange(): void { nav.arrangeAppleStyle() }
const settingsOpen = ref(false)
const settingsTab = ref<SettingsTab>('wallpaper')
const editorOpen = ref(false)
const marketOpen = ref(false)
/** 组件市场目标：canvas=加到画布，dock=加到底部 Dock（设置里进入时）。 */
const marketTarget = ref<'canvas' | 'dock'>('canvas')
const marketInitialTab = ref<MarketTab>('online')
function openMarket(target: 'canvas' | 'dock' = 'canvas', tab: MarketTab = 'online'): void {
  marketTarget.value = target
  marketInitialTab.value = tab
  marketOpen.value = true
}
const cloudStatus = ref('检查中…')
/** 登录者展示名（昵称/邮箱），侧栏顶部品牌位头像用；空 = 未登录回退 Also Logo。 */
const accountName = ref('')
/** 当前登录者 sub（退出登录时清除其本地作用域用）。 */
const userSub = ref('')
const menu = ref<{ x: number; y: number; cardId: string | null } | null>(null)
/** 首次使用引导：本地（当前作用域）无任何布局数据且云端未恢复时弹出，选择初始模式。 */
const setupOpen = ref(false)
/**
 * 首启待选择标记：首次进入后即便后台维护任务提前落盘默认布局，
 * 刷新/重开仍应继续显示欢迎引导，直到用户明确选择一种模式。
 */
const FIRST_RUN_PENDING_KEY = 'ap-nav-first-run-pending:v1'
function hasPendingFirstRun(): boolean {
  try { return localStorage.getItem(FIRST_RUN_PENDING_KEY) === '1' } catch { return false }
}
function markPendingFirstRun(): void {
  try { localStorage.setItem(FIRST_RUN_PENDING_KEY, '1') } catch { /* 隐私模式：仅影响重开后的引导 */ }
}
function clearPendingFirstRun(): void {
  try { localStorage.removeItem(FIRST_RUN_PENDING_KEY) } catch { /* ignore */ }
}
/** 壁纸明暗（时钟等壁纸上的文字自适应颜色）：light = 亮壁纸 → 深色文字。 */
const wallpaperTone = ref<WallpaperTone>('dark')
/** 双布局：完整模式（WeTab 五区骨架）与简洁模式（纯壁纸极简）。 */
const isSimple = computed(() => nav.settings.value.layout === 'simple')
const editingCard = computed<NavCard | null>(() =>
  nav.cards.value.find((c) => c.id === nav.selectedCardId.value) ?? null,
)
const menuCardValue = computed<NavCard | null>(() => {
  const id = menu.value?.cardId
  return id ? nav.cards.value.find((c) => c.id === id) ?? null : null
})

/**
 * 每日自动壁纸：
 *  - 只在 wallpaperAutoDaily=true 时生效；
 *  - 同一天只拉一次（bingWallpaperDate），跨天或首次进入才换图；
 *  - 用户选择内置渐变 / 指定某天 Bing 图 / 上传自定义后，设置层已把 auto 置 false。
 */
let wallpaperTimer: ReturnType<typeof setInterval> | null = null
let wallpaperFetching = false
function localDateKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
async function ensureDailyWallpaper(force = false): Promise<void> {
  const s = nav.settings.value
  if (!s.wallpaperAutoDaily || wallpaperFetching) return
  const today = localDateKey()
  if (!force && s.wallpaperId === 'bing' && s.bingWallpaper && s.bingWallpaperDate === today) return
  wallpaperFetching = true
  try {
    const bing = await fetchBingWallpaper()
    // 请求期间用户可能已选固定/自定义壁纸：以最新的 auto 开关为准，绝不覆盖
    if (!nav.settings.value.wallpaperAutoDaily) return
    nav.updateSettings({
      wallpaperId: 'bing',
      bingWallpaper: bing.url,
      bingWallpaperDate: today,
      wallpaperAutoDaily: true,
    })
  } catch (e) {
    // 失败保留当前图（内置渐变兜底），下次启动/跨天再试
    console.warn('[nav-wallpaper] Bing 每日壁纸拉取失败，保留当前壁纸:', e)
  } finally {
    wallpaperFetching = false
  }
}
function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') void ensureDailyWallpaper()
}

onMounted(async () => {
  window.addEventListener('also-folder-open', onFolderOpenEvent)
  cloudStatus.value = await cloud.describe()
  // 自动登录：账户中心（Logto）会话仍有效则免密续登；无会话静默保持未登录
  void autoSignIn()
  // 千人千面：登录者切到专属本地存储作用域（同一浏览器不同账号布局互不干扰）
  const user = await displayUser()
  if (user) {
    accountName.value = user.name || user.email || ''
    userSub.value = user.sub
    nav.setUserScope(user.sub)
    cloudStatus.value = `已登录（${user.email || user.sub.slice(0, 8)}）· 云端同步已开启`
  }
  // 云端同步：本地（当前作用域）无数据（新设备首次进入）时从 tool_configs 恢复，随后双向静默同步
  const scopeEmpty = !hasStoredState(undefined, nav.currentScopeKey())
  if (scopeEmpty || hasPendingFirstRun()) markPendingFirstRun()
  const restoredFromCloud = await syncOnBoot()
  if (restoredFromCloud) clearPendingFirstRun()
  // 首次使用引导：本地无数据且云端也没有恢复 → 弹出初始模式选择；
  // 待选择标记跨刷新保留，避免后台维护任务提前落盘默认布局后引导消失。
  if (hasPendingFirstRun()) {
    setupOpen.value = true
  }
  // 组件分层迁移：时钟/下班/天气保留内置，其余历史组件切换为后台系统包引用
  void migrateLegacySystemWidgets()
  // 定时同步：每 30 秒对比 revision，云端更新就以最新版本覆盖本地（跨设备维护布局）
  syncTimer = setInterval(() => { void syncFromCloud() }, SYNC_INTERVAL_MS)
  // 图标修复：缺 favicon 的卡片/Dock 后台探测并持久化（维护期落定，不再渲染时碰运气）
  void nav.repairMissingFavicons()
  // 壁纸默认 Bing：开启了「每天自动更新」才自动拉当日图；固定/自定义壁纸绝不覆盖。
  // 同一天已有图不重复请求（bingWallpaperDate 记录日期），跨天/首次进入自动换。
  void ensureDailyWallpaper()
  // 跨天/长时间挂机也能换图：每 30 分钟检查一次日期，回到前台时再查一次
  wallpaperTimer = setInterval(() => { void ensureDailyWallpaper() }, 30 * 60_000)
  document.addEventListener('visibilitychange', onVisibilityChange)
  // 进入程序自动聚焦搜索（设置-常规）；移动端不自动聚焦（避免弹出键盘遮挡页面）
  if (nav.settings.value.autoFocusSearch && !isTouch.value) {
    setTimeout(() => {
      (document.querySelector('.nav-hero-search input') as HTMLInputElement | null)?.focus()
    }, 300)
  }
})

/** 历史内置组件迁移 + 社区组件升级到最新预编译版本。 */
async function migrateLegacySystemWidgets(): Promise<void> {
  let packages: Awaited<ReturnType<typeof listSystemWidgets>> = []
  try {
    // 系统目录给内置组件迁移；公开目录让已安装社区组件跟到最新已发布版本，
    // 确保 runtime 接口返回发布时预编译的函数体，而不是旧版源码。
    const [systemPackages, publishedPackages] = await Promise.all([
      listSystemWidgets(),
      listPublishedWidgets(),
    ])
    packages = [...systemPackages, ...publishedPackages]
  } catch (error) {
    // 目录接口失败时仍执行本地内置组件归一（尤其是高频文件夹），不阻塞启动。
    console.warn('[widget-system] 系统组件目录加载失败，历史卡片暂按内置实现渲染', error)
  }
  const moved = nav.migrateSystemWidgets(packages)
  if (moved) console.info(`[widget-system] ${moved} 张组件卡片已同步到最新后台动态组件版本`)
}

/**
 * 侧栏账号按钮：未登录 → 走登录入口（静默探测账户中心会话，无会话回退交互登录页）；
 * 已登录 → 提示当前账号；未配置登录服务 → 可操作提示。
 */
async function onAccount(): Promise<void> {
  if (!isConfigured()) {
    MessagePlugin.warning('未配置账户中心登录，当前为本地模式')
    return
  }
  if (!(await isAuthenticated())) {
    try {
      await signIn()
    } catch {
      MessagePlugin.error('登录跳转失败，请稍后重试')
    }
    return
  }
  const user = await displayUser()
  if (user) {
    accountName.value = user.name || user.email || ''
    userSub.value = user.sub
    // 兜底：已登录但作用域尚未绑定（如登录态恢复晚于挂载）时补切
    nav.setUserScope(user.sub)
  }
  cloudStatus.value = `已登录（${user?.email || user?.sub?.slice(0, 8) || ''}）· 云端同步已开启`
  MessagePlugin.success(user?.email ? `已登录：${user.email}` : '已登录，云端同步开启中')
}

/**
 * 退出登录：只登出本系统，不动账户中心（Logto）统一会话——其它 app 的登录不受影响。
 *  - 清除该用户作用域的本地数据（云端 tool_configs 保留）→ 下次登录本地为空，
 *    自动从云端恢复其配置与布局；
 *  - 切回匿名作用域并重置为默认布局（退出后看到默认布局配置）。
 */
async function onSignOut(): Promise<void> {
  if (!isConfigured() || !(await isAuthenticated())) return
  if (userSub.value) localStorage.removeItem(scopedKey(userSub.value))
  userSub.value = ''
  accountName.value = ''
  nav.setUserScope(null)
  nav.resetAll() // 退出后使用默认布局配置
  settingsOpen.value = false
  cloudStatus.value = '未登录（本地模式）'
  try {
    // 清本地 token 并回跳本站；不经过 Logto end-session，统一会话与其它 app 均不受影响
    await signOut()
  } catch {
    MessagePlugin.warning('已退出登录（本地），清理账户中心会话失败可忽略')
  }
}
onBeforeUnmount(() => {
  nav.dispose()
  window.removeEventListener('also-folder-open', onFolderOpenEvent)
  if (pushTimer) clearTimeout(pushTimer)
  if (syncTimer) clearInterval(syncTimer)
  if (wallpaperTimer) clearInterval(wallpaperTimer)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})

/**
 * 云端同步（tool_configs /v1/configs/nav_home/state）：
 *  - 启动：本地无数据（新设备/清缓存/退出登录）先从云端恢复；本地有数据则走同一套版本比较；
 *  - 变更：state 深度变更后 5 秒无新操作自动 PUT（CAS 冲突取 actual 重试）；
 *  - 定时：每 30 秒拉取云端配置，按后端 revision 比较，云端版本更高就以云端为准覆盖本地；
 *  - 未登录/失败静默降级为纯本地模式，只更新状态文案，不弹错误。
 */
async function syncOnBoot(): Promise<boolean> {
  try {
    if (!(await cloud.available())) return false
    const localEmpty = !localStorage.getItem(nav.currentScopeKey())
    if (localEmpty) {
      const pulled = await cloud.pull()
      if (pulled.ok && pulled.payload) {
        lastPushedAt = Date.now() // 抑制恢复写回触发的推送
        cloud.acknowledge(pulled.revision ?? 0)
        nav.applyRemoteState(pulled.payload) // 保留云端 syncVersion/savedAt，不自增
        await cloud.markSynced(pulled.payload, pulled.revision ?? 0) // 恢复内容登记为同步基线
        cloudStatus.value = `已从云端恢复布局（v${pulled.revision ?? 0}）`
        return true
      }
      if (!pulled.ok) {
        // 恢复失败可见化：CORS 拦截 / 后端不可达时用户能立刻看到原因（此前完全静默）
        cloudStatus.value = `云端恢复失败：${pulled.message}`
        console.warn('[nav-sync] boot pull failed:', pulled.message)
      }
      return false // 云端也无数据：保留本地默认，等用户操作后再推送
    }
    // 本地已有数据：绝不在启动时盲目推送（旧设备会把过期布局覆盖到云端），
    // 统一走版本比较，由 revision 决定谁是最新的。
    await syncFromCloud()
    return false
  } catch (e) {
    cloudStatus.value = '云端同步不可用（网络/跨域被拦截），当前仅本地存储'
    console.warn('[nav-sync] boot sync failed:', e)
    return false
  }
}

let pushTimer: ReturnType<typeof setTimeout> | null = null
let pushing = false
let lastPushedAt = 0
/** 定时同步间隔：30 秒；与后端 revision 对比，以最新版本为准。 */
const SYNC_INTERVAL_MS = 30_000
let syncTimer: ReturnType<typeof setInterval> | null = null
let syncing = false

function scheduleCloudPush(): void {
  if (pushTimer) clearTimeout(pushTimer)
  // 用户无操作 5 秒后自动推送（每次变更重置计时，连续编辑只推最终状态）
  pushTimer = setTimeout(() => { void pushToCloud() }, 5000)
}

function showSyncConflict(conflict: NavSyncConflict): void {
  syncConflict.value = conflict
  syncConflictOpen.value = true
  cloudStatus.value = `检测到云端配置更新（本机 v${conflict.localVersion} / 云端 v${conflict.remoteVersion}），请选择合并或取舍`
}

type PushGate = 'ok' | 'remote-only' | 'conflict' | 'fail'

async function pushToCloud(): Promise<PushGate> {
  if (pushTimer) { clearTimeout(pushTimer); pushTimer = null }
  if (pushing) return 'fail'
  if (!(await cloud.available())) {
    cloudStatus.value = '未登录 · 仅本地存储'
    return 'fail'
  }
  pushing = true
  try {
    const result = await cloud.push(nav.state.value)
    if (result.ok) {
      lastPushedAt = Date.now()
      if (result.remoteOnly) {
        // 本机无改动、云端更新：交给 syncFromCloud 拉取应用
        cloudStatus.value = '云端有新版本，准备同步到本机'
        return 'remote-only'
      }
      if (result.skipped) {
        // 内容与云端一致：不发真实 PUT，云端 revision 不变
        cloudStatus.value = '已登录 · 云端内容已是最新'
        return 'ok'
      }
      cloudStatus.value = `已登录 · 云端已同步${result.revision ? `（v${result.revision}）` : ''}`
      return 'ok'
    }
    if (result.conflict) {
      // 关键：不再用 409 的 actual 自动重试覆盖，必须由用户决定
      lastPushedAt = Date.now()
      showSyncConflict(result.conflict)
      return 'conflict'
    }
    // 推送失败可见化：不再静默吞错（此前跨域被拦/后端异常时用户毫无感知）
    cloudStatus.value = `云端同步失败：${result.message}`
    console.warn('[nav-sync] push failed:', result.message)
    return 'fail'
  } catch (e) {
    cloudStatus.value = '云端同步失败（网络/跨域被拦截），布局仅保存在本地'
    console.warn('[nav-sync] push error:', e)
    return 'fail'
  } finally {
    pushing = false
  }
}

/**
 * 定时/启动同步：先走 push 的「拉云端 + 基线比较」闸门——
 *  - 本机有改动、云端也变了 → push 返回冲突并弹合并提示，直接停止；
 *  - 本机有改动、云端没变 → 上传完成；
 *  - 本机没改动、云端更新 → 拉取并应用远端；
 *  - 双方都没变 → 跳过。
 * 只有确认本机没有未同步改动后，才会应用远端，绝不静默覆盖本地编辑。
 */
async function syncFromCloud(notify = false): Promise<void> {
  if (syncing) return
  if (!(await cloud.available())) return
  syncing = true
  try {
    const gate = await pushToCloud()
    if (gate === 'conflict' || gate === 'fail') return

    const pulled = await cloud.pull()
    if (!pulled.ok) {
      cloudStatus.value = `云端同步失败：${pulled.message}`
      return
    }
    if (!pulled.payload) return // 云端暂无数据，保持本地
    const remote = pulled.payload
    const remoteRevision = pulled.revision ?? 0
    const local = nav.state.value

    if (stateFingerprint(local) === stateFingerprint(remote)) {
      cloud.acknowledge(remoteRevision)
      await cloud.markSynced(remote, remoteRevision)
      if (notify) cloudStatus.value = `云端已是最新（v${remoteRevision}）`
      return
    }

    // 闸门已放行：本机没有未同步改动，可安全采用云端；保留本设备分类
    lastPushedAt = Date.now()
    const payload = { ...remote, activeBoardId: local.activeBoardId }
    nav.applyRemoteState(payload)
    cloud.acknowledge(remoteRevision)
    await cloud.markSynced(payload, remoteRevision)
    cloudStatus.value = `已同步云端最新布局（v${cloud.revision()}）`
    if (notify) MessagePlugin.info('已同步云端最新布局')
  } catch (e) {
    cloudStatus.value = '云端同步失败（网络/跨域被拦截），布局仅保存在本地'
    console.warn('[nav-sync] poll failed:', e)
  } finally {
    syncing = false
  }
}
/**
 * 冲突处理：合并 / 用云端 / 保留本机。只有「用云端」不需要再上传；
 * 其余两种先把最终状态写入本地，再用刚拉到的云端 revision 做 CAS 提交。
 */
async function onSyncResolve(action: 'merge' | 'local' | 'remote'): Promise<void> {
  const conflict = syncConflict.value
  if (!conflict || syncResolving.value) return
  syncResolving.value = true
  lastPushedAt = Date.now()
  const currentBoardId = nav.state.value.activeBoardId
  try {
    if (action === 'remote') {
      const applied = { ...conflict.remote, activeBoardId: currentBoardId }
      nav.applyRemoteState(applied)
      cloud.acknowledge(conflict.remoteRevision)
      await cloud.markSynced(applied, conflict.remoteRevision)
      syncConflictOpen.value = false
      syncConflict.value = null
      cloudStatus.value = `已使用云端配置（v${conflict.remoteRevision}）`
      MessagePlugin.success('已使用云端配置')
      return
    }

    const next = action === 'merge'
      ? mergeNavStates(conflict.local, conflict.remote)
      : {
          ...conflict.local,
          syncVersion: Math.max(conflict.localVersion, conflict.remoteVersion) + 1,
          savedAt: Date.now(),
        }
    next.activeBoardId = currentBoardId
    nav.applyRemoteState(next)
    const committed = await cloud.commit(next, conflict.remoteRevision)
    if (!committed.ok) {
      if (committed.conflict) {
        syncConflict.value = committed.conflict
        cloudStatus.value = '云端又发生变化，请重新确认合并方案'
      } else {
        syncConflictOpen.value = false
        syncConflict.value = null
        cloudStatus.value = `合并结果上传失败：${committed.message}`
        MessagePlugin.error(committed.message)
      }
      return
    }
    lastPushedAt = Date.now()
    cloud.acknowledge(committed.revision ?? conflict.remoteRevision)
    await cloud.markSynced(next, committed.revision ?? conflict.remoteRevision)
    syncConflictOpen.value = false
    syncConflict.value = null
    cloudStatus.value = `已${action === 'merge' ? '合并并' : ''}上传到云端（v${committed.revision ?? conflict.remoteRevision}）`
    MessagePlugin.success(action === 'merge' ? '已合并双方配置并上传' : '已保留本机配置并覆盖云端')
  } catch (e) {
    cloudStatus.value = '处理配置冲突失败，请稍后重试'
    console.warn('[nav-sync] resolve conflict failed:', e)
    MessagePlugin.error('处理配置冲突失败，请稍后重试')
  } finally {
    syncResolving.value = false
  }
}

function onSyncConflictCancel(): void {
  syncConflictOpen.value = false
  cloudStatus.value = '存在未合并的云端更新，已保留本机；修改配置时会再次提示'
}

watch(nav.state, () => {
  if (Date.now() - lastPushedAt < 800) return // 刚恢复/刚推送完的回写不重复推
  scheduleCloudPush()
}, { deep: true })

function openSettings(tab: SettingsTab = 'general'): void {
  settingsTab.value = tab
  settingsOpen.value = true
}

/** 右键菜单：卡片与空白处共用一个浮层，位置由鼠标决定。 */
function onContext(event: MouseEvent, card: NavCard | null): void {
  event.preventDefault()
  menu.value = { x: event.clientX, y: event.clientY, cardId: card?.id ?? null }
}

/**
 * 全页拦截浏览器默认右键菜单（用户要求：改用本系统的菜单）：
 *  - 卡片/画布区域已 emit 自定义菜单并 preventDefault（defaultPrevented 直接放行）；
 *  - 输入框/文本域保留浏览器原生菜单（复制/粘贴）；
 *  - 弹窗（设置/卡片编辑/组件市场）打开时不拦截；
 *  - 其余区域一律打开系统的全局菜单。
 */
function onPageContextMenu(e: MouseEvent): void {
  if (e.defaultPrevented) return
  if (settingsOpen.value || editorOpen.value || marketOpen.value) return
  const target = e.target as HTMLElement | null
  if (target?.closest('input, textarea, select, [contenteditable]')) return
  // 左侧栏区域（栏体/分类菜单/创建面板/小菜单）有自己的交互约定，不弹全局菜单
  if (target?.closest('.wt-rail, .wt-flyout, .rail-board-panel, .rail-ctx')) return
  e.preventDefault()
  onContext(e, null)
}

// ---- mac 弹窗最小化：父级收起并在左下角显示还原胶囊 ----
const minimized = ref<'settings' | 'editor' | 'market' | null>(null)
const MINIMIZED_LABEL: Record<string, string> = {
  settings: '设置',
  editor: '编辑卡片',
  market: '组件市场',
}
function minimizeDialog(which: 'settings' | 'editor' | 'market'): void {
  if (which === 'settings') settingsOpen.value = false
  if (which === 'editor') editorOpen.value = false
  if (which === 'market') marketOpen.value = false
  minimized.value = which
}
function restoreMinimized(): void {
  const which = minimized.value
  if (which === 'settings') { settingsTab.value = settingsTab.value || 'general'; settingsOpen.value = true }
  if (which === 'editor') editorOpen.value = true
  if (which === 'market') marketOpen.value = true
  minimized.value = null
}

/** Dock 可用时最小化图标停靠 Dock 右侧；简洁模式/关闭 Dock 时保留左下角还原胶囊兜底。 */
const showRestorePill = computed(() => {
  if (!minimized.value) return false
  const s = nav.settings.value
  return isSimple.value || s.dockMode === 'off' || !s.bottomDockEnabled
})
const minimizedLabel = computed(() => minimized.value ? MINIMIZED_LABEL[minimized.value] : '')

/**
 * 页面级长按兜底（用户要求：整页任意空白处长按都弹全局菜单）：
 *  - 画布/侧栏/Dock/flyout/小菜单/市场面板等区域有自己的长按或菜单逻辑，交给它们处理；
 *  - 按钮、输入框等交互控件不弹菜单；
 *  - 打开的弹窗（t-dialog）之上不弹菜单。
 * 时钟旁、搜索框周围等其余空白处由这里接管，弹出全局菜单。
 */
const pageLongPress = createLongPress((x, y) => {
  onContext(new MouseEvent('contextmenu', { clientX: x, clientY: y }), null)
})
function onPagePressStart(e: PointerEvent): void {
  const target = e.target as HTMLElement | null
  if (!target) return
  if (settingsOpen.value || editorOpen.value) return
  if (target.closest(
    '.nav-canvas, .wt-rail, .wt-dock, .wt-flyout, .rail-board-panel, .rail-ctx, .wt-context, .market-root',
  )) return
  if (target.closest('button, a, input, textarea, select, [contenteditable]')) return
  pageLongPress.start(e)
}

/**
 * 鼠标滚轮翻页切换分类（对齐 TabPlus / WeTab 桌面切换）：
 *  - 往下滚 = 下一个分类，往上滚 = 上一个分类；
 *  - 「页面首尾循环滚动」开启时滚到最后再往下回到第一个；
 *  - 弹窗打开时不响应（设置/编辑卡片/组件市场内容需要滚动）。
 */
let wheelLockAt = 0
function onPageWheel(e: WheelEvent): void {
  if (isSimple.value) return
  if (settingsOpen.value || editorOpen.value || marketOpen.value) return
  // 侧栏/分类菜单/创建面板内部滚动（选分类图标）不触发翻页：事件只滚自己的列表
  const target = e.target as HTMLElement | null
  if (target?.closest('.wt-rail, .wt-flyout, .rail-board-panel')) return
  if (Math.abs(e.deltaY) < 24) return
  const now = Date.now()
  if (now - wheelLockAt < 650) return
  wheelLockAt = now
  const boards = nav.state.value.boards
  if (boards.length <= 1) return
  const idx = boards.findIndex((b) => b.id === nav.state.value.activeBoardId)
  const dir = e.deltaY > 0 ? 1 : -1
  let next = idx + dir
  if (next < 0) next = nav.settings.value.loopScroll ? boards.length - 1 : 0
  if (next >= boards.length) next = nav.settings.value.loopScroll ? 0 : boards.length - 1
  if (next !== idx) nav.setActiveBoard(boards[next].id)
}

function menuCard(): NavCard | null {
  return menuCardValue.value
}

function onMenuEdit(): void {
  const card = menuCard()
  if (!card) return
  if (!nav.editing.value) nav.enterEdit()
  nav.selectedCardId.value = card.id
  editorOpen.value = true
}

function onMenuDuplicate(): void {
  const card = menuCard()
  if (!card) return
  nav.duplicateCard(card.id)
  MessagePlugin.success('卡片已复制')
}

function onMenuRemove(): void {
  const card = menuCard()
  if (card) onRemoveCard(card.id)
}

/** 加入 Dock 后立刻落盘：addDockLink 走 250ms 防抖，快速刷新会丢，这里强制 persist。 */
function addDockLinkNow(link: { title: string; url: string; favicon?: string }): void {
  if (!/^https?:\/\//i.test(link.url)) return
  if (nav.settings.value.dockLinks.some((l) => l.url === link.url)) {
    MessagePlugin.info('该网址已在 Dock 中')
    return
  }
  nav.addDockLink(link)
  nav.persist()
  MessagePlugin.success('已加入底部 Dock，拖到垃圾桶可移除')
}

function addCardToDock(card: NavCard | null): void {
  if (!card || card.kind !== 'link') return
  const data = (card.data ?? {}) as LinkCardData
  if (!data.url) return
  addDockLinkNow({ title: card.title, url: data.url, favicon: data.favicon })
}

function onMenuAddDock(): void { addCardToDock(menuCard()) }
function onDropToDock(id: string): void {
  addCardToDock(nav.cards.value.find((c) => c.id === id) ?? null)
}
/** Dock 图标拖回画布：新建对应链接卡片。 */
function onDockDrop(link: { url: string; title?: string; favicon?: string }): void {
  nav.addLinkCard(link)
  MessagePlugin.success('已从 Dock 添加到画布')
}
function onMenuAddLink(): void { nav.enterEdit() }
function onMenuAddWidget(): void { nav.enterEdit() }
function onMenuWallpaper(): void { openSettings('wallpaper') }
function onMenuToggleEdit(): void { nav.toggleEdit() }
/** 新建文件夹：直接向画布追加 folder 组件卡片（密集流自动装箱）。 */
function onMenuAddFolder(): void {
  nav.addWidgetCard('folder')
  MessagePlugin.success('文件夹已添加，双击卡片可编辑内容')
}

/** 拖拽图标到文件夹卡片上松手 = 收纳进文件夹（归纳整理）。 */
function onMoveIntoFolder(sourceId: string, folderId: string): void {
  if (nav.moveCardIntoFolder(sourceId, folderId)) {
    MessagePlugin.success('已收入文件夹')
  }
}

/** 文件夹里的图标拖回画布 = 放出文件夹（新建链接卡片并从文件夹移除）。 */
function onFolderItemOut(payload: { folderId: string; url: string; title?: string; favicon?: string }): void {
  if (nav.moveLinkOutOfFolder(payload.folderId, payload)) {
    MessagePlugin.success('已放回画布')
  }
}

// ---- iPhone 风格文件夹弹层：点击文件夹卡片打开，图标可拖出到画布 ----
const openFolderId = ref<string | null>(null)
const openFolderCard = computed<NavCard | null>(() => {
  if (!openFolderId.value) return null
  for (const b of nav.state.value.boards) {
    const card = b.cards.find((c) => c.id === openFolderId.value)
    if (card?.kind === 'widget' && (card.widget === 'folder' || card.widgetId === 'also.folder')) return card
  }
  return null
})
const openFolderLinks = computed<FolderCardData['links']>(() => {
  const data = openFolderCard.value?.data as FolderCardData | undefined
  return data?.links ?? []
})
function onFolderOpenEvent(e: Event): void {
  const cardId = (e as CustomEvent<{ cardId?: unknown }>).detail?.cardId
  if (typeof cardId !== 'string') return
  // 再次点击同一文件夹 = 收起，符合 iPhone 文件夹的开关手感。
  openFolderId.value = openFolderId.value === cardId ? null : cardId
}
function onFolderOpenLink(url: string): void {
  openFolderId.value = null
  openExternal(withUtmSource(url))
}

/** 组件市场「已添加」判断：全部画布的链接 URL + Dock 链接。 */
const existingUrls = computed<string[]>(() => {
  const urls = new Set<string>()
  for (const b of nav.state.value.boards) {
    for (const c of b.cards) {
      if (c.kind === 'link') {
        const u = (c.data as LinkCardData | undefined)?.url
        if (u) urls.add(u)
      }
    }
  }
  for (const l of nav.settings.value.dockLinks) urls.add(l.url)
  return [...urls]
})

/** 手动添加「选择标签」候选：全部画布分类名。 */
const boardTags = computed<string[]>(() => nav.state.value.boards.map((b) => b.name))
/** 下载当前壁纸：自定义壁纸直接下载 dataURL，内置渐变壁纸重绘 PNG。 */
async function onMenuDownloadWallpaper(): Promise<void> {
  const s = nav.settings.value
  try {
    const url = await wallpaperDataUrl(s.wallpaperId, s.customWallpaper, s.bingWallpaper)
    const a = document.createElement('a')
    a.href = url
    a.download = `wallpaper-${s.wallpaperId}.png`
    a.click()
    MessagePlugin.success('壁纸已下载')
  } catch {
    MessagePlugin.error('当前壁纸不支持下载')
  }
}

function openCard(card: NavCard): void {
  if (card.kind !== 'link') return
  const url = (card.data as LinkCardData | undefined)?.url
  if (!url) return
  // 标签新页面打开（设置-常规）：默认新标签，关闭后当前页跳转；跳转统一带来源参数
  const target = withUtmSource(url)
  if (nav.settings.value.openLinkNewTab) window.open(target, '_blank', 'noopener,noreferrer')
  else window.location.href = target
}

function onUpdateData(id: string, data: CardData): void {
  nav.updateCardData(id, data)
}

function onEditorSave(id: string, patch: Partial<NavCard>): void {
  nav.updateCard(id, patch)
  MessagePlugin.success('卡片已更新')
}

function onExport(): void {
  nav.downloadBackup()
  MessagePlugin.success('备份文件已下载')
}

function onImport(text: string): void {
  if (nav.restoreBackup(text)) {
    settingsOpen.value = false
    MessagePlugin.success('导入成功，布局已恢复')
  } else {
    MessagePlugin.error(nav.saveError.value || '导入失败')
  }
}

/** 恢复默认 / 切换极简都会整体覆盖布局并落盘，必须先二次确认，防止误点丢失数据。 */
function onReset(mode: 'default' | 'empty' = 'default'): void {
  const isDefault = mode === 'default'
  const dlg = DialogPlugin.confirm({
    header: isDefault ? '确认恢复默认布局？' : '确认切换极简单模式？',
    body: isDefault
      ? '这会清空你当前的分类、网址卡片、小组件和设置，恢复为系统默认布局。操作不可撤销，也没有自动恢复；建议先点「导出备份」保存当前布局。确定继续吗？'
      : '这会清空当前布局并切换为极简单模式，原有分类、卡片和设置都会被覆盖，操作不可撤销。建议先导出备份。确定继续吗？',
    confirmBtn: { theme: 'danger', content: '确认清空并继续' },
    cancelBtn: '取消',
    onConfirm: () => {
      nav.initLayout(mode)
      settingsOpen.value = false
      MessagePlugin.success(isDefault ? '已恢复默认布局' : '已切换为极简单模式，进入编辑即可添加图标')
      dlg.hide()
    },
  })
}

/** 首次使用引导选择：极简 / 默认，落盘当前作用域后不再弹出。 */
function onChooseSetup(mode: 'empty' | 'default'): void {
  clearPendingFirstRun()
  nav.initLayout(mode)
  setupOpen.value = false
  MessagePlugin.success(mode === 'empty' ? '已启用极简单模式，点击右上角「编辑」添加图标' : '已加载默认分类与常用网址，可自由自定义')
}

// 壁纸明暗检测：壁纸样式或蒙层变化时重新采样，时钟等壁纸文字跟随切换深浅色
watch(
  () => `${nav.backgroundStyle.value.background}|${nav.settings.value.overlay}`,
  async (key) => {
    const sep = key.lastIndexOf('|')
    const tone = await detectWallpaperTone(key.slice(0, sep), Number(key.slice(sep + 1)) || 0)
    wallpaperTone.value = tone
  },
  { immediate: true },
)

function findCardById(id: string): NavCard | null {
  for (const b of nav.state.value.boards) {
    const card = b.cards.find((c) => c.id === id)
    if (card) return card
  }
  return null
}

function onRemoveCard(id: string): void {
  const card = findCardById(id)
  const isFolder = card?.kind === 'widget' && (card.widget === 'folder' || card.widgetId === 'also.folder')
  const links = isFolder ? ((card?.data as FolderCardData | undefined)?.links ?? []) : []
  if (!isFolder || links.length === 0) {
    nav.removeCard(id)
    MessagePlugin.success(isFolder ? '空文件夹已删除' : '卡片已删除')
    return
  }
  const dlg = DialogPlugin.confirm({
    header: '删除这个文件夹？',
    body: `文件夹里还收纳了 ${links.length} 个图标。删除文件夹后，这些图标会全部一起删除，且无法恢复。`,
    confirmBtn: { theme: 'danger', content: '删除文件夹和全部图标' },
    cancelBtn: '取消',
    onConfirm: () => {
      nav.removeCard(id)
      MessagePlugin.success(`文件夹及 ${links.length} 个图标已删除`)
      dlg.hide()
    },
  })
}

function onAddLink(payload: {
  url: string; title?: string; favicon?: string; group?: string
  desc?: string; textIcon?: string; iconBg?: string
  target?: 'canvas' | 'dock'
}): void {
  if (payload.target === 'dock') {
    addDockLinkNow({ title: payload.title || payload.url, url: payload.url, favicon: payload.favicon })
    return
  }
  nav.addLinkCard(payload)
  MessagePlugin.success('网址卡片已添加')
}

/** 设置 → Dock 应用管理：关掉设置，直接在组件中心里选网站或手工添加。 */
function onAddDockFromMarket(): void {
  settingsOpen.value = false
  openMarket('dock', 'online')
}

function onAddWidget(kind: import('../types.ts').WidgetKind): void {
  nav.addWidgetCard(kind)
  MessagePlugin.success('组件已添加')
}

/** 添加社区组件：卡片只登记 packageId/version/配置，源码在画布渲染时从后端加载。 */
async function onInstallWidget(pkg: WidgetPackage): Promise<void> {
  if (pkg.latest_version <= 0) {
    MessagePlugin.error('该组件还没有已发布版本')
    return
  }
  try {
    const size = pkg.manifest?.defaultSize ?? 'medium'
    nav.addCommunityWidget({
      packageId: pkg.id,
      version: pkg.latest_version,
      slug: pkg.slug,
      name: pkg.name,
      tag: pkg.manifest?.tag || `also-${pkg.slug}`,
      description: pkg.description,
      author: pkg.author_name,
      permissions: pkg.manifest?.permissions ?? [],
    }, size)
    marketOpen.value = false
    MessagePlugin.success(`已添加「${pkg.name}」，正在从后台加载组件源码`)
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '组件添加失败')
  }
}

function onAddBoard(name: string, icon?: string): void {
  const id = nav.addBoard(name, icon)
  const created = nav.state.value.boards.find((b) => b.id === id)
  MessagePlugin.success(`分类「${created?.name ?? name}」已创建`)
}

function onRemoveBoard(id: string): void {
  nav.removeBoard(id)
  MessagePlugin.success('面板已删除')
}

/** 顶部搜索与 Dock 跳转都只开新标签页，不修改当前画布状态。 */
function openExternal(url: string): void {
  if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener,noreferrer')
}

function onSearch(query: string): void {
  const url = buildSearchUrl(nav.settings.value.searchEngine, query)
  if (url) openExternal(url)
}

function onEngine(id: SearchEngineId): void {
  nav.updateSettings({ searchEngine: id })
}

/** 画布滚轮滚完本分类所有页后仍同向滚动 → 切到相邻分类（-1 上一个 / +1 下一个）。
 * 已是首个/末个分类则不动（不循环）。 */
function onPageOverflow(dir: 1 | -1): void {
  const boards = nav.state.value.boards
  const idx = boards.findIndex((b) => b.id === nav.state.value.activeBoardId)
  const neighbor = boards[idx + dir]
  if (neighbor) nav.setActiveBoard(neighbor.id)
}
</script>

<template>
  <div
    class="nav-page"
    :class="{
      'nav-page--dark': nav.effectiveMode.value === 'dark',
      'nav-page--rail-right': nav.settings.value.sidebarPosition === 'right',
      'nav-page--rail-autohide': nav.settings.value.sidebarAutoHide && nav.settings.value.sidebarExpanded,
      'nav-page--mobile': isMobile,
      'nav-page--first-run': setupOpen,
    }"
    :style="{
      '--app-icon-size': `${nav.settings.value.iconSize}px`,
      '--nav-row-height': isMobile ? '64px' : '80px',
      '--widget-label-band': `max(0px, calc(${isMobile ? '64px' : '80px'} - ${nav.settings.value.iconSize}px))`,
      '--desk-gap': `${nav.settings.value.deskGap}px`,
      '--desk-margin': `${nav.settings.value.deskMargin}px`,
      '--icon-font-color': nav.settings.value.iconFontColor || undefined,
      '--icon-bg-color': nav.settings.value.iconBgEnabled ? (nav.settings.value.iconBgColor || undefined) : undefined,
      '--icon-radius': nav.settings.value.iconRadius ? `${nav.settings.value.iconRadius}px` : undefined,
      '--dock-side-bg': nav.settings.value.dockSideBg || undefined,
      // 时钟等壁纸文字自适应颜色：亮壁纸 → 深色字 + 白色光晕；暗壁纸 → 白字 + 暗影（PageClock 默认）
      '--page-ink': wallpaperTone === 'light' ? '#1f2937' : undefined,
      '--page-ink-2': wallpaperTone === 'light' ? 'rgba(31, 41, 55, 0.78)' : undefined,
      '--page-ink-shadow': wallpaperTone === 'light' ? '0 1px 8px rgba(255, 255, 255, 0.5)' : undefined,
    }"
    @pointerdown="onPagePressStart"
    @pointermove="pageLongPress.move"
    @pointerup="pageLongPress.cancel"
    @pointerleave="pageLongPress.cancel"
    @pointercancel="pageLongPress.cancel"
    @click.capture="pageLongPress.suppressClick($event)"
    @contextmenu="onPageContextMenu"
    @wheel="onPageWheel"
  >
    <!-- 画布底层：壁纸 + 蒙层（透明度/模糊度在设置里调节） -->
    <div class="nav-bg" :style="nav.backgroundStyle.value" />
    <div class="nav-overlay" :style="{ background: `rgba(0,0,0,${nav.settings.value.overlay})` }" />

    <!-- 简洁模式：纯壁纸 + 居中时钟 + 搜索 + 底部一言，无卡片 / Dock -->
    <SimpleHome
      v-if="isSimple"
      :engine="nav.settings.value.searchEngine"
      @search="onSearch"
      @update:engine="onEngine"
      @switch-layout="nav.updateSettings({ layout: 'full' })"
      @open-settings="() => openSettings('general')"
    />

    <!-- ===================== 完整模式：WeTab 五区骨架 ===================== -->
    <template v-else>
      <!-- 区域1：右上角工具簇（布局切换/编辑/壁纸/设置） -->
      <TopBar
        :editing="nav.editing.value"
        :save-error="nav.saveError.value"
        :layout="nav.settings.value.layout"
        :show-settings="isMobile"
        @toggle-edit="nav.toggleEdit()"
        @arrange="onArrange"
        @toggle-layout="nav.updateSettings({ layout: isSimple ? 'full' : 'simple' })"
        @open-settings="openSettings"
      />

      <!-- 区域2：左侧贴边分类图标栏（sidebarExpanded 控制是否显示；移动端隐藏改用分类条） -->
      <SideBar
        v-if="!isMobile && nav.settings.value.sidebarExpanded"
        :boards="nav.state.value.boards"
        :active-board-id="nav.state.value.activeBoardId"
        :cloud-status="cloudStatus"
        :account-name="accountName"
        @switch-board="nav.setActiveBoard"
        @add-board="onAddBoard"
        @rename-board="nav.renameBoard"
        @remove-board="onRemoveBoard"
        @open-market="openMarket()"
        @open-settings="() => openSettings('general')"
        @open-url="openExternal"
        @account="onAccount"
        @export="onExport"
        @import="onImport"
      />

      <!-- 区域3：中央主区（大时钟 + 居中搜索 + 网格画布） -->
      <main
        class="nav-canvas-area"
        :class="{ 'nav-canvas-area--no-rail': !nav.settings.value.sidebarExpanded }"
      >
        <!-- 移动端分类条：默认只显示首页与当前分类，其余折叠；点「全部分类」展开完整分类网格 -->
        <nav v-if="isMobile && nav.state.value.boards.length" class="mobile-boards" :class="{ 'mobile-boards--open': mobileBoardsExpanded }">
          <div class="mobile-boards__row">
            <button
              v-if="mobileHomeBoard"
              type="button"
              class="mobile-boards__chip"
              :class="{ 'mobile-boards__chip--active': mobileHomeBoard.id === nav.state.value.activeBoardId }"
              @click="selectMobileBoard(mobileHomeBoard.id)"
            >{{ mobileHomeBoard.name }}</button>
            <button
              v-if="mobileActiveBoard && mobileActiveBoard.id !== mobileHomeBoard?.id"
              type="button"
              class="mobile-boards__chip mobile-boards__chip--active"
              @click="selectMobileBoard(mobileActiveBoard.id)"
            >{{ mobileActiveBoard.name }}</button>
            <button
              v-if="nav.state.value.boards.length > 1"
              type="button"
              class="mobile-boards__chip mobile-boards__toggle"
              :aria-expanded="mobileBoardsExpanded"
              :aria-label="mobileBoardsExpanded ? '收起分类菜单' : '展开全部分类'"
              @click="mobileBoardsExpanded = !mobileBoardsExpanded"
            >{{ mobileBoardsExpanded ? '收起分类' : `全部分类 ${nav.state.value.boards.length}` }}<span class="mobile-boards__chevron">{{ mobileBoardsExpanded ? '▴' : '▾' }}</span></button>
          </div>
          <div v-if="mobileBoardsExpanded" class="mobile-boards__sheet">
            <button
              v-for="b in nav.state.value.boards"
              :key="b.id"
              type="button"
              class="mobile-boards__chip mobile-boards__sheet-chip"
              :class="{ 'mobile-boards__chip--active': b.id === nav.state.value.activeBoardId }"
              @click="selectMobileBoard(b.id)"
            >{{ b.name }}</button>
            <button type="button" class="mobile-boards__chip mobile-boards__chip--add mobile-boards__sheet-chip" @click="openMarket()">＋ 添加</button>
          </div>
        </nav>

        <PageClock
          v-if="nav.settings.value.clockShow"
          :show-seconds="nav.settings.value.clockShowSeconds"
          :offset-top="nav.settings.value.clockOffset"
          :use24h="nav.settings.value.clockUse24h"
          :show-date="nav.settings.value.clockShowDate"
          :show-week="nav.settings.value.clockShowWeek"
          :show-lunar="nav.settings.value.clockShowLunar"
          :bold="nav.settings.value.clockBold"
          :date-color="nav.settings.value.clockDateColor"
        />

        <SearchBar
          class="nav-hero-search"
          :engine="nav.settings.value.searchEngine"
          @search="onSearch"
          @update:engine="onEngine"
        />

        <NavCanvas
          :cards="nav.cards.value"
          :editing="nav.editing.value"
          :selected-id="nav.selectedCardId.value"
          :card-opacity="nav.settings.value.cardOpacity"
          :card-radius="nav.settings.value.cardRadius"
          :columns="nav.settings.value.deskColumns"
          :gap="nav.settings.value.deskGap"
          :show-tooltip="nav.settings.value.showTooltip"
          :board-id="nav.state.value.activeBoardId"
          @reorder="nav.reorderCards"
          @resize="nav.resizeCardSpan"
          @move-into-folder="onMoveIntoFolder"
          @folder-item-out="onFolderItemOut"
          @select="nav.selectedCardId.value = $event"
          @edit="(id: string) => { nav.selectedCardId.value = id; editorOpen = true }"
          @remove="onRemoveCard"
          @open="openCard"
          @update-data="onUpdateData"
          @contextmenu="onContext"
          @dock-drop="onDockDrop"
          @open-market="openMarket()"
          @page-overflow="onPageOverflow"
        />
      </main>

      <!-- 区域4：底部通栏 Dock -->
      <NavDock
        :settings="nav.settings.value"
        :editing="nav.editing.value"
        :minimized="minimized"
        @open="(url: string) => openExternal(withUtmSource(url))"
        @drop-card="onDropToDock"
        @remove-dock="(url: string) => nav.removeDockLink(url)"
        @remove-card="onRemoveCard"
        @reorder-dock="nav.reorderDockLinks"
        @restore-minimized="restoreMinimized"
      />

      <!-- 区域5：组件市场（右侧滑出） -->
      <MarketPanel
        v-if="marketOpen"
        :existing-urls="existingUrls"
        :tags="boardTags"
        :target="marketTarget"
        :initial-tab="marketInitialTab"
        @close="marketOpen = false"
        @minimize="minimizeDialog('market')"
        @add-link="onAddLink"
        @add-widget="onAddWidget"
        @install-widget="onInstallWidget"
      />

      <!-- 底部居中备案（公安备案 + ICP 备案齐全，复用 site 页脚 BeianInfo；窄条不遮挡 Dock） -->
      <div class="nav-icp"><BeianInfo /></div>
    </template>

    <!-- iPhone 风格文件夹弹层 -->
    <FolderDialog
      v-if="openFolderCard"
      :folder-id="openFolderCard.id"
      :title="openFolderCard.title"
      :links="openFolderLinks"
      @close="openFolderId = null"
      @open-link="onFolderOpenLink"
    />

    <!-- 全局浮层：右键菜单 / 卡片编辑弹窗 / 设置弹窗（简单与完整模式共用） -->
    <ContextMenu
      v-if="menu && !isSimple"
      :x="menu.x"
      :y="menu.y"
      :card="menuCardValue"
      @close="menu = null"
      @edit="onMenuEdit"
      @duplicate="onMenuDuplicate"
      @remove="onMenuRemove"
      @add-to-dock="onMenuAddDock"
      @add-link="onMenuAddLink"
      @add-widget="onMenuAddWidget"
      @add-folder="onMenuAddFolder"
      @change-wallpaper="onMenuWallpaper"
      @download-wallpaper="onMenuDownloadWallpaper"
      @toggle-edit="onMenuToggleEdit"
    />
    <CardEditorDialog
      v-if="editorOpen"
      v-model:visible="editorOpen"
      :card="editingCard"
      @save="onEditorSave"
      @minimize="minimizeDialog('editor')"
    />
    <SettingsDialog
      v-if="settingsOpen"
      v-model:visible="settingsOpen"
      :settings="nav.settings.value"
      :cloud-status="cloudStatus"
      :account-name="accountName"
      :dark="nav.effectiveMode.value === 'dark'"
      :initial-tab="settingsTab"
      @update-settings="nav.updateSettings"
      @account="onAccount"
      @signout="onSignOut"
      @add-dock="onAddDockFromMarket"
      @export="onExport"
      @import="onImport"
      @reset="onReset"
      @minimize="minimizeDialog('settings')"
    />

    <!-- mac 最小化兜底：仅简洁模式/关闭 Dock 时显示在左下角；正常模式停靠 Dock 右侧 -->
    <button
      v-if="showRestorePill"
      class="restore-pill"
      :title="`恢复 ${minimizedLabel}`"
      @click="restoreMinimized"
    >{{ minimizedLabel }}（已最小化）</button>

    <!-- 云端与本机都有改动：合并/取舍提示，确认后才继续上传 -->
    <SyncConflictDialog
      v-model:visible="syncConflictOpen"
      :conflict="syncConflict"
      :busy="syncResolving"
      @resolve="onSyncResolve"
      @cancel="onSyncConflictCancel"
    />

    <!-- 首次使用引导：选择极简单模式 / 默认模式 -->
    <FirstRunDialog v-if="setupOpen" @choose="onChooseSetup" />
  </div>
</template>

<style scoped>
.nav-page { position: relative; width: 100vw; height: 100vh; overflow: hidden; }
.nav-bg, .nav-overlay { position: fixed; inset: 0; pointer-events: none; }
.nav-bg {
  background-size: cover; background-position: center; z-index: 0;
  transition: background 0.3s ease, filter 0.25s ease, transform 0.25s ease;
}
.nav-overlay { z-index: 1; }

/* 区域3 主区：大时钟 + 居中搜索 + 网格画布；宽高铺满设备、整页不出现滚动条 */
.nav-canvas-area {
  position: relative; z-index: 2;
  margin: 0 auto; box-sizing: border-box;
  /* 画布外层容器：两侧留白走设置项 --desk-margin（默认 72px）；左侧额外避开 72px 贴边栏 */
  padding: 0 var(--desk-margin, 72px) 12px calc(80px + var(--desk-margin, 72px));
  transition: padding 0.2s ease;
  height: 100vh; overflow: hidden;
  display: flex; flex-direction: column; align-items: center; gap: 14px;
}
.nav-canvas-area--no-rail { padding-left: var(--desk-margin, 72px); } /* 关闭左侧栏时两侧对称留白 */
/* 首启选择前隐藏默认布局：避免新用户误以为这些图标已经属于自己 */
.nav-page--first-run .nav-canvas-area { opacity: 0; pointer-events: none; }
.nav-page--first-run :deep(.wt-dock-group) { opacity: 0; pointer-events: none; }
/* 侧栏位置（设置-主题标签）：右侧时主区让位到右缘（备案始终水平居中，无需跟随调整） */
.nav-page--rail-right .nav-canvas-area { padding-left: var(--desk-margin, 72px); padding-right: calc(80px + var(--desk-margin, 72px)); }
.nav-canvas-area :deep(.nav-canvas) { width: 100%; }
/* 搜索栏提级：引擎下拉菜单要盖在网格卡片之上 —— .wt-search 的 backdrop-filter
   会创建独立层叠上下文，菜单 z-index 只在其内部生效，必须把整个搜索栏容器提级 */
.nav-hero-search { flex: none; position: relative; z-index: 30; }
.nav-hero-search :deep(.wt-search) { height: 46px; }

/* 底部备案（公安 + ICP 两号齐全）：单行水平居中贴最底缘 —— Dock 悬浮在
   bottom:14px 之上，备案占其下方 0~14px 窄条，无论 Dock 多宽都不会互相遮挡 */
.nav-icp {
  position: fixed; left: 50%; transform: translateX(-50%); bottom: 1px; z-index: 20;
  font-size: 10.5px; line-height: 1.2;
  color: rgba(255, 255, 255, 0.55);
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  text-decoration: none;
  user-select: none;
  white-space: nowrap;
  max-width: 96vw;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* BeianInfo 链接继承父级颜色 */
.nav-icp :deep(.beian-link) { color: inherit; font-size: 10.5px; }
.nav-icp :deep(.beian-link:hover) { color: rgba(255, 255, 255, 0.9); }
.nav-icp :deep(.beian-sep) { font-size: 10.5px; }

/* mac 最小化还原胶囊（黄点收起后显示） */
.restore-pill {
  position: fixed; left: 14px; bottom: 34px; z-index: 90;
  border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 999px; cursor: pointer;
  padding: 7px 14px; font-size: 12px; font-weight: 600;
  background: rgba(17, 21, 28, 0.72); color: #fff;
  backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.3);
  animation: pill-in 0.2s ease;
}
@keyframes pill-in { from { transform: translateY(8px); opacity: 0; } to { transform: none; opacity: 1; } }
.restore-pill:hover { background: rgba(2, 122, 255, 0.85); }

:global(.nav-page--dark) .nav-canvas-area { color: #f3f4f6; }

/* ===================== 移动端栅格模式（≤768px） =====================
   侧栏隐藏（SideBar v-if），改用分类切换条；主区允许纵向滚动；
   栅格由 NavCanvas 内部切移动常量（少列/低行高/不锁宽）。 */
.mobile-boards {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  max-width: 100vw;
  padding: 2px 2px 4px;
}
.mobile-boards__row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}
.mobile-boards__row::-webkit-scrollbar { display: none; }
.mobile-boards__chip {
  flex: none;
  border: 1px solid var(--nav-outline);
  border-radius: var(--nav-shape-full);
  min-height: 40px;
  padding: 0 14px;
  font: var(--md-sys-typescale-label-large);
  color: var(--nav-text);
  background: var(--nav-surface-high);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  cursor: pointer;
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard), border-color var(--md-sys-motion-standard);
}
.mobile-boards__chip:hover { background: var(--nav-state-hover); }
.mobile-boards__chip:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }
.mobile-boards__chip--active {
  background: var(--nav-secondary-container);
  border-color: transparent;
  color: var(--nav-on-secondary-container);
}
.mobile-boards__toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.mobile-boards__chevron { font-size: 10px; line-height: 1; opacity: 0.9; }
.mobile-boards__sheet {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  gap: 8px;
  padding: 10px;
  border-radius: var(--nav-shape-lg);
  border: 1px solid var(--nav-outline);
  background: var(--nav-surface);
  backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  box-shadow: var(--nav-elevation-2);
  animation: mobile-boards-in var(--md-sys-motion-standard);
}
.mobile-boards__sheet-chip {
  width: 100%;
  min-width: 0;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mobile-boards__chip--add { padding: 0 11px; line-height: 1.4; }
@keyframes mobile-boards-in {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: none; }
}

@media (max-width: 768px) {
  /* 整页允许纵向滚动（画布卡片多时正常翻页浏览）；壁纸 fixed 不受影响 */
  .nav-page { height: 100dvh; overflow-y: auto; overflow-x: hidden; }
  /* 分类切换条与右上角工具簇同排：不再占一行把时钟整体压低 */
  .mobile-boards {
    position: absolute;
    top: calc(8px + env(safe-area-inset-top, 0px));
    left: 12px;
    right: 276px; /* 避开右上角悬浮工具簇（移动端：布局/整理/编辑/工作室/壁纸/设置） */
    width: auto;
    max-width: none;
    padding: 0;
    z-index: 45;
  }
  .mobile-boards__row { min-height: 46px; }
  /* 展开的分类面板跳出窄条宽度，按整屏宽度铺开 */
  .mobile-boards__sheet {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    width: calc(100vw - 24px);
  }
  .nav-canvas-area {
    height: auto;
    min-height: 100dvh;
    overflow: visible;
    padding: calc(64px + env(safe-area-inset-top, 0px)) 12px calc(72px + env(safe-area-inset-bottom, 0px)); /* 顶部给悬浮工具簇留位，底部给 Dock + 备案留位 */
    gap: 10px;
  }
  .nav-canvas-area--no-rail { padding-left: 12px; }
  .nav-hero-search { width: 100%; }
  .nav-hero-search :deep(.wt-search) { height: 42px; }
  .nav-icp { bottom: calc(1px + env(safe-area-inset-bottom, 0px)); font-size: 9.5px; max-width: 94vw; }
}
</style>
