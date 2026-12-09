<script setup lang="ts">
/**
 * WeTab 骨架【区域2：左侧贴边图标栏 + 分类菜单】——对齐 WeTab/截图：
 *  - 52px 窄栏贴住屏幕左缘，深色半透明毛玻璃；
 *  - 分类菜单：图标 + 下方名称（截图样式），单击切换画布，长按/右键弹「编辑分类/删除分类」；
 *  - 「+」= 弹出「分类图标 + 分类名称 + 保存」创建面板（截图样式，不直接创建）；
 *  - 编辑分类 = 同一面板的编辑态，可调整图标与名称。
 * flyout（分类菜单）：该分类下的网址列表（点击直达）+ 重命名 / 删除 / 组件市场 / 导入导出。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  AddIcon, BookmarkIcon, BrowseIcon, CameraIcon, ChatIcon, CityIcon, CloseIcon,
  CloudIcon, CodeIcon, CompassIcon, DashboardIcon, DeleteIcon, DownloadIcon,
  EarthIcon, EditIcon, EducationIcon, FilmIcon, GamepadIcon, GiftIcon, HeartIcon,
  HomeIcon, ImageIcon, InternetIcon, LaptopIcon, MusicIcon, PaletteIcon,
  PlayCircleIcon, RobotIcon, RocketIcon, SecuredIcon, ServiceIcon, SettingIcon,
  ShopIcon, StarIcon, ToolsIcon, UploadIcon, WalletIcon, WorkIcon,
} from '@/ui/icons'
import type { Component } from 'vue'
import type { NavBoard } from '../types.ts'
import { createLongPress } from '../useLongPress.ts'

const props = defineProps<{
  boards: NavBoard[]
  activeBoardId: string
  cloudStatus: string
  /** 登录者展示名（昵称/邮箱）；空 = 未登录，品牌位回退 Also Logo */
  accountName?: string
}>()

const emit = defineEmits<{
  (e: 'switch-board', id: string): void
  (e: 'add-board', name: string, icon?: string): void
  (e: 'rename-board', id: string, name: string, icon?: string): void
  (e: 'remove-board', id: string): void
  (e: 'open-market'): void
  (e: 'open-settings'): void
  (e: 'open-url', url: string): void
  (e: 'account'): void
  (e: 'export'): void
  (e: 'import', text: string): void
}>()

/**
 * 分类图标目录（创建/编辑面板的图标网格）：key 持久化到 NavBoard.icon。
 * 顺序对齐截图：首页/AI/娱乐/工具/办公/游戏 + 生活与行业常用图标。
 */
const BOARD_ICONS: Array<{ key: string; icon: Component }> = [
  { key: 'home', icon: HomeIcon },
  { key: 'ai', icon: DashboardIcon },
  { key: 'ent', icon: PlayCircleIcon },
  { key: 'tool', icon: ToolsIcon },
  { key: 'office', icon: WorkIcon },
  { key: 'game', icon: GamepadIcon },
  { key: 'shop', icon: ShopIcon },
  { key: 'chat', icon: ChatIcon },
  { key: 'service', icon: ServiceIcon },
  { key: 'book', icon: BookmarkIcon },
  { key: 'edu', icon: EducationIcon },
  { key: 'star', icon: StarIcon },
  { key: 'secured', icon: SecuredIcon },
  { key: 'image', icon: ImageIcon },
  { key: 'music', icon: MusicIcon },
  { key: 'film', icon: FilmIcon },
  { key: 'gift', icon: GiftIcon },
  { key: 'code', icon: CodeIcon },
  { key: 'palette', icon: PaletteIcon },
  { key: 'heart', icon: HeartIcon },
  { key: 'compass', icon: CompassIcon },
  { key: 'earth', icon: EarthIcon },
  { key: 'city', icon: CityIcon },
  { key: 'laptop', icon: LaptopIcon },
  { key: 'robot', icon: RobotIcon },
  { key: 'rocket', icon: RocketIcon },
  { key: 'wallet', icon: WalletIcon },
  { key: 'camera', icon: CameraIcon },
  { key: 'internet', icon: InternetIcon },
  { key: 'cloud', icon: CloudIcon },
]
const ICON_MAP = new Map(BOARD_ICONS.map((it) => [it.key, it.icon]))

