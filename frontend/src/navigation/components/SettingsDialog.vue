<script setup lang="ts">
/**
 * WeTab 骨架【区域5：设置弹窗】——对齐 TabPlus 截图：mac 窗口（红绿灯控制）
 * + 左侧菜单（游客头像 + 六项）+ 右侧内容区：
 *  常规设置 / 主题标签 / 壁纸设置 / 时间日期 / 关于我们。
 * 时间日期页：预览卡 + 显示时间/日期字体颜色/加粗 + 内容展示（年月/秒/24小时制/周/农历）。
 * 最小化由父级（NavHomeView）接管：emit('minimize') 后收起并显示还原胶囊。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  AddIcon, CloseIcon, DeleteIcon, DownloadIcon, ImageIcon, InfoCircleIcon,
  PaletteIcon, TimeIcon, ToolsIcon, UploadIcon,
} from 'tdesign-icons-vue-next'
import MacTrafficLights from './MacTrafficLights.vue'
import PageClock from './PageClock.vue'
import { BUILTIN_WALLPAPERS } from '../defaults.ts'
import { fetchBingWallpapers, type BingWallpaper } from '../bing.ts'
import { SEARCH_ENGINES } from '../search.ts'
import { hostnameOf, primaryFavicon } from '../metadata.ts'
import type { NavSettings, SearchEngineId } from '../types.ts'

export type SettingsTab = 'general' | 'theme' | 'wallpaper' | 'datetime' | 'about'

const props = defineProps<{
  visible: boolean
  settings: NavSettings
  cloudStatus: string
  /** 登录者展示名（昵称/邮箱）；空 = 未登录，左上用户区显示「游客」。 */
  accountName?: string
  /** 壁纸/主题判定的暗色：Teleport 到 body 后需要本地重挂 M3 暗色角色。 */
  dark?: boolean
  initialTab?: SettingsTab
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'update-settings', patch: Partial<NavSettings>): void
  (e: 'export'): void
  (e: 'import', text: string): void
  (e: 'reset', mode?: 'default' | 'empty'): void
  (e: 'minimize'): void
  (e: 'account'): void
  (e: 'signout'): void
  /** 打开组件中心并把网址加入底部 Dock（在线标签选择 / 手工填写） */
  (e: 'add-dock'): void
}>()

/** 是否已登录（依据父级同步的 cloudStatus 文案）。 */
const isSignedIn = computed(() => props.cloudStatus.includes('已登录'))
/** 用户区头像首字：登录者名字首字大写，未登录显示「游」。 */
const userInitial = computed(() => (props.accountName?.trim()?.[0] ?? '游').toUpperCase())

const MENU: Array<{ id: SettingsTab; label: string; icon: unknown }> = [
  { id: 'general', label: '常规设置', icon: ToolsIcon },
  { id: 'theme', label: '主题标签', icon: PaletteIcon },
  { id: 'wallpaper', label: '壁纸设置', icon: ImageIcon },
  { id: 'datetime', label: '时间日期', icon: TimeIcon },
  { id: 'about', label: '关于我们', icon: InfoCircleIcon },
]

/** 固定列数档位（对应设置里的 4×N / 12×N 等网格密度，0=自动在模板里单独渲染）。 */
const COLUMN_OPTIONS = [4, 6, 8, 10, 12, 14]

/** 日期字体颜色候选（对齐截图色块 + 「默认」）。 */
const DATE_COLORS = ['', '#ffffff', '#93c5fd', '#fca5a5', '#fbbf24', '#86efac', '#d8b4fe']
/** 图标字体颜色候选（对齐 TabPlus「图标和字体」）。 */
const ICON_COLORS = ['', '#ffffff', '#027aff', '#0a8756', '#e34d59', '#f5c542', '#6b6f76']
/** 图标背景色候选。 */
const ICON_BG_COLORS = ['', '#ffffff', '#e8f1ff', '#e6f7ef', '#fdeaea', '#fff7dc', '#eef0f4']

const activeTab = ref<SettingsTab>(props.initialTab ?? 'general')
watch(() => props.visible, (on) => { if (on) activeTab.value = props.initialTab ?? 'general' })

// mac 窗口：绿点 = 放大 / 还原
const zoomed = ref(false)
function close(): void { emit('update:visible', false) }

const fileInput = ref<HTMLInputElement | null>(null)
const importInput = ref<HTMLInputElement | null>(null)
const feedback = ref('')

function removeDockLink(index: number): void {
  emit('update-settings', { dockLinks: props.settings.dockLinks.filter((_, i) => i !== index) })
}

/** 用户上传壁纸：canvas 压缩到最大宽 1600，JPEG 0.8，避免撑爆 localStorage。 */
function onWallpaperFile(e: Event): void {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    const img = new Image()
    img.onload = () => {
      const maxW = 1600
      const scale = Math.min(1, maxW / img.width)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
      emit('update-settings', { wallpaperId: 'custom', customWallpaper: dataUrl, wallpaperAutoDaily: false })
      feedback.value = '自定义壁纸已应用'
    }
    img.src = String(reader.result)
  }
  reader.readAsDataURL(file)
  ;(e.target as HTMLInputElement).value = ''
}

async function onImportFile(e: Event): Promise<void> {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const text = await file.text()
  emit('import', text)
  feedback.value = '已尝试导入备份文件'
  ;(e.target as HTMLInputElement).value = ''
}

/** 壁纸预览背景（对齐截图：大预览图）。 */
const previewStyle = computed(() => {
  if (props.settings.wallpaperId === 'custom' && props.settings.customWallpaper) {
    return { backgroundImage: `url(${props.settings.customWallpaper})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  }
  if (props.settings.wallpaperId === 'bing' && props.settings.bingWallpaper) {
    return { backgroundImage: `url(${props.settings.bingWallpaper})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  }
  const css = BUILTIN_WALLPAPERS.find((w) => w.id === props.settings.wallpaperId)?.css
    ?? BUILTIN_WALLPAPERS[0]?.css ?? ''
  return { background: css || '#dbe4f0' }
})
/** 在线壁纸展开区（内置渐变库 + Bing 每日 + 上传）。 */
const onlineOpen = ref(false)
/** Bing 近 8 天壁纸：走后端 /v1/bing 代理（官方 HPImageArchive），失败回落第三方接口。
 * 在线壁纸区首次展开时懒加载，缩略图网格点选应用对应日期壁纸。 */
const bingLoading = ref(false)
const bingList = ref<BingWallpaper[]>([])
async function loadBingList(): Promise<void> {
  if (bingLoading.value || bingList.value.length) return
  bingLoading.value = true
  try {
    bingList.value = await fetchBingWallpapers()
  } catch (e) {
    feedback.value = e instanceof Error ? e.message : 'Bing 壁纸获取失败'
  } finally {
    bingLoading.value = false
  }
}
watch(onlineOpen, (open) => { if (open) void loadBingList() })

/** 应用指定日期的 Bing 壁纸；autoDaily=true 才开启每日自动更新。 */
function applyBingWallpaper(index = 0, autoDaily = false): void {
  const bing = bingList.value[index]
  if (!bing) { void loadBingList().then(() => applyBingWallpaper(index, autoDaily)); return }
  emit('update-settings', {
    wallpaperId: 'bing',
    bingWallpaper: bing.url,
    bingWallpaperDate: bing.date,
    wallpaperAutoDaily: autoDaily,
  })
  feedback.value = autoDaily
    ? '已开启每天自动更新 Bing 壁纸'
    : index === 0 ? `已固定今天的 Bing 壁纸：${bing.title}` : `已固定 ${bing.date} 壁纸：${bing.title}`
}

/** 开关每日自动壁纸：开启后立即拉当日图；关闭则保留当前图片。 */
function toggleAutoDaily(): void {
  if (props.settings.wallpaperAutoDaily) {
    emit('update-settings', { wallpaperAutoDaily: false })
    feedback.value = '已关闭自动更新，当前壁纸保持不变'
    return
  }
  applyBingWallpaper(0, true)
}

/** 恢复默认：每天自动更新 Bing 壁纸 + 默认蒙层参数。 */
function resetWallpaper(): void {
  emit('update-settings', {
    wallpaperId: 'bing', wallpaperAutoDaily: true, wallpaperBlur: 0, overlay: 0.2,
  })
  feedback.value = '已恢复默认：每天自动更新 Bing 壁纸'
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape' && props.visible) close()
}
window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="set-pop">
      <div v-if="visible" class="set-overlay" @click.self="close">
        <div
          class="set-window"
          :class="{ 'set-window--zoom': zoomed, 'm3-dark': dark }"
          role="dialog"
          aria-label="个性化设置"
        >
          <!-- mac 红绿灯（右上角：红=关闭 黄=最小化 绿=放大/还原） -->
          <div class="set-lights">
            <MacTrafficLights
              :zoomed="zoomed"
              @close="close"
              @minimize="emit('minimize')"
              @zoom="zoomed = !zoomed"
            />
          </div>
          <!-- 紧凑全屏时用标准 M3 关闭按钮替代 mac 红绿灯（红绿灯命中区过小且会压住顶部导航）。 -->
          <button type="button" class="set-close" aria-label="关闭设置" @click="close"><CloseIcon size="18px" /></button>

          <div class="set-layout">
            <!-- 左侧菜单：登录者（未登录显示游客）+ 菜单项 -->
            <aside class="set-menu">
              <div class="set-user" :title="accountName || '游客（未登录）'">
                <span class="set-user__avatar" :class="{ 'set-user__avatar--signed': isSignedIn }">{{ userInitial }}</span>
                <span class="set-user__name">{{ accountName || '游客' }}</span>
              </div>
              <button
                v-for="m in MENU"
                :key="m.id"
                class="set-menu__item"
                :class="{ 'set-menu__item--active': activeTab === m.id }"
                @click="activeTab = m.id"
              >
                <component :is="m.icon" size="16px" />
                <span>{{ m.label }}</span>
              </button>
            </aside>

            <!-- 右侧内容区 -->
            <div class="settings-body">
              <!-- 常规设置 -->
              <template v-if="activeTab === 'general'">
                <!-- 账号与云同步：登录信息实时响应式显示（cloudStatus 由父级同步更新） -->
                <section class="set-section">
                  <div class="set-title">账号与云同步</div>
                  <div class="account-card">
                    <div class="account-status" :class="{ 'account-status--on': cloudStatus.includes('已登录') }">
                      <span class="account-dot" />
                      <span class="account-text">{{ cloudStatus }}</span>
                    </div>
                    <button class="ghost-btn" :class="{ 'ghost-btn--danger': isSignedIn }" @click="isSignedIn ? emit('signout') : emit('account')">
                      {{ isSignedIn ? '退出登录' : '登录账户中心' }}
                    </button>
                  </div>
                  <div class="set-hint">登录后布局与设置自动云端同步（无操作 5 秒自动推送，跨设备一致）；退出登录仅登出本系统，不影响其它应用的登录状态。</div>
                </section>
                <section class="set-section">
                  <div class="set-title">常规设置</div>
                  <div class="slider-row">
                    <span>布局模式</span>
                    <div class="mode-switch">
                      <button :class="{ active: settings.layout === 'full' }" @click="emit('update-settings', { layout: 'full' })">◫ 完整模式</button>
                      <button :class="{ active: settings.layout === 'simple' }" @click="emit('update-settings', { layout: 'simple' })">○ 简洁模式</button>
                    </div>
                  </div>
                  <div class="slider-row">
                    <span>默认引擎</span>
                    <div class="mode-switch">
                      <button
                        v-for="eng in SEARCH_ENGINES"
                        :key="eng.id"
                        :class="{ active: settings.searchEngine === eng.id }"
                        @click="emit('update-settings', { searchEngine: eng.id as SearchEngineId })"
                      >{{ eng.name }}</button>
                    </div>
                  </div>
                  <div class="slider-row">
                    <span>时钟下移</span>
                    <input type="range" min="0" max="200" step="2" :value="settings.clockOffset"
                      @input="emit('update-settings', { clockOffset: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ settings.clockOffset }}px</em>
                  </div>

                  <div class="set-label set-label--group">搜索和标签打开方式</div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">标签新页面打开</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.openLinkNewTab" :class="{ 'ios-switch--on': settings.openLinkNewTab }" @click="emit('update-settings', { openLinkNewTab: !settings.openLinkNewTab })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">进入程序自动聚焦搜索</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.autoFocusSearch" :class="{ 'ios-switch--on': settings.autoFocusSearch }" @click="emit('update-settings', { autoFocusSearch: !settings.autoFocusSearch })" />
                  </div>
                </section>
                <section class="set-section">
                  <div class="set-label">Dock 应用管理</div>
                  <div class="dock-list">
                    <div v-for="(link, i) in settings.dockLinks" :key="link.url + i" class="dock-row">
                      <img :src="link.favicon || primaryFavicon(link.url)" :alt="link.title" @error="($event.target as HTMLImageElement).style.visibility = 'hidden'" />
                      <span class="dock-row__title">{{ link.title }}</span>
                      <span class="dock-row__host">{{ hostnameOf(link.url) }}</span>
                      <button class="dock-row__del" title="移除" @click="removeDockLink(i)"><DeleteIcon size="13px" /></button>
                    </div>
                  </div>
                  <div class="dock-add">
                    <button class="ghost-btn" @click="emit('add-dock')">
                      <AddIcon size="14px" /> 从组件中心添加（在线选站 / 手工填写）
                    </button>
                  </div>
                  <div class="set-row">
                    <button class="ghost-btn" @click="emit('export')"><DownloadIcon size="14px" /> 导出 JSON 备份</button>
                    <button class="ghost-btn" @click="importInput?.click()"><UploadIcon size="14px" /> 导入恢复</button>
                    <input ref="importInput" type="file" accept="application/json,.json" hidden @change="onImportFile" />
                    <button class="ghost-btn" @click="emit('reset', 'empty')">切换极简单模式</button>
                    <button class="ghost-btn ghost-btn--danger" @click="emit('reset', 'default')">恢复默认布局</button>
                  </div>
                </section>
              </template>

              <!-- 主题标签（对齐截图：Dock栏和侧栏 + 图标和字体） -->
              <template v-else-if="activeTab === 'theme'">
                <section class="set-section">
                  <div class="set-title">主题标签</div>
                  <div class="slider-row">
                    <span>主题模式</span>
                    <div class="mode-switch">
                      <button :class="{ active: settings.mode === 'light' }" @click="emit('update-settings', { mode: 'light' })">☀ 亮色</button>
                      <button :class="{ active: settings.mode === 'dark' }" @click="emit('update-settings', { mode: 'dark' })">🌙 暗黑</button>
                      <button :class="{ active: settings.mode === 'system' }" @click="emit('update-settings', { mode: 'system' })">🖥 跟随系统</button>
                    </div>
                  </div>
                  <div class="slider-row">
                    <span>卡片透明度</span>
                    <input type="range" min="0.35" max="1" step="0.01" :value="settings.cardOpacity"
                      @input="emit('update-settings', { cardOpacity: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ Math.round(settings.cardOpacity * 100) }}%</em>
                  </div>
                  <div class="slider-row">
                    <span>卡片圆角</span>
                    <input type="range" min="8" max="32" step="1" :value="settings.cardRadius"
                      @input="emit('update-settings', { cardRadius: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ settings.cardRadius }}px</em>
                  </div>

                  <div class="set-label set-label--group">Dock栏和侧栏</div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">开启Dock栏</span>
                    <div class="mode-switch">
                      <button :class="{ active: settings.dockMode === 'off' }" @click="emit('update-settings', { dockMode: 'off' })">关闭</button>
                      <button :class="{ active: settings.dockMode === 'linked' }" @click="emit('update-settings', { dockMode: 'linked' })">联动</button>
                      <button :class="{ active: settings.dockMode === 'independent' }" @click="emit('update-settings', { dockMode: 'independent' })">独立</button>
                    </div>
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">Dock和侧边背景色</span>
                    <div class="color-dots">
                      <button
                        class="color-dot"
                        :class="{ 'color-dot--active': settings.dockSideBg === '' }"
                        title="默认"
                        @click="emit('update-settings', { dockSideBg: '' })"
                      />
                      <button
                        class="color-dot"
                        :class="{ 'color-dot--active': settings.dockSideBg === '#11151c96' }"
                        style="background: #11151c96"
                        title="深灰"
                        @click="emit('update-settings', { dockSideBg: '#11151c96' })"
                      />
                      <button
                        class="color-dot"
                        :class="{ 'color-dot--active': settings.dockSideBg === '#ffffff96' }"
                        style="background: #ffffff96"
                        title="浅白"
                        @click="emit('update-settings', { dockSideBg: '#ffffff96' })"
                      />
                      <button
                        class="color-dot"
                        :class="{ 'color-dot--active': settings.dockSideBg === '#0f172ab0' }"
                        style="background: #0f172ab0"
                        title="深蓝"
                        @click="emit('update-settings', { dockSideBg: '#0f172ab0' })"
                      />
                      <input
                        type="color"
                        class="color-picker"
                        title="自定义颜色"
                        :value="settings.dockSideBg || '#11151c'"
                        @input="emit('update-settings', { dockSideBg: ($event.target as HTMLInputElement).value })"
                      />
                    </div>
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">垃圾桶</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.trashEnabled" :class="{ 'ios-switch--on': settings.trashEnabled }" @click="emit('update-settings', { trashEnabled: !settings.trashEnabled })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">保留上次查看的分类</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.rememberBoard" :class="{ 'ios-switch--on': settings.rememberBoard }" @click="emit('update-settings', { rememberBoard: !settings.rememberBoard })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">页面首尾循环滚动</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.loopScroll" :class="{ 'ios-switch--on': settings.loopScroll }" @click="emit('update-settings', { loopScroll: !settings.loopScroll })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">侧栏开关</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.sidebarExpanded" :class="{ 'ios-switch--on': settings.sidebarExpanded }" @click="emit('update-settings', { sidebarExpanded: !settings.sidebarExpanded })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">侧栏自动隐藏</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.sidebarAutoHide" :class="{ 'ios-switch--on': settings.sidebarAutoHide }" @click="emit('update-settings', { sidebarAutoHide: !settings.sidebarAutoHide })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">侧栏位置</span>
                    <div class="mode-switch mode-switch--lr">
                      <span class="lr-label">左侧</span>
                      <button class="ios-switch" role="switch" :aria-checked="settings.sidebarPosition === 'right'" :class="{ 'ios-switch--on': settings.sidebarPosition === 'right' }" @click="emit('update-settings', { sidebarPosition: settings.sidebarPosition === 'right' ? 'left' : 'right' })" />
                      <span class="lr-label">右侧</span>
                    </div>
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">个人中心位置</span>
                    <div class="mode-switch mode-switch--lr">
                      <span class="lr-label">左侧</span>
                      <button class="ios-switch" role="switch" :aria-checked="settings.profilePosition === 'right'" :class="{ 'ios-switch--on': settings.profilePosition === 'right' }" @click="emit('update-settings', { profilePosition: settings.profilePosition === 'right' ? 'left' : 'right' })" />
                      <span class="lr-label">右侧</span>
                    </div>
                  </div>
                  <div class="layout-hint">鼠标滚轮上下翻页切换分类：滚到底自动进入下一个分类；开启循环后最后一个分类再往下会回到第一个。</div>

                  <div class="set-label set-label--group">图标和字体</div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">图标字体颜色</span>
                    <div class="color-dots">
                      <button
                        v-for="c in ICON_COLORS"
                        :key="`font-${c || 'default'}`"
                        class="color-dot"
                        :class="{ 'color-dot--active': settings.iconFontColor === c }"
                        :style="c ? { background: c } : undefined"
                        :title="c || '默认'"
                        @click="emit('update-settings', { iconFontColor: c })"
                      />
                      <input
                        type="color"
                        class="color-picker"
                        title="自定义颜色"
                        :value="settings.iconFontColor || '#027aff'"
                        @input="emit('update-settings', { iconFontColor: ($event.target as HTMLInputElement).value })"
                      />
                    </div>
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">图标背景</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.iconBgEnabled" :class="{ 'ios-switch--on': settings.iconBgEnabled }" @click="emit('update-settings', { iconBgEnabled: !settings.iconBgEnabled })" />
                  </div>
                  <div v-if="settings.iconBgEnabled" class="set-row set-row--switch">
                    <span class="switch-label">图标背景颜色</span>
                    <div class="color-dots">
                      <button
                        v-for="c in ICON_BG_COLORS"
                        :key="`bg-${c || 'default'}`"
                        class="color-dot"
                        :class="{ 'color-dot--active': settings.iconBgColor === c }"
                        :style="c ? { background: c } : undefined"
                        :title="c || '默认'"
                        @click="emit('update-settings', { iconBgColor: c })"
                      />
                      <input
                        type="color"
                        class="color-picker"
                        title="自定义颜色"
                        :value="settings.iconBgColor || '#e8f1ff'"
                        @input="emit('update-settings', { iconBgColor: ($event.target as HTMLInputElement).value })"
                      />
                    </div>
                  </div>
                  <div class="slider-row">
                    <span>图标大小</span>
                    <input type="range" min="32" max="80" step="1" :value="settings.iconSize"
                      @input="emit('update-settings', { iconSize: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ settings.iconSize }}px</em>
                  </div>
                  <div class="slider-row">
                    <span>图标圆角</span>
                    <input type="range" min="4" max="24" step="1" :value="settings.iconRadius"
                      @input="emit('update-settings', { iconRadius: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ settings.iconRadius }}px</em>
                  </div>
                  <div class="slider-row">
                    <span>图标列距</span>
                    <input type="range" min="6" max="40" step="1" :value="settings.deskGap"
                      @input="emit('update-settings', { deskGap: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ settings.deskGap }}px</em>
                  </div>
                  <div class="slider-row">
                    <span>两侧留白</span>
                    <input type="range" min="0" max="160" step="2" :value="settings.deskMargin"
                      @input="emit('update-settings', { deskMargin: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ settings.deskMargin }}px</em>
                  </div>
                  <div class="slider-row">
                    <span>图标最大列数</span>
                    <div class="mode-switch mode-switch--cols">
                      <button :class="{ active: settings.deskColumns === 0 }" @click="emit('update-settings', { deskColumns: 0 })">自动</button>
                      <button
                        v-for="n in COLUMN_OPTIONS"
                        :key="n"
                        :class="{ active: settings.deskColumns === n }"
                        @click="emit('update-settings', { deskColumns: n })"
                      >{{ n }}</button>
                    </div>
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">标签Tooltip文字提示</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.showTooltip" :class="{ 'ios-switch--on': settings.showTooltip }" @click="emit('update-settings', { showTooltip: !settings.showTooltip })" />
                  </div>
                  <div class="layout-hint">列数「自动」按窗口宽度自适应；固定列数即 4×N、12×N 等网格密度；图标列距控制卡片之间的留白。</div>
                </section>
              </template>

              <!-- 壁纸设置（对齐截图：大预览图 + 在线壁纸/恢复默认 + 模糊/遮罩滑块） -->
              <template v-else-if="activeTab === 'wallpaper'">
                <section class="set-section">
                  <div class="wallpaper-preview" :style="previewStyle" />
                  <div class="wallpaper-actions">
                    <button
                      class="wallpaper-btn wallpaper-btn--primary"
                      :class="{ 'wallpaper-btn--open': onlineOpen }"
                      @click="onlineOpen = !onlineOpen"
                    >在线壁纸</button>
                    <button class="wallpaper-btn" @click="resetWallpaper">恢复默认</button>
                  </div>

                  <div class="set-row set-row--switch">
                    <span class="switch-label">每天自动换 Bing 壁纸</span>
                    <button
                      class="ios-switch"
                      role="switch"
                      :aria-checked="settings.wallpaperAutoDaily"
                      :class="{ 'ios-switch--on': settings.wallpaperAutoDaily }"
                      title="开启后每天自动应用 Bing 当日图；选择固定或上传壁纸会自动关闭"
                      @click="toggleAutoDaily"
                    />
                  </div>
                  <div class="layout-hint">
                    默认每天自动更新；点选内置渐变、某一天的 Bing 图或上传自定义壁纸后，自动关闭并保持你的选择。
                  </div>

                  <template v-if="onlineOpen">
                    <div class="wallpaper-grid">
                      <button
                        v-for="w in BUILTIN_WALLPAPERS"
                        :key="w.id"
                        class="wallpaper-item"
                        :class="{ 'wallpaper-item--active': settings.wallpaperId === w.id }"
                        :style="{ background: w.thumb }"
                        :title="w.name"
                        @click="emit('update-settings', { wallpaperId: w.id, wallpaperAutoDaily: false })"
                      >
                        <span>{{ w.name }}</span>
                      </button>
                    </div>
                    <div class="set-row">
                      <button
                        class="ghost-btn"
                        :class="{ 'ghost-btn--active': settings.wallpaperAutoDaily }"
                        :disabled="bingLoading"
                        title="开启后每天自动应用 Bing 当日一图（后端代理 + 内存缓存）"
                        @click="applyBingWallpaper(0, true)"
                      ><ImageIcon size="14px" /> {{ bingLoading ? '获取中…' : settings.wallpaperAutoDaily ? '每日自动更新中' : '开启 Bing 每日壁纸' }}</button>
                      <button class="ghost-btn" @click="fileInput?.click()"><UploadIcon size="14px" /> 上传自定义壁纸</button>
                      <input ref="fileInput" type="file" accept="image/*" hidden @change="onWallpaperFile" />
                    </div>
                    <!-- Bing 近 8 天壁纸网格：点选即固定该日期，不再自动换 -->
                    <div v-if="bingList.length" class="wallpaper-grid wallpaper-grid--bing">
                      <button
                        v-for="(w, i) in bingList"
                        :key="w.date || w.url"
                        class="wallpaper-item wallpaper-item--photo"
                        :class="{ 'wallpaper-item--active': settings.wallpaperId === 'bing' && settings.bingWallpaper === w.url }"
                        :style="{ backgroundImage: `url('${w.thumb}')` }"
                        :title="`${w.date} ${w.title}（${w.copyright}）`"
                        @click="applyBingWallpaper(i, false)"
                      >
                        <span>{{ i === 0 ? '今天' : w.date.slice(5) }}</span>
                      </button>
                    </div>
                  </template>

                  <div class="slider-row slider-row--wide">
                    <span>背景模糊值</span>
                    <input type="range" min="0" max="16" step="1" :value="settings.wallpaperBlur"
                      @input="emit('update-settings', { wallpaperBlur: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ settings.wallpaperBlur }}px</em>
                  </div>
                  <div class="slider-row slider-row--wide">
                    <span>遮罩透明度</span>
                    <input type="range" min="0" max="1" step="0.01" :value="settings.overlay"
                      @input="emit('update-settings', { overlay: Number(($event.target as HTMLInputElement).value) })" />
                    <em>{{ Math.round(settings.overlay * 100) }}%</em>
                  </div>
                </section>
              </template>

              <!-- 时间日期（对齐截图：预览卡 + 开关列表） -->
              <template v-else-if="activeTab === 'datetime'">
                <section class="set-section">
                  <div class="set-title">时间日期</div>
                  <div class="clock-preview">
                    <PageClock
                      :show-seconds="settings.clockShowSeconds"
                      :offset-top="0"
                      :size="44"
                      :use24h="settings.clockUse24h"
                      :show-date="settings.clockShowDate"
                      :show-week="settings.clockShowWeek"
                      :show-lunar="settings.clockShowLunar"
                      :show-ganzhi="settings.clockShowGanzhi"
                      :bold="settings.clockBold"
                      :date-color="settings.clockDateColor"
                    />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">显示时间</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.clockShow" :class="{ 'ios-switch--on': settings.clockShow }" @click="emit('update-settings', { clockShow: !settings.clockShow })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">日期字体颜色</span>
                    <div class="color-dots">
                      <button
                        v-for="c in DATE_COLORS"
                        :key="c || 'default'"
                        class="color-dot"
                        :class="{ 'color-dot--active': settings.clockDateColor === c }"
                        :style="c ? { background: c } : undefined"
                        :title="c || '默认'"
                        @click="emit('update-settings', { clockDateColor: c })"
                      />
                      <input
                        type="color"
                        class="color-picker"
                        title="自定义颜色"
                        :value="settings.clockDateColor || '#ffffff'"
                        @input="emit('update-settings', { clockDateColor: ($event.target as HTMLInputElement).value })"
                      />
                    </div>
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">加粗</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.clockBold" :class="{ 'ios-switch--on': settings.clockBold }" @click="emit('update-settings', { clockBold: !settings.clockBold })" />
                  </div>

                  <div class="set-label set-label--group">内容展示</div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">年月</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.clockShowDate" :class="{ 'ios-switch--on': settings.clockShowDate }" @click="emit('update-settings', { clockShowDate: !settings.clockShowDate })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">秒</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.clockShowSeconds" :class="{ 'ios-switch--on': settings.clockShowSeconds }" @click="emit('update-settings', { clockShowSeconds: !settings.clockShowSeconds })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">24小时制</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.clockUse24h" :class="{ 'ios-switch--on': settings.clockUse24h }" @click="emit('update-settings', { clockUse24h: !settings.clockUse24h })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">周</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.clockShowWeek" :class="{ 'ios-switch--on': settings.clockShowWeek }" @click="emit('update-settings', { clockShowWeek: !settings.clockShowWeek })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">农历</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.clockShowLunar" :class="{ 'ios-switch--on': settings.clockShowLunar }" @click="emit('update-settings', { clockShowLunar: !settings.clockShowLunar })" />
                  </div>
                  <div class="set-row set-row--switch">
                    <span class="switch-label">干支</span>
                    <button class="ios-switch" role="switch" :aria-checked="settings.clockShowGanzhi" :class="{ 'ios-switch--on': settings.clockShowGanzhi }" @click="emit('update-settings', { clockShowGanzhi: !settings.clockShowGanzhi })" />
                  </div>
                </section>
              </template>

              <!-- 关于我们 -->
              <template v-else>
                <section class="set-section">
                  <div class="set-title">关于我们</div>
                  <div class="about-card">
                    <div class="about-logo">Y</div>
                    <div class="about-name">alsoapp 导航</div>
                    <div class="about-desc">自定义起始页：多画布标签、小组件、在线标签仓库。</div>
                    <div class="about-meta">
                      <span>前端版本 v0.1.0</span>
                      <span>粤ICP备2026175415号-1</span>
                      <span>联系邮箱：support@alsoapp.com</span>
                      <a href="/widget-studio/" target="_blank" rel="noopener noreferrer">开发小组件</a>
                    </div>
                  </div>
                </section>
              </template>

              <div v-if="feedback" class="feedback">{{ feedback }}</div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.set-overlay {
  position: fixed; inset: 0; z-index: 80;
  background: color-mix(in srgb, var(--md-sys-color-scrim) 32%, transparent);
  display: flex; align-items: center; justify-content: center;
}
.set-window {
  position: relative; width: 780px; max-width: 94vw; height: 580px; max-height: 88vh;
  box-sizing: border-box; border-radius: var(--md-sys-shape-corner-extra-large); overflow: hidden;
  background: var(--md-sys-color-surface-container-lowest);
  border: 1px solid var(--md-sys-color-outline-variant);
  box-shadow: var(--md-sys-elevation-3);
  color: var(--md-sys-color-on-surface);
  display: flex; flex-direction: column;
}
.set-window--zoom { width: 94vw; height: 92vh; max-width: 94vw; max-height: 92vh; }
.set-lights { position: absolute; top: 14px; right: 16px; z-index: 5; }
.set-close { display: none; }
.set-pop-enter-active, .set-pop-leave-active { transition: opacity var(--md-sys-motion-standard), transform var(--md-sys-motion-standard); }
.set-pop-enter-from, .set-pop-leave-to { opacity: 0; transform: scale(0.96); }

.set-layout { display: flex; flex: 1; min-height: 0; }
/* 左侧菜单：surfaceContainer + secondaryContainer active indicator。 */
.set-menu {
  width: 188px; flex: none; box-sizing: border-box; padding: 18px 10px;
  background: var(--md-sys-color-surface-container); border-right: 1px solid var(--md-sys-color-outline-variant);
  display: flex; flex-direction: column; gap: 4px;
}
.set-user { display: flex; align-items: center; gap: 10px; padding: 0 8px 16px; }
.set-user__avatar {
  width: 40px; height: 40px; border-radius: var(--md-sys-shape-corner-full);
  background: var(--md-sys-color-surface-variant); color: var(--md-sys-color-on-surface-variant);
  display: flex; align-items: center; justify-content: center; font: var(--md-sys-typescale-title-medium);
}
/* 已登录：primary 头像；未登录游客为 surfaceVariant。 */
.set-user__avatar--signed { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.set-user__name { font: var(--md-sys-typescale-title-medium); color: var(--md-sys-color-on-surface); }
.set-menu__item {
  display: flex; align-items: center; gap: 9px; width: 100%; min-height: 48px;
  border: 0; background: transparent; border-radius: var(--md-sys-shape-corner-medium); cursor: pointer;
  padding: 0 12px; font-size: 16px; color: var(--md-sys-color-on-surface-variant); text-align: left;
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.set-menu__item:hover { background: var(--md-sys-state-hover); }
.set-menu__item:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.set-menu__item--active {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container); font-weight: 600;
}
.set-menu__item--active :deep(svg) { color: var(--md-sys-color-primary); }

/* 右侧内容 */
.settings-body {
  flex: 1; min-width: 0; box-sizing: border-box; padding: 20px 24px;
  overflow-y: auto; display: flex; flex-direction: column; gap: 14px;
  background: var(--md-sys-color-surface-container-lowest);
}
.set-title { font: var(--md-sys-typescale-title-medium); color: var(--md-sys-color-on-surface); margin-bottom: 4px; }
.set-section { border-bottom: 1px solid var(--md-sys-color-outline-variant); padding-bottom: 12px; }
.set-label { font: var(--md-sys-typescale-label-large); color: var(--md-sys-color-on-surface-variant); margin-bottom: 8px; }
.set-label--group { font: var(--md-sys-typescale-title-medium); color: var(--md-sys-color-on-surface); margin-top: 14px; }
.wallpaper-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 7px; }
.wallpaper-item {
  height: 56px; border-radius: var(--md-sys-shape-corner-medium); border: 2px solid transparent; cursor: pointer;
  color: #fff; font: var(--md-sys-typescale-label-large); text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
  display: flex; align-items: flex-end; justify-content: center; padding-bottom: 4px;
}
.wallpaper-item:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.wallpaper-item--active { border-color: var(--md-sys-color-primary); }
/* Bing 近 8 天照片网格：400x240 缩略图铺满、右下角日期角标 */
.wallpaper-grid--bing { margin-top: 8px; }
.wallpaper-item--photo {
  background-size: cover; background-position: center; background-color: #2a2b31;
  justify-content: flex-end; align-items: flex-end; padding: 0 0 4px 6px;
}
.wallpaper-item--photo span { font-size: 10px; opacity: 0.92; }
.set-row { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
.set-row--switch {
  align-items: center; justify-content: space-between;
  border-bottom: 1px solid #f0f2f5; padding: 11px 2px; flex-wrap: nowrap;
}
.switch-label { font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-on-surface); }
/* M3 switch：52×32 轨道、24 拇指；关闭 surfaceVariant，开启 primary。 */
.ios-switch {
  width: 52px; height: 32px; border-radius: var(--md-sys-shape-corner-full); border: 0; cursor: pointer; position: relative;
  background: var(--md-sys-color-surface-variant); transition: background-color var(--md-sys-motion-standard); flex: none;
}
.ios-switch::after {
  content: ''; position: absolute; top: 4px; left: 4px; width: 24px; height: 24px;
  border-radius: 50%; background: var(--md-sys-color-on-surface);
  transition: transform var(--md-sys-motion-emphasized), background-color var(--md-sys-motion-standard);
}
.ios-switch:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.ios-switch--on { background: var(--md-sys-color-primary); }
.ios-switch--on::after { transform: translateX(20px); background: var(--md-sys-color-on-primary); }
/* 日期字体颜色色点 */
.color-dots { display: flex; align-items: center; gap: 7px; }
.color-dot {
  width: 20px; height: 20px; border-radius: 6px; border: 2px solid #e5e8ed; cursor: pointer; padding: 0;
  background: conic-gradient(#ccc, #fff); /* 空 = 默认（无自定义颜色） */
}
.color-dot--active { border-color: var(--md-sys-color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--md-sys-color-primary) 20%, transparent); }
.color-picker { width: 22px; height: 24px; border: 0; background: transparent; cursor: pointer; padding: 0; }
/* 时间日期预览卡（对齐截图深色圆角卡） */
.clock-preview {
  border-radius: 14px; padding: 18px 12px; margin: 8px 0 12px;
  background: linear-gradient(135deg, #1e293b, #0f172a);
  display: flex; justify-content: center;
}
/* 壁纸设置（对齐截图：大预览图 + 在线壁纸/恢复默认） */
.wallpaper-preview {
  height: 200px; border-radius: var(--md-sys-shape-corner-large); margin-bottom: 14px;
  border: 1px solid var(--md-sys-color-outline-variant); box-shadow: var(--md-sys-elevation-1);
}
.wallpaper-actions { display: flex; justify-content: center; gap: 12px; margin-bottom: 14px; }
.wallpaper-btn {
  min-width: 112px; min-height: 40px; padding: 0 18px; border: 1px solid var(--md-sys-color-outline);
  border-radius: var(--md-sys-shape-corner-full);
  background: transparent; color: var(--md-sys-color-on-surface);
  font: var(--md-sys-typescale-label-large); cursor: pointer;
  transition: background-color var(--md-sys-motion-standard), border-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.wallpaper-btn:hover { background: var(--md-sys-state-hover); border-color: var(--md-sys-color-primary); color: var(--md-sys-color-primary); }
.wallpaper-btn:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.wallpaper-btn--primary, .wallpaper-btn--open {
  background: var(--md-sys-color-primary); border-color: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary);
}
.wallpaper-btn--primary:hover, .wallpaper-btn--open:hover {
  background: color-mix(in srgb, var(--md-sys-color-primary) 88%, var(--md-sys-color-on-primary));
  color: var(--md-sys-color-on-primary);
}
/* 关于 - 隐私政策 */
.about-privacy {
  margin-top: 10px; max-width: 420px; font-size: 11.5px; color: #9099a8;
  line-height: 1.7; text-align: center; border-top: 1px solid #edf0f4; padding-top: 10px;
}
/* 关于 */
.about-card { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 18px 0 8px; }
.about-logo {
  width: 52px; height: 52px; border-radius: var(--md-sys-shape-corner-large);
  background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary);
  display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 800;
}
.about-name { font: var(--md-sys-typescale-title-medium); color: var(--md-sys-color-on-surface); }
.about-desc { font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-on-surface-variant); text-align: center; max-width: 360px; line-height: 1.6; }
.about-meta { display: flex; flex-direction: column; align-items: center; gap: 4px; font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-outline); margin-top: 6px; }
.about-meta a { color: var(--md-sys-color-primary); text-decoration: none; }