/** 分类名 -> 兜底图标（未设置 icon 时按名称规则匹配）。 */
const NAME_RULES: Array<[RegExp, string]> = [
  [/首页|主页|常用/, 'home'],
  [/ai|智能/i, 'ai'],
  [/娱乐|影音|视频|音乐|影视/, 'ent'],
  [/工具/, 'tool'],
  [/办公|工作/, 'office'],
  [/游戏/, 'game'],
  [/购物|电商/, 'shop'],
  [/学习|教育/, 'edu'],
]
function iconOf(board: NavBoard): Component {
  const key = board.icon || NAME_RULES.find(([re]) => re.test(board.name))?.[1] || 'book'
  return ICON_MAP.get(key) ?? BookmarkIcon
}

/* ---------- 分类菜单 flyout ---------- */
const flyoutBoardId = ref<string | null>(null)
const flyoutBoard = computed<NavBoard | null>(
  () => props.boards.find((b) => b.id === flyoutBoardId.value) ?? null,
)
/** 分类里的网址卡片（flyout 列表展示）。 */
const flyoutLinks = computed(() =>
  (flyoutBoard.value?.cards ?? []).filter((c) => c.kind === 'link'),
)

/**
 * 交互约定：单击分类 = 只切换画布，不弹任何菜单；
 * 长按/右键分类 = 弹出「编辑分类 / 删除分类」两项小菜单；
 * 「编辑分类」打开创建面板的编辑态（可调图标与名称）。
 */
function clickBoard(board: NavBoard): void {
  closeBoardPanel()
  emit('switch-board', board.id)
}

/* ---------- 长按/右键分类：仅两项的小菜单 ---------- */
const ctxMenu = ref<{ x: number; y: number; board: NavBoard } | null>(null)
function showBoardCtx(x: number, y: number, board: NavBoard): void {
  const w = typeof window !== 'undefined' ? window.innerWidth : x
  const h = typeof window !== 'undefined' ? window.innerHeight : y
  ctxMenu.value = { x: Math.min(x, w - 150), y: Math.min(y, h - 110), board }
}
const boardLongPress = createLongPress((x, y, board: NavBoard) => {
  showBoardCtx(x, y, board)
})
function openBoardCtx(e: MouseEvent, board: NavBoard): void {
  showBoardCtx(e.clientX, e.clientY, board)
}
function editCategory(): void {
  if (!ctxMenu.value) return
  const board = ctxMenu.value.board
  ctxMenu.value = null
  openBoardPanel(board)
}
function removeCategory(): void {
  if (!ctxMenu.value) return
  removeBoardById(ctxMenu.value.board.id)
}
function removeBoardById(id: string): void {
  if (props.boards.length <= 1) return // 至少保留一个分类
  emit('remove-board', id)
  flyoutBoardId.value = null
  ctxMenu.value = null
}
/** 菜单打开时点外部/按 Esc 关闭。 */
function onWindowPointerDown(e: PointerEvent): void {
  const target = e.target as HTMLElement
  if (ctxMenu.value && !target.closest('.rail-ctx')) ctxMenu.value = null
  if (panelOpen.value && !target.closest('.rail-board-panel') && !target.closest('.rail-item--add')) {
    panelOpen.value = false
  }
}
function onWindowKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    ctxMenu.value = null
    panelOpen.value = false
  }
}
onMounted(() => {
  window.addEventListener('pointerdown', onWindowPointerDown, true)
  window.addEventListener('keydown', onWindowKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onWindowPointerDown, true)
  window.removeEventListener('keydown', onWindowKey)
})

/* ---------- 分类创建/编辑面板（对齐截图：分类图标网格 + 分类名称 + 保存） ---------- */
const panelOpen = ref(false)
const panelMode = ref<'create' | 'edit'>('create')
const panelIcon = ref('')
const panelName = ref('')
/** 编辑面板操作的目标分类。 */
let panelTarget: NavBoard | null = null

/** 「+」= 打开创建面板（选图标 + 填名称 + 保存）。 */
function openCreatePanel(): void {
  panelMode.value = 'create'
  panelTarget = null
  panelIcon.value = ''
  panelName.value = ''
  panelOpen.value = true
}
/** 编辑分类：打开同一面板的编辑态。 */
function openBoardPanel(board: NavBoard): void {
  panelMode.value = 'edit'
  panelTarget = board
  panelIcon.value = board.icon ?? ''
  panelName.value = board.name
  panelOpen.value = true
}
function closeBoardPanel(): void {
  panelOpen.value = false
  panelTarget = null
}
function submitPanel(): void {
  const name = panelName.value.trim()
  const icon = panelIcon.value || undefined
  if (panelMode.value === 'create') {
    emit('add-board', name, icon)
  } else if (panelTarget) {
    emit('rename-board', panelTarget.id, name || panelTarget.name, icon)
  }
  closeBoardPanel()
}

function startRename(): void {
  if (!flyoutBoard.value) return
  openBoardPanel(flyoutBoard.value)
}

function removeBoard(): void {
  if (!flyoutBoard.value || props.boards.length <= 1) return
  emit('remove-board', flyoutBoard.value.id)
  flyoutBoardId.value = null
}

const importInput = ref<HTMLInputElement | null>(null)
async function onImportFile(e: Event): Promise<void> {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  emit('import', await file.text())
  ;(e.target as HTMLInputElement).value = ''
}
</script>

<template>
  <aside class="wt-rail" aria-label="导航分类栏" @wheel.stop>
    <!-- 顶部品牌位：已登录显示登录者名字首字头像，未登录回退 Also Logo；点击查看账号/登录 -->
    <button
      type="button"
      class="rail-brand"
      :aria-label="props.accountName ? `${props.accountName}，查看账号` : '登录账号'"
      :title="props.accountName ? `${props.accountName}（点击查看账号）` : '点击登录'"
      @click="emit('account')"
    >{{ props.accountName ? props.accountName.trim().charAt(0).toUpperCase() : 'A' }}</button>

    <!-- 分类菜单（= 画布列表）：图标 + 下方名称 -->
    <nav class="rail-menu">
      <button
        v-for="board in boards"
        :key="board.id"
        class="rail-item"
        :class="{
          'rail-item--active': board.id === activeBoardId,
          'rail-item--open': board.id === flyoutBoardId,
        }"
        type="button"
        :aria-current="board.id === activeBoardId ? 'page' : undefined"
        :aria-label="`${board.name}（长按编辑或删除）`"
        :title="`${board.name}（长按编辑/删除）`"
        @click="clickBoard(board)"
        @pointerdown="boardLongPress.start($event, board)"
        @pointermove="boardLongPress.move"
        @pointerup="boardLongPress.cancel"
        @pointerleave="boardLongPress.cancel"
        @pointercancel="boardLongPress.cancel"
        @click.capture="boardLongPress.suppressClick($event)"
        @contextmenu.prevent="openBoardCtx($event, board)"
      >
        <component :is="iconOf(board)" size="20px" />
        <span class="rail-item__label">{{ board.name }}</span>
      </button>
      <button
        class="rail-item rail-item--add"
        :class="{ 'rail-item--active': panelOpen && panelMode === 'create' }"
        type="button"
        aria-label="新建分类"
        title="新建分类"
        @click="openCreatePanel"
      >
        <component :is="panelOpen && panelMode === 'create' ? CloseIcon : AddIcon" size="20px" />
        <span class="rail-item__label">添加</span>
      </button>
    </nav>

    <!-- 底部：设置（账号入口在顶部品牌位头像） -->
    <div class="rail-foot">
      <button class="rail-item" type="button" aria-label="打开设置" title="设置" @click="emit('open-settings')">
        <SettingIcon size="20px" />
      </button>
    </div>
  </aside>

  <!-- 长按/右键分类的小菜单：只有编辑与删除两项 -->
  <transition name="fly">
    <div
      v-if="ctxMenu"
      class="rail-ctx"
      role="menu"
      aria-label="分类操作"
      :style="{ left: `${ctxMenu.x}px`, top: `${ctxMenu.y}px` }"
      @contextmenu.prevent
    >
      <button class="rail-ctx__item" type="button" @click="editCategory"><EditIcon size="13px" /> 编辑分类</button>
      <button
        class="rail-ctx__item rail-ctx__item--danger"
        type="button"
        :disabled="boards.length <= 1"
        :title="boards.length <= 1 ? '至少保留一个分类' : undefined"
        @click="removeCategory"
      ><DeleteIcon size="13px" /> 删除分类</button>
    </div>
  </transition>

  <!-- 分类创建/编辑面板（对齐截图：分类图标 + 分类名称 + 保存） -->
  <transition name="fly">
    <section v-if="panelOpen" class="rail-board-panel" aria-label="分类设置" @contextmenu.prevent @wheel.stop>
      <div class="panel-title">分类图标</div>
      <div class="panel-icons">
        <button
          v-for="item in BOARD_ICONS"
          :key="item.key"
          class="panel-icon"
          :class="{ 'panel-icon--active': panelIcon === item.key }"
          :title="item.key"
          type="button"
          @click="panelIcon = panelIcon === item.key ? '' : item.key"
        >
          <component :is="item.icon" size="19px" />
        </button>
      </div>
      <div class="panel-title">分类名称</div>
      <input
        v-model="panelName"
        class="panel-input"
        :placeholder="panelMode === 'create' ? '请填写分类名称' : '修改分类名称'"
        aria-label="分类名称"
        maxlength="12"
        @keyup.enter="submitPanel"
      />
      <button class="panel-save" type="button" @click="submitPanel">保存</button>
    </section>
  </transition>

  <!-- 分类菜单 flyout（贴栏弹出） -->
  <transition name="fly">
    <section v-if="flyoutBoard" class="wt-flyout" role="menu" aria-label="分类菜单" @wheel.stop>
      <header class="fly-head">
        <span class="fly-title">{{ flyoutBoard.name }}</span>
        <span class="fly-count">{{ flyoutBoard.cards.length }} 个卡片</span>
        <button class="fly-btn" type="button" aria-label="编辑分类" title="编辑分类（名称与图标）" @click="startRename"><EditIcon size="13px" /></button>
        <button
          v-if="boards.length > 1"
          class="fly-btn fly-btn--danger"
          type="button"
          aria-label="删除分类"
          title="删除分类"
          @click="removeBoard"
        ><DeleteIcon size="13px" /></button>
        <button class="fly-btn fly-btn--close" type="button" aria-label="收起分类菜单" title="收起" @click="flyoutBoardId = null">
          <CloseIcon size="13px" />
        </button>
      </header>

      <!-- 分类内网址列表 -->
      <div class="fly-links">
        <button
          v-for="card in flyoutLinks"
          :key="card.id"
          class="fly-link"
          type="button"
          :title="card.title"
          @click="emit('open-url', (card.data as { url: string }).url)"
        >
          <img
            v-if="(card.data as { favicon?: string }).favicon"
            :src="(card.data as { favicon?: string }).favicon"
            alt=""
          />
          <span v-else class="fly-link__letter">{{ card.title.charAt(0).toUpperCase() }}</span>
          <span class="fly-link__name">{{ card.title }}</span>
        </button>
        <p v-if="!flyoutLinks.length" class="fly-empty">该分类还没有网址，去组件市场添加</p>
      </div>

      <!-- 分类菜单底部操作 -->
      <footer class="fly-foot">
        <button class="fly-action" type="button" @click="emit('open-market')">
          <BrowseIcon size="13px" /> 组件市场
        </button>
        <button class="fly-action" type="button" @click="emit('export')">
          <DownloadIcon size="13px" /> 导出
        </button>
        <button class="fly-action" type="button" @click="importInput?.click()">
          <UploadIcon size="13px" /> 导入
        </button>
        <input ref="importInput" type="file" accept="application/json,.json" hidden @change="onImportFile" />
      </footer>
    </section>
  </transition>