.ghost-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  min-height: 40px; padding: 0 16px; border: 1px solid var(--md-sys-color-outline);
  background: transparent; border-radius: var(--md-sys-shape-corner-full);
  cursor: pointer; font: var(--md-sys-typescale-label-large); color: var(--md-sys-color-on-surface);
  transition: background-color var(--md-sys-motion-standard), border-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.ghost-btn:hover { background: var(--md-sys-state-hover); border-color: var(--md-sys-color-primary); color: var(--md-sys-color-primary); }
.ghost-btn:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.ghost-btn--active { border-color: var(--md-sys-color-primary); color: var(--md-sys-color-primary); }
.ghost-btn--danger { color: var(--md-sys-color-error); border-color: var(--md-sys-color-error); }
.ghost-btn--danger:hover { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); border-color: var(--md-sys-color-error); }
.slider-row { display: grid; grid-template-columns: 92px 1fr 44px; align-items: center; gap: 8px; margin-bottom: 8px; font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-on-surface); }
.slider-row--wide { grid-template-columns: 92px 1fr 44px; max-width: 420px; }
.slider-row em { font-style: normal; color: var(--md-sys-color-outline); text-align: right; font: var(--md-sys-typescale-label-large); }
.slider-row input[type=range] { width: 100%; accent-color: var(--md-sys-color-primary); }
.mode-switch { display: flex; gap: 4px; flex-wrap: wrap; }
.mode-switch--cols button { min-width: 40px; }
/* 左右切换（侧栏位置、个人中心位置） */
.mode-switch--lr { align-items: center; }
.lr-label { font: var(--md-sys-typescale-label-large); color: var(--md-sys-color-outline); padding: 0 2px; }
.lr-label:first-child { color: var(--md-sys-color-primary); }
.layout-hint { font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-outline); line-height: 1.5; margin-top: 2px; }
.mode-switch button {
  border: 1px solid var(--md-sys-color-outline); background: transparent;
  border-radius: var(--md-sys-shape-corner-full); min-height: 36px; padding: 0 12px;
  cursor: pointer; font: var(--md-sys-typescale-label-large); color: var(--md-sys-color-on-surface);
  transition: background-color var(--md-sys-motion-standard), border-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.mode-switch button:hover { background: var(--md-sys-state-hover); }
.mode-switch button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.mode-switch button.active {
  border-color: transparent; color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}
.dock-list { display: flex; flex-direction: column; gap: 4px; max-height: 132px; overflow-y: auto; margin-top: 6px; }
.dock-row { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.dock-row img { width: 20px; height: 20px; border-radius: 6px; object-fit: cover; }
.dock-row__title { font-weight: 600; min-width: 56px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dock-row__host { flex: 1; color: #9099a8; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dock-row__del { border: 0; background: transparent; color: #e34d59; cursor: pointer; display: flex; padding: 2px; }
.dock-add { display: flex; gap: 6px; margin-top: 8px; }
.feedback { font-size: 11px; color: #0a8756; }
/* 账号与云同步卡片 */
.account-card {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin: 6px 0 8px; padding: 12px 16px; border-radius: var(--md-sys-shape-corner-large);
  background: var(--md-sys-color-surface-container);
}
.account-status { display: flex; align-items: center; gap: 8px; min-width: 0; }
.account-dot {
  width: 8px; height: 8px; flex: none; border-radius: 50%;
  background: var(--md-sys-color-outline);
}
.account-status--on .account-dot { background: var(--md-sys-color-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent); }
.account-text { font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-on-surface-variant); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.set-hint { font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-outline); line-height: 1.6; }

@media (max-width: 720px) {
  .set-window { width: 96vw; height: 92vh; }
  .set-menu { width: 140px; }
}

/* 紧凑窗口：M3 full-screen dialog。菜单从侧栏改为顶部横向可滚动导航。 */
@media (max-width: 640px) {
  .set-overlay { padding: 0; }
  .set-window {
    width: 100vw; max-width: 100vw; height: 100dvh; max-height: 100dvh;
    border-radius: 0; border: 0; box-shadow: none;
  }
  .set-window--zoom { width: 100vw; height: 100dvh; max-width: 100vw; max-height: 100dvh; }
  .set-layout { flex-direction: column; }
  .set-lights { display: none; }
  .set-close {
    display: inline-flex; align-items: center; justify-content: center;
    position: absolute; top: 8px; right: 8px; z-index: 20;
    width: 40px; height: 40px; border: 0; border-radius: var(--md-sys-shape-corner-full);
    background: transparent; color: var(--md-sys-color-on-surface-variant);
    font-size: 18px; cursor: pointer;
  }
  .set-close:hover { background: var(--md-sys-state-hover); }
  .set-close:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
  .set-menu {
    width: 100%; flex-direction: row; align-items: center;
    gap: 2px; padding: 8px 60px 8px 8px;
    border-right: 0; border-bottom: 1px solid var(--md-sys-color-outline-variant);
    overflow-x: auto; scrollbar-width: none;
  }
  .set-menu::-webkit-scrollbar { display: none; }
  .set-user { padding: 0 4px 0 0; flex: none; }
  .set-user__avatar { width: 32px; height: 32px; }
  .set-user__name { display: none; }
  .set-menu__item {
    width: auto; flex: none; min-height: 40px; padding: 0 8px;
    gap: 6px; font-size: 14px; white-space: nowrap;
  }
  .settings-body { padding: 16px; }
}
</style>