</template>

<style scoped>
/* M3 Navigation Rail：贴边 surfaceContainerHigh，active indicator 用 primaryContainer。 */
.wt-rail {
  position: fixed; left: 0; top: 0; bottom: 0; z-index: 45;
  width: 72px; box-sizing: border-box;
  display: flex; flex-direction: column; align-items: center;
  padding: 10px 0 12px; gap: 8px;
  background: var(--nav-glass-bg);
  border-right: 1px solid var(--nav-glass-border);
  box-shadow: var(--nav-glass-shadow);
  backdrop-filter: blur(28px) saturate(180%);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  transition: left var(--md-sys-motion-emphasized), transform var(--md-sys-motion-emphasized);
}
/* 侧栏位置（设置-主题标签）：右侧时整栏翻转 */
:global(.nav-page--rail-right) .wt-rail {
  left: auto; right: 0;
  border-right: 0; border-left: 1px solid var(--nav-glass-border);
}
/* 侧栏自动隐藏：默认贴边收起，鼠标移到左缘/栏上滑出 */
:global(.nav-page--rail-autohide) .wt-rail { left: -73px; }
:global(.nav-page--rail-autohide.rail-right) .wt-rail { left: auto; right: -73px; }
:global(.nav-page--rail-autohide) .wt-rail:hover { left: 0; }
:global(.nav-page--rail-autohide.rail-right) .wt-rail:hover { left: auto; right: 0; }

.rail-brand {
  width: 40px; height: 40px; flex: none; padding: 0; border: 0;
  border-radius: var(--nav-shape-md); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  background: var(--nav-primary); color: var(--nav-on-primary);
  font: var(--md-sys-typescale-title-medium);
  box-shadow: var(--nav-elevation-1);
  transition: transform var(--md-sys-motion-standard), box-shadow var(--md-sys-motion-standard);
}
.rail-brand:hover { transform: scale(1.04); box-shadow: var(--nav-elevation-2); }
.rail-brand:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }
.rail-menu {
  flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none;
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 6px 0; width: 100%;
}
.rail-menu::-webkit-scrollbar { display: none; }
/* 图标 + 下方名称：宽度足够，active indicator 用 primaryContainer。 */
.rail-item {
  width: 62px; min-height: 56px; flex: none; border: 0; border-radius: var(--nav-shape-lg); cursor: pointer;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  background: transparent; color: var(--nav-text-2);
  padding: 4px 0;
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.rail-item:hover { background: var(--nav-state-hover); color: var(--nav-text); }
.rail-item:active { background: var(--nav-state-pressed); }
.rail-item:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: -2px; }
.rail-item--active,
.rail-item--open {
  background: var(--nav-primary-container); color: var(--nav-on-primary-container);
}
.rail-item--active :deep(svg),
.rail-item--open :deep(svg) { color: var(--nav-primary); }
.rail-item__label {
  font-size: 16px; line-height: 1.15; max-width: 58px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: inherit; opacity: 0.9; pointer-events: none;
}
.rail-item--add { color: var(--nav-text-3); border: 1px dashed var(--nav-outline); }
.rail-item--add:hover { border-color: var(--nav-primary); color: var(--nav-primary); }
.rail-foot { display: flex; flex-direction: column; align-items: center; gap: 6px; flex: none; }

/* 分类创建/编辑面板：M3 popover surface。 */
.rail-board-panel {
  position: fixed; left: 78px; top: 40%; z-index: 200;
  width: 300px; box-sizing: border-box; padding: 16px;
  border-radius: var(--nav-shape-lg);
  background: var(--nav-surface);
  border: 1px solid var(--nav-outline);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  box-shadow: var(--nav-elevation-3);
  color: var(--nav-text);
}
.panel-title { font: var(--md-sys-typescale-label-large); color: var(--nav-text-2); margin-bottom: 8px; }
.panel-icons {
  display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px;
  margin-bottom: 12px; max-height: 168px; overflow-y: auto;
}
.panel-icon {
  height: 44px; border: 1px solid transparent; border-radius: var(--nav-shape-md); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  background: color-mix(in srgb, var(--nav-surface-highest) 70%, transparent);
  color: var(--nav-text-2);
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard),
    border-color var(--md-sys-motion-standard);
}
.panel-icon:hover { background: var(--nav-state-hover); color: var(--nav-text); }
.panel-icon:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 1px; }
.panel-icon--active {
  background: var(--nav-primary-container); color: var(--nav-on-primary-container);
  border-color: var(--nav-primary);
}
.panel-input {
  width: 100%; box-sizing: border-box; border: 1px solid var(--nav-outline);
  border-radius: var(--nav-shape-md);
  min-height: 48px; padding: 0 12px; font: var(--md-sys-typescale-body-large); outline: 0;
  background: var(--nav-surface-highest); color: var(--nav-text); margin-bottom: 12px;
}
.panel-input::placeholder { color: var(--nav-text-3); }
.panel-input:focus { border-color: var(--nav-primary); box-shadow: 0 0 0 1px var(--nav-primary); }
.panel-save {
  width: 100%; min-height: 48px; border: 0; border-radius: var(--nav-shape-full); cursor: pointer;
  background: var(--nav-primary); color: var(--nav-on-primary);
  font: var(--md-sys-typescale-label-large);
  transition: background-color var(--md-sys-motion-standard), box-shadow var(--md-sys-motion-standard);
}
.panel-save:hover { background: color-mix(in srgb, var(--nav-primary) 88%, var(--nav-on-primary)); }

/* 分类菜单 flyout：M3 menu surface。 */
.wt-flyout {
  position: fixed; left: 78px; top: 12px; z-index: 44;
  width: 260px; max-height: calc(100vh - 24px);
  box-sizing: border-box; display: flex; flex-direction: column;
  padding: 12px; gap: 10px;
  border-radius: var(--nav-shape-lg);
  background: var(--nav-surface);
  border: 1px solid var(--nav-outline);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  box-shadow: var(--nav-elevation-2);
}
:global(.nav-page--rail-right) .wt-flyout {
  left: auto; right: 78px;
}
.fly-enter-active, .fly-leave-active { transition: opacity 0.16s ease, transform 0.16s ease; }
.fly-enter-from, .fly-leave-to { opacity: 0; transform: translateX(-8px); }

.fly-head { display: flex; align-items: center; gap: 4px; min-height: 40px; }
.fly-title { font: var(--md-sys-typescale-title-medium); color: var(--nav-text); flex: 1; min-width: 0; }
.fly-count { font: var(--md-sys-typescale-label-large); color: var(--nav-text-3); flex: none; }
.fly-btn {
  width: 40px; height: 40px; flex: none; border: 0; border-radius: var(--nav-shape-full); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  background: transparent; color: var(--nav-text-2);
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.fly-btn:hover { background: var(--nav-state-hover); color: var(--nav-primary); }
.fly-btn:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }
.fly-btn--danger:hover { background: var(--nav-error-container); color: var(--nav-on-error-container); }
.fly-btn--close { margin-left: auto; }

.fly-links { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; }
.fly-link {
  display: flex; align-items: center; gap: 9px; min-height: 48px;
  border: 0; background: transparent; border-radius: var(--nav-shape-sm);
  padding: 4px 8px; cursor: pointer; text-align: left;
  transition: background-color var(--md-sys-motion-standard);
}
.fly-link:hover { background: var(--nav-state-hover); }
.fly-link:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 1px; }
.fly-link img, .fly-link__letter {
  width: 28px; height: 28px; flex: none; border-radius: var(--nav-shape-sm); object-fit: cover;
  display: flex; align-items: center; justify-content: center;
}
.fly-link__letter { background: var(--nav-primary-container); color: var(--nav-on-primary-container); font: var(--md-sys-typescale-label-large); }
.fly-link__name {
  font: var(--md-sys-typescale-body-medium); color: var(--nav-text); overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap;
}
.fly-empty { font: var(--md-sys-typescale-body-medium); color: var(--nav-text-3); text-align: center; padding: 14px 0; }

.fly-foot { display: flex; gap: 6px; flex: none; }
.fly-action {
  flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  min-height: 40px; border: 1px solid var(--nav-outline); border-radius: var(--nav-shape-full);
  background: transparent; color: var(--nav-text); font: var(--md-sys-typescale-label-large); cursor: pointer;
  transition: background-color var(--md-sys-motion-standard), border-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.fly-action:hover { border-color: var(--nav-primary); color: var(--nav-primary); background: var(--nav-state-hover); }
.fly-action:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }

/* 长按/右键分类的小菜单：M3 menu。 */
.rail-ctx {
  position: fixed; z-index: 210; min-width: 160px; padding: 6px;
  border-radius: var(--nav-shape-md); border: 1px solid var(--nav-outline);
  background: var(--nav-surface);
  backdrop-filter: blur(22px) saturate(160%); -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: var(--nav-elevation-2);
}
.rail-ctx__item {
  display: flex; align-items: center; gap: 8px; width: 100%; min-height: 48px; text-align: left;
  border: 0; border-radius: var(--nav-shape-sm); background: transparent; color: var(--nav-text);
  padding: 0 12px; cursor: pointer; font: var(--md-sys-typescale-body-medium);
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.rail-ctx__item:hover { background: var(--nav-state-hover); color: var(--nav-primary); }
.rail-ctx__item:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 1px; }
.rail-ctx__item--danger:hover { background: var(--nav-error-container); color: var(--nav-on-error-container); }
.rail-ctx__item:disabled { opacity: 0.45; cursor: not-allowed; }
:global(.nav-page--dark) .rail-ctx,
:global(.nav-page--dark) .rail-board-panel,
:global(.nav-page--dark) .wt-flyout {
  /* 颜色由 m3.css 的暗色角色统一接管，这里不再写死 rgba。 */
  color-scheme: dark;
}

@media (max-width: 860px) {
  .wt-rail { width: 62px; }
  .rail-item { width: 54px; }
  .rail-item__label { font-size: 12px; max-width: 50px; }
  .wt-flyout { left: 68px; width: 220px; }
}
</style>
