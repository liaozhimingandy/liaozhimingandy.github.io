<script setup lang="ts">
/**
 * WeTab 骨架【区域5：组件市场面板】——三个 Tab 对齐 TabPlus 市场布局：
 *  - 在线添加：拉取 web.tabplus.cn/LinkStore 在线标签仓库（105 条，模块级缓存），
 *    顶部搜索 + 分类 chips（系统/全部/智能AI/社交资讯/娱乐/购物/办公/设计/工具/游戏/其他），
 *    卡片网格：图标 + 名称 + 描述 + 已添加徽标 + 打开 + 添加；
 *  - 手动添加：对齐截图表单 —— 网络地址(计数/1000+获取图标)、链接名称(/100)、
 *    网址简介(/200)、文字图标(1~5字)、图片图标(输入+手动上传)、选择标签、
 *    背景颜色色板、更多设置折叠、保存 + 保存并继续；
 *  - 添加小组件：对齐截图大卡 —— 标题/描述居中 + 大预览区 + 🔥热度 + 右下添加。
 * mac 红绿灯：红=关闭 黄=最小化(父级接管) 绿=放大/还原。
 */
import { computed, onMounted, ref, type Component } from 'vue'
import { CheckCircleIcon, ErrorIcon, LinkIcon, LoadingIcon, SearchIcon, UploadIcon } from 'tdesign-icons-vue-next'
import MacTrafficLights from './MacTrafficLights.vue'
import { fetchLinkStore, STORE_CATEGORIES, type StoreCategoryId, type StoreLink } from '../linkStore.ts'
import { resolveFavicon, hostnameOf, normalizeUrl } from '../metadata.ts'
import { WIDGET_DESCRIPTORS, WIDGET_GROUPS, SIZE_TO_GRID, BUILTIN_WIDGET_KINDS, ALL_WIDGET_KINDS, type CardSize, type NavCard, type WidgetKind } from '../types.ts'
import { initialWidgetData } from '../defaults.ts'
import { DESK_CELL_MAX, DESK_GAP, DESK_ROW_HEIGHT } from '../layout.ts'
import { listPublishedWidgets, listSystemWidgets, type WidgetPackage } from '@/services/widgets.ts'
// 实时预览：添加小组件直接渲染真实组件（所见即所得），不再用 emoji 占位图
import LitWidgetCell from './LitWidgetCell.vue'

export type MarketTab = 'online' | 'manual' | 'widgets'

const props = defineProps<{
  /** 画布 + Dock 已存在的 URL（判断「已添加」徽标） */
  existingUrls: string[]
  /** 标签候选：当前画布分类名（手动添加「选择标签」） */
  tags?: string[]
  /** 添加目标：canvas=画布卡片（默认），dock=底部 Dock 常驻 */
  target?: 'canvas' | 'dock'
  /** 初始 Tab（设置里进入 Dock 添加时默认在线选站） */
  initialTab?: MarketTab
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'minimize'): void
  (e: 'add-link', payload: {
    url: string; title?: string; favicon?: string; group?: string
    desc?: string; textIcon?: string; iconBg?: string
    target?: 'canvas' | 'dock'
  }): void
  (e: 'add-widget', kind: WidgetKind): void
  (e: 'install-widget', pkg: WidgetPackage): void
}>()

const TABS: Array<{ id: MarketTab; label: string }> = [
  { id: 'online', label: '在线添加' },
  { id: 'manual', label: '手动添加' },
  { id: 'widgets', label: '添加小组件' },
]
/** Dock 只收网址，不提供小组件 Tab。 */
const visibleTabs = computed(() =>
  props.target === 'dock' ? TABS.filter((t) => t.id !== 'widgets') : TABS,
)
const tab = ref<MarketTab>(props.initialTab ?? 'online')

/** 统一附带添加目标：父级据此分流到画布卡片或底部 Dock。 */
function emitAddLink(payload: {
  url: string; title?: string; favicon?: string; group?: string
  desc?: string; textIcon?: string; iconBg?: string
}): void {
  emit('add-link', { ...payload, target: props.target ?? 'canvas' })
}

// mac 红绿灯：绿点 = 放大 / 还原
const zoomed = ref(false)

// ---- 在线标签仓库 ----
const storeLinks = ref<StoreLink[]>([])
const storeLoading = ref(false)
const storeError = ref('')
const keyword = ref('')
const category = ref<StoreCategoryId>('all')
const justAdded = ref(new Set<string>())

onMounted(async () => {
  storeLoading.value = true
  storeError.value = ''
  try {
    storeLinks.value = await fetchLinkStore()
  } catch (e) {
    storeError.value = e instanceof Error ? e.message : '在线标签加载失败'
  } finally {
    storeLoading.value = false
  }
  // 小组件 Tab 需要公开目录与系统组件；Dock 不展示小组件，不必请求。
  if (props.target !== 'dock') {
    void loadPublishedWidgets()
    void loadSystemWidgets()
  }
})

async function retryStore(): Promise<void> {
  storeLoading.value = true
  storeError.value = ''
  try {
    storeLinks.value = await fetchLinkStore(true)
  } catch (e) {
    storeError.value = e instanceof Error ? e.message : '在线标签加载失败'
  } finally {
    storeLoading.value = false
  }
}

const existing = computed(() => new Set(props.existingUrls))
const isAdded = (link: StoreLink): boolean => existing.value.has(link.url) || justAdded.value.has(link.url)

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return storeLinks.value.filter((l) => {
    if (category.value !== 'all' && l.category !== category.value) return false
    if (!kw) return true
    return `${l.name} ${l.desc} ${l.url}`.toLowerCase().includes(kw)
  })
})

function addStoreLink(link: StoreLink): void {
  if (isAdded(link)) return
  emitAddLink({ url: link.url, title: link.name, favicon: link.icon || undefined })
  justAdded.value.add(link.url)
}

function openStoreLink(link: StoreLink): void {
  window.open(link.url, '_blank', 'noopener,noreferrer')
}

// ---- 手动添加（对齐截图表单） ----
const form = ref({
  url: '',
  name: '',
  desc: '',
  textIcon: '',
  picIcon: '',
  tag: '',
  iconBg: '',
})
const moreOpen = ref(false)
const iconInput = ref<HTMLInputElement | null>(null)
const probing = ref(false)
const hint = ref('')

/** 背景颜色色板（对齐截图：默认 + 白/蓝/黄/红/灰/绿/青/棕/深灰/藏蓝）。 */
const BG_COLORS = ['', '#ffffff', '#2f7bff', '#f5c542', '#f04a44', '#6b6f76', '#3aa257', '#2ab6c9', '#a98457', '#33363d', '#1d4ed8']

/** 「获取图标」：按候选链探测 favicon 并回填图片图标。 */
async function probeIcon(): Promise<void> {
  const normalized = normalizeUrl(form.value.url)
  if (!normalized) {
    hint.value = '请先输入有效网址（需含 http 开头）'
    return
  }
  probing.value = true
  hint.value = ''
  try {
    const found = await resolveFavicon(normalized)
    if (found) {
      form.value.picIcon = found
      hint.value = '已获取图标'
    } else {
      hint.value = '未获取到图标，可手动上传或用文字图标替代'
    }
  } finally {
    probing.value = false
  }
}

/** 手动上传图标：本地图片压缩为 128px dataURL。 */
function onIconFile(e: Event): void {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 128
      canvas.height = 128
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const side = Math.min(img.width, img.height)
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128)
      form.value.picIcon = canvas.toDataURL('image/png')
    }
    img.src = String(reader.result)
  }
  reader.readAsDataURL(file)
  ;(e.target as HTMLInputElement).value = ''
}

function resetForm(keepMeta: boolean): void {
  form.value = {
    url: '', name: '', desc: '', textIcon: '', picIcon: '',
    tag: keepMeta ? form.value.tag : '', iconBg: keepMeta ? form.value.iconBg : '',
  }
  hint.value = ''
}

/** 校验 + 组装 payload；continue=true 时保留标签/背景色便于连续添加。 */
function saveManual(continueAdding: boolean): void {
  const normalized = normalizeUrl(form.value.url)
  if (!normalized) {
    hint.value = '请输入以 http 开头的网址'
    return
  }
  const host = hostnameOf(normalized)
  const f = form.value
  emitAddLink({
    url: normalized,
    title: f.name.trim() || host,
    favicon: f.picIcon.trim() || undefined,
    group: f.tag || undefined,
    desc: f.desc.trim() || undefined,
    textIcon: f.textIcon.trim() || undefined,
    iconBg: f.iconBg || undefined,
  })
  if (continueAdding) {
    form.value.url = ''
    form.value.name = ''
    form.value.desc = ''
    form.value.textIcon = ''
    form.value.picIcon = ''
    hint.value = '已添加，可继续录入'
  } else {
    resetForm(true)
    hint.value = '已添加到画布'
    emit('close')
  }
}

// ---- 添加小组件大卡：内置组件 + 社区已发布组件 ----
const widgetKeyword = ref('')
const publishedWidgets = ref<WidgetPackage[]>([])
const publishedLoading = ref(false)
const publishedError = ref('')
const systemWidgets = ref<WidgetPackage[]>([])
const systemLoading = ref(false)
const systemError = ref('')
/** 社区源码不自动执行：用户点「预览」后才挂载，避免打开市场就运行未审核脚本。 */
const communityPreviewIds = ref<Record<string, boolean>>({})

async function loadPublishedWidgets(): Promise<void> {
  if (publishedLoading.value) return
  publishedLoading.value = true
  publishedError.value = ''
  try {
    publishedWidgets.value = await listPublishedWidgets()
  } catch (e) {
    publishedError.value = e instanceof Error ? e.message : '已发布组件加载失败'
  } finally {
    publishedLoading.value = false
  }
}

async function loadSystemWidgets(): Promise<void> {
  if (systemLoading.value) return
  systemLoading.value = true
  systemError.value = ''
  try {
    systemWidgets.value = await listSystemWidgets()
  } catch (e) {
    systemError.value = e instanceof Error ? e.message : '系统组件加载失败'
  } finally {
    systemLoading.value = false
  }
}

const widgetQuery = computed(() => widgetKeyword.value.trim().toLowerCase())

/** 内置组件只展示时钟 / 下班倒计时 / 天气预报；其余组件由后端系统目录动态提供。 */
const grouped = computed(() =>
  WIDGET_GROUPS.map((g) => ({
    ...g,
    items: WIDGET_DESCRIPTORS.filter((w) => {
      if (!BUILTIN_WIDGET_KINDS.includes(w.kind)) return false
      if (w.group !== g.id) return false
      if (!widgetQuery.value) return true
      return `${w.label} ${w.description}`.toLowerCase().includes(widgetQuery.value)
    }),
  })).filter((g) => g.items.length > 0),
)

/** 系统动态组件按名称、简介、作者、slug、tag 搜索。 */
const filteredSystem = computed(() => {
  if (!widgetQuery.value) return systemWidgets.value
  return systemWidgets.value.filter((pkg) => {
    const haystack = [
      pkg.name, pkg.description, pkg.author_name, pkg.slug,
      pkg.manifest?.tag,
    ].filter(Boolean).join(' ').toLowerCase()
    return haystack.includes(widgetQuery.value)
  })
})

/** 已发布组件按名称、简介、作者、slug、tag 搜索。 */
const filteredPublished = computed(() => {
  if (!widgetQuery.value) return publishedWidgets.value
  return publishedWidgets.value.filter((pkg) => {
    const haystack = [
      pkg.name, pkg.description, pkg.author_name, pkg.slug,
      pkg.manifest?.tag,
    ].filter(Boolean).join(' ').toLowerCase()
    return haystack.includes(widgetQuery.value)
  })
})

const hasWidgetResults = computed(() =>
  grouped.value.length > 0
  || filteredSystem.value.length > 0
  || filteredPublished.value.length > 0,
)

function initials(name: string): string {
  return (name.trim().slice(0, 1) || 'W').toUpperCase()
}

function publishedMeta(pkg: WidgetPackage): string {
  const author = pkg.author_name || '匿名开发者'
  const tag = pkg.manifest?.tag || `also-${pkg.slug}`
  return `${author} · ${tag}`
}

/** 每个组件的预览区渐变（组件自身有底色，这里只作加载瞬间/异常时的兜底背景）。 */
const PREVIEWS: Record<WidgetKind, { bg: string }> = {
  clock: { bg: 'linear-gradient(135deg, #1e293b, #0f172a)' },
  bigclock: { bg: 'linear-gradient(135deg, #26272c, #17181c)' },
  numcn: { bg: 'linear-gradient(135deg, #23242a, #1b1c21)' },
  weather: { bg: 'linear-gradient(135deg, #dbeafe, #ede9fe)' },
  hotsearch: { bg: 'linear-gradient(135deg, #0f172a, #1e3a8a)' },
  note: { bg: 'linear-gradient(135deg, #3f3a25, #1f1c12)' },
  todo: { bg: 'linear-gradient(135deg, #1d3a2a, #12231a)' },
  ai: { bg: 'linear-gradient(135deg, #27264a, #17162f)' },
  folder: { bg: 'linear-gradient(135deg, #273244, #18202c)' },
  anniversary: { bg: 'linear-gradient(135deg, #3d2330, #24141c)' },
  quote: { bg: 'linear-gradient(135deg, #302547, #1c1730)' },
  offwork: { bg: 'linear-gradient(135deg, #40331b, #241c0f)' },
}

/** 预览用真实组件映射（与 NavCard 壳内一致）。 */
const WIDGET_MAP: Record<WidgetKind, Component> = {
  clock: LitWidgetCell,
  bigclock: LitWidgetCell,
  numcn: LitWidgetCell,
  weather: LitWidgetCell,
  hotsearch: LitWidgetCell,
  note: LitWidgetCell,
  anniversary: LitWidgetCell,
  folder: LitWidgetCell,
  todo: LitWidgetCell,
  ai: LitWidgetCell,
  quote: LitWidgetCell,
  offwork: LitWidgetCell,
}

/** 组装预览卡片：尺寸与 data 均与「真实添加」一致 —— 尺寸走 descriptor.defaultSize →
 * SIZE_TO_GRID，data 走 initialWidgetData，保证市场预览 = 添加到画布后的实际效果。 */
function previewCard(kind: WidgetKind, label: string): NavCard {
  const descriptor = WIDGET_DESCRIPTORS.find((d) => d.kind === kind)
  const size: CardSize = descriptor?.defaultSize ?? 'medium'
  const grid = SIZE_TO_GRID[size]
  return { id: `__preview__${kind}`, kind: 'widget', widget: kind, title: label, w: grid.w, h: grid.h, size, data: initialWidgetData(kind) }
}

/** 预览盒尺寸：按画布真实格子像素（单格宽 = DESK_CELL_MAX、行高 = DESK_ROW_HEIGHT、
 * 间距 = DESK_GAP）渲染，再等比缩小装进预览区 —— 比例与画布完全相同。 */
function previewBoxStyleForSize(size: CardSize): Record<string, string> {
  const grid = SIZE_TO_GRID[size]
  const boxW = grid.w * DESK_CELL_MAX + (grid.w - 1) * DESK_GAP
  const boxH = grid.h * DESK_ROW_HEIGHT + (grid.h - 1) * DESK_GAP
  const scale = Math.min(0.92, 122 / boxH, 380 / boxW)
  return {
    width: `${boxW}px`,
    height: `${boxH}px`,
    transform: `scale(${scale})`,
  }
}

function previewBoxStyle(kind: WidgetKind): Record<string, string> {
  return previewBoxStyleForSize(WIDGET_DESCRIPTORS.find((d) => d.kind === kind)?.defaultSize ?? 'medium')
}

/** 系统组件 slug 形如 system-note，可反推内置 kind 以复用真实默认数据。 */
function packageKind(pkg: WidgetPackage): WidgetKind | null {
  if (!pkg.slug.startsWith('system-')) return null
  const kind = pkg.slug.slice('system-'.length) as WidgetKind
  return ALL_WIDGET_KINDS.includes(kind) ? kind : null
}

function packageSize(pkg: WidgetPackage): CardSize {
  const size = pkg.manifest?.defaultSize
  return size === 'small' || size === 'large' ? size : 'medium'
}

/** 动态组件预览卡：只带 packageId/version，源码由 LitWidgetCell 按需从后台加载。 */
function packagePreviewCard(pkg: WidgetPackage, origin: 'system' | 'community'): NavCard {
  const size = packageSize(pkg)
  const grid = SIZE_TO_GRID[size]
  const kind = packageKind(pkg)
  return {
    id: `__preview__${origin}_${pkg.id}`,
    kind: 'widget',
    title: pkg.name,
    w: grid.w,
    h: grid.h,
    size,
    data: kind ? initialWidgetData(kind) : undefined,
    community: {
      packageId: pkg.id,
      version: pkg.latest_version,
      slug: pkg.slug,
      name: pkg.name,
      tag: pkg.manifest?.tag || `also-${pkg.slug}`,
      ...(pkg.description ? { description: pkg.description } : {}),
      ...(pkg.author_name ? { author: pkg.author_name } : {}),
      ...(pkg.manifest?.permissions?.length ? { permissions: pkg.manifest.permissions } : {}),
    },
  }
}

function packagePreviewStyle(pkg: WidgetPackage): Record<string, string> {
  return previewBoxStyleForSize(packageSize(pkg))
}

function packagePreviewBg(pkg: WidgetPackage): string {
  const kind = packageKind(pkg)
  return kind ? PREVIEWS[kind].bg : 'linear-gradient(135deg, #e8f1ff, #f4f7fb)'
}

function canPreview(pkg: WidgetPackage, origin: 'system' | 'community'): boolean {
  if (origin === 'system') return true
  return Boolean(communityPreviewIds.value[pkg.id])
}

function openCommunityPreview(pkg: WidgetPackage): void {
  communityPreviewIds.value = { ...communityPreviewIds.value, [pkg.id]: true }
}
</script>

<template>
  <div class="market-root">
    <div class="market-mask" @click="emit('close')" />
    <aside class="market-panel" :class="{ 'market-panel--zoom': zoomed }" aria-label="组件市场">
      <div class="market-head" :class="{ 'market-head--with-hint': props.target === 'dock' }">
        <!-- Tab：在线添加 / 手动添加 / 添加小组件 -->
        <div class="market-tabs">
          <button
            v-for="t in visibleTabs"
            :key="t.id"
            class="market-tab"
            :class="{ 'market-tab--active': tab === t.id }"
            @click="tab = t.id"
          >{{ t.label }}</button>
        </div>
        <div v-if="props.target === 'dock'" class="market-target-hint">
          添加目标：底部 Dock · 选择网站或手工填写
        </div>
        <!-- mac 红绿灯（对齐截图右上角黄绿红） -->
        <MacTrafficLights
          :zoomed="zoomed"
          @close="emit('close')"
          @minimize="emit('minimize')"
          @zoom="zoomed = !zoomed"
        />
      </div>

      <!-- ============ Tab1 在线添加 ============ -->
      <template v-if="tab === 'online'">
        <div class="market-pane">
          <div class="store-search">
            <SearchIcon size="15px" class="store-search__icon" />
            <input v-model="keyword" placeholder="快捷搜索标签" />
          </div>

          <div class="store-chips">
            <button
              v-for="c in STORE_CATEGORIES"
              :key="c.id"
              class="store-chip"
              :class="{ 'store-chip--active': category === c.id }"
              @click="category = c.id"
            >{{ c.label }}</button>
          </div>

          <!-- 滚动区：只有标签列表滚动，搜索框与分类 chips 固定不动 -->
          <div class="market-scroll">
            <div v-if="storeLoading" class="store-state"><LoadingIcon size="18px" /> 正在加载在线标签…</div>
            <div v-else-if="storeError" class="store-state store-state--error">
              <ErrorIcon size="16px" /> {{ storeError }}
              <button class="store-retry" @click="retryStore">重试</button>
            </div>
            <template v-else>
              <div class="store-grid">
                <div v-for="link in filtered" :key="`${link.id}-${link.url}`" class="store-card">
                  <span class="store-card__icon">
                    <img v-if="link.icon" :src="link.icon" alt="" loading="lazy"
                      @error="($event.target as HTMLImageElement).style.visibility = 'hidden'" />
                  </span>
                  <span class="store-card__meta">
                    <span class="store-card__name" :title="link.name">{{ link.name }}</span>
                    <span class="store-card__desc" :title="link.desc">{{ link.desc || hostnameOf(link.url) }}</span>
                  </span>
                  <span class="store-card__ops">
                    <span v-if="isAdded(link)" class="store-card__added"><CheckCircleIcon size="13px" /> 已添加</span>
                    <button class="store-card__open" :title="`打开 ${link.name}`" @click="openStoreLink(link)">
                      <LinkIcon size="13px" />
                    </button>
                    <button class="store-card__add" :disabled="isAdded(link)" @click="addStoreLink(link)">
                      {{ isAdded(link) ? '已添加' : '添加' }}
                    </button>
                  </span>
                </div>
              </div>
              <div v-if="!filtered.length" class="store-state">没有匹配的标签，换个关键词或分类试试</div>
            </template>
          </div>
        </div>
      </template>

      <!-- ============ Tab2 手动添加（对齐截图表单） ============ -->
      <template v-else-if="tab === 'manual'">
        <div class="market-scroll">
          <div class="manual-form">
          <div class="manual-field">
            <label>网络地址</label>
            <div class="manual-input-wrap">
              <input v-model="form.url" placeholder="请输入含http开头的网址" maxlength="1000" />
              <em class="manual-count">{{ form.url.length }} / 1000</em>
            </div>
            <button class="manual-side-btn" :disabled="probing" @click="probeIcon">{{ probing ? '获取中…' : '获取图标' }}</button>
          </div>

          <div class="manual-field">
            <label>链接名称</label>
            <div class="manual-input-wrap">
              <input v-model="form.name" placeholder="标签名称" maxlength="100" />
              <em class="manual-count">{{ form.name.length }} / 100</em>
            </div>
          </div>

          <div class="manual-field">
            <label>网址简介</label>
            <div class="manual-input-wrap">
              <input v-model="form.desc" placeholder="简单介绍标签（非必填）" maxlength="200" />
              <em class="manual-count">{{ form.desc.length }} / 200</em>
            </div>
          </div>

          <div class="manual-field">
            <label>文字图标</label>
            <div class="manual-input-wrap">
              <input v-model="form.textIcon" placeholder="请输入1-5个字符的图标内容（可选，当标题图标获取不到时,用文字图标代替）" maxlength="5" />
              <em class="manual-count">{{ form.textIcon.length }} / 5</em>
            </div>
          </div>

          <div class="manual-field">
            <label>图片图标</label>
            <div class="manual-input-wrap">
              <input v-model="form.picIcon" placeholder="请上传或粘贴图标地址,支持png,jpg.webp,ico,svg格式" />
            </div>
            <button class="manual-side-btn" @click="iconInput?.click()"><UploadIcon size="13px" /> 手动上传</button>
            <input ref="iconInput" type="file" accept="image/*" hidden @change="onIconFile" />
            <img v-if="form.picIcon" :src="form.picIcon" class="manual-icon-preview" alt="图标预览" />
          </div>

          <div class="manual-field">
            <label>选择标签</label>
            <div class="manual-input-wrap">
              <select v-model="form.tag">
                <option value="">不选择</option>
                <option v-for="t in (tags ?? [])" :key="t" :value="t">{{ t }}</option>
              </select>
            </div>
          </div>

          <div class="manual-field">
            <label>背景颜色</label>
            <div class="manual-colors">
              <button
                v-for="c in BG_COLORS"
                :key="c || 'none'"
                class="manual-color"
                :class="{ 'manual-color--active': form.iconBg === c }"
                :style="c ? { background: c } : undefined"
                :title="c || '默认'"
                @click="form.iconBg = c"
              />
            </div>
          </div>

          <button class="manual-more" @click="moreOpen = !moreOpen">
            更多设置 <span :class="{ 'manual-more--open': moreOpen }">⌄</span>
          </button>
          <div v-if="moreOpen" class="manual-more-body">
            <div class="manual-hint-line">打开方式：新标签页（默认）。</div>
            <div class="manual-hint-line">未填图片图标时按「直连 → 国内源 → 镜像 → Google」自动探测，仍失败则使用文字图标。</div>
          </div>

          <div class="manual-actions">
            <button class="manual-save" @click="saveManual(false)">保存</button>
            <button class="manual-save manual-save--ghost" @click="saveManual(true)">保存并继续</button>
          </div>
          <div v-if="hint" class="manual-hint">{{ hint }}</div>
          </div>
        </div>
      </template>

      <!-- ============ Tab3 添加小组件（内置 + 社区已发布） ============ -->
      <template v-else>
        <div class="market-pane">
          <div class="store-search widget-search">
            <SearchIcon size="15px" class="store-search__icon" />
            <input v-model="widgetKeyword" placeholder="搜索内置组件、社区组件名称 / 作者 / tag；系统组件同样支持" />
          </div>
          <div class="market-scroll">
            <div v-for="group in grouped" :key="group.id" class="widget-section">
              <div class="market-label">{{ group.label }}</div>
              <div class="widget-grid">
                <div v-for="w in group.items" :key="w.kind" class="widget-card">
                  <div class="widget-card__title">{{ w.label }}</div>
                  <div class="widget-card__desc">{{ w.description }}</div>
                  <div class="widget-card__preview" :style="{ background: PREVIEWS[w.kind].bg }">
                    <div class="widget-live" :style="previewBoxStyle(w.kind)">
                      <component :is="WIDGET_MAP[w.kind]" :card="previewCard(w.kind, w.label)" />
                    </div>
                  </div>
                  <div class="widget-card__foot">
                    <span class="widget-card__heat">🔥 {{ w.heat }}</span>
                    <button class="widget-card__add" @click="emit('add-widget', w.kind)">添加</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- 系统动态组件：源码在后端数据库，添加后按 id + version 拉取运行 -->
            <div v-if="systemLoading" class="store-state">
              <LoadingIcon size="18px" /> 正在加载系统组件…
            </div>
            <div v-else-if="systemError" class="store-state store-state--error">
              <ErrorIcon size="16px" /> {{ systemError }}
              <button class="store-retry" @click="loadSystemWidgets">重试</button>
            </div>
            <section v-else-if="filteredSystem.length" class="widget-section">
              <div class="market-label market-label--row">
                <span>更多组件</span>
                <span class="market-label__count">{{ filteredSystem.length }} 个</span>
              </div>
              <div class="widget-grid">
                <div v-for="pkg in filteredSystem" :key="pkg.id" class="widget-card widget-card--published">
                  <div class="widget-card__preview widget-card__preview--remote" :style="{ background: packagePreviewBg(pkg) }">
                    <div class="widget-live" :style="packagePreviewStyle(pkg)">
                      <LitWidgetCell :card="packagePreviewCard(pkg, 'system')" />
                    </div>
                    <span class="pub-status">系统</span>
                  </div>
                  <div class="widget-card__title">{{ pkg.name }}</div>
                  <div class="widget-card__desc pub-desc">{{ pkg.description || '系统组件' }}</div>
                  <div class="pub-meta">{{ publishedMeta(pkg) }}</div>
                  <div class="widget-card__foot">
                    <span class="pub-size">{{ pkg.manifest?.defaultSize || 'medium' }} · v{{ pkg.latest_version }}</span>
                    <button class="widget-card__add" @click="emit('install-widget', pkg)">添加</button>
                  </div>
                </div>
              </div>
            </section>

            <!-- 社区已发布：来自 /v1/widgets/catalog/，只展示公开目录元数据 -->
            <div v-if="publishedLoading" class="store-state">
              <LoadingIcon size="18px" /> 正在加载已发布组件…
            </div>
            <div v-else-if="publishedError" class="store-state store-state--error">
              <ErrorIcon size="16px" /> {{ publishedError }}
              <button class="store-retry" @click="loadPublishedWidgets">重试</button>
            </div>
            <section v-else-if="filteredPublished.length" class="widget-section">
              <div class="market-label market-label--row">
                <span>社区已发布</span>
                <span class="market-label__count">{{ filteredPublished.length }} 个</span>
              </div>
              <div class="widget-grid">
                <div v-for="pkg in filteredPublished" :key="pkg.id" class="widget-card widget-card--published">
                  <div class="widget-card__preview widget-card__preview--remote" :style="{ background: packagePreviewBg(pkg) }">
                    <div v-if="canPreview(pkg, 'community')" class="widget-live" :style="packagePreviewStyle(pkg)">
                      <LitWidgetCell :card="packagePreviewCard(pkg, 'community')" />
                    </div>
                    <div v-else class="community-prompt">
                      <span class="pub-icon">{{ initials(pkg.name) }}</span>
                      <button class="pub-preview-btn" @click="openCommunityPreview(pkg)">预览效果</button>
                    </div>
                    <span class="pub-status">社区</span>
                  </div>
                  <div class="widget-card__title">{{ pkg.name }}</div>
                  <div class="widget-card__desc pub-desc">{{ pkg.description || '作者暂未填写组件简介' }}</div>
                  <div class="pub-meta">{{ publishedMeta(pkg) }}</div>
                  <div class="widget-card__foot">
                    <span class="pub-size">{{ pkg.manifest?.defaultSize || 'medium' }} · v{{ pkg.latest_version }}</span>
                    <button class="widget-card__add" @click="emit('install-widget', pkg)">添加</button>
                  </div>
                </div>
              </div>
            </section>

            <div v-if="!publishedLoading && !hasWidgetResults" class="store-state">
              没有匹配的小组件，换个关键词试试
            </div>
          </div>
        </div>
      </template>
    </aside>
  </div>
</template>

<style scoped>
/* 组件市场：页面居中弹窗（用户要求），mac 红绿灯在右上角 */
.market-root {
  position: fixed; inset: 0; z-index: 60;
  display: flex; align-items: center; justify-content: center;
}
.market-mask { position: absolute; inset: 0; background: rgba(10, 14, 22, 0.34); }
.market-panel {
  position: relative; width: 900px; max-width: 92vw; height: 660px; max-height: 86vh; box-sizing: border-box;
  padding: 14px 16px; overflow: hidden;
  display: flex; flex-direction: column;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.7);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 24px 70px rgba(15, 23, 42, 0.32);
  animation: market-in 0.22s ease;
}
/* Tab 内容面板：撑满剩余高度；内部滚动交给 .market-scroll，头部（Tab/搜索/分类）不动 */
.market-pane {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column;
}
.market-scroll {
  flex: 1; min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.market-panel--zoom { width: 96vw; height: 94vh; max-width: 96vw; max-height: 94vh; }
@keyframes market-in { from { transform: scale(0.95); opacity: 0; } to { transform: none; opacity: 1; } }

.market-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; padding-right: 92px; }
.market-head--with-hint { margin-bottom: 26px; }
/* 红绿灯固定右上角（对齐设置弹窗） */
.market-head :deep(.mac-lights) { position: absolute; top: 14px; right: 16px; }
.market-tabs {
  display: flex; gap: 4px; padding: 3px; border-radius: 999px;
  background: rgba(2, 122, 255, 0.08);
}
.market-tab {
  border: 0; border-radius: 999px; cursor: pointer; padding: 6px 14px;
  background: transparent; color: #35414d; font-size: 12.5px; font-weight: 600;
}
.market-tab--active { background: #027aff; color: #fff; box-shadow: 0 3px 10px rgba(2, 122, 255, 0.32); }
.market-target-hint {
  position: absolute; top: 52px; left: 22px; z-index: 2;
  font-size: 11px; color: #027aff; font-weight: 600;
}
:global(.nav-page--dark) .market-target-hint { color: #7db9ff; }

/* ---- 在线添加 ---- */
.store-search {
  display: flex; align-items: center; gap: 8px; height: 38px; margin-bottom: 10px;
  border: 1px solid rgba(223, 227, 233, 0.9); border-radius: 999px; padding: 0 14px;
  background: rgba(255, 255, 255, 0.85);
}
.store-search:focus-within { border-color: #027aff; }
.store-search__icon { color: #9099a8; flex: none; }
.store-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 12.5px; color: #1f2329; }

.store-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.store-chip {
  border: 1px solid rgba(223, 227, 233, 0.9); border-radius: 999px; cursor: pointer;
  padding: 4px 12px; background: rgba(255, 255, 255, 0.75); color: #4a5462; font-size: 12px;
}
.store-chip--active { background: #027aff; border-color: #027aff; color: #fff; }

.store-state {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 40px 0; font-size: 12.5px; color: #5c6673;
}
.store-state--error { color: #e34d59; }
.store-retry {
  border: 1px solid rgba(227, 77, 89, 0.4); border-radius: 999px; cursor: pointer;
  padding: 4px 12px; background: transparent; color: #e34d59; font-size: 12px;
}

.store-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; }
.store-card {
  display: flex; align-items: center; gap: 9px;
  border: 1px solid rgba(223, 227, 233, 0.9); border-radius: 12px;
  background: rgba(255, 255, 255, 0.75); padding: 10px;
}
.store-card:hover { border-color: rgba(2, 122, 255, 0.5); box-shadow: 0 6px 16px rgba(15, 23, 42, 0.1); }
.store-card__icon {
  width: 40px; height: 40px; flex: none; border-radius: 10px; overflow: hidden;
  background: rgba(120, 130, 145, 0.1); display: flex; align-items: center; justify-content: center;
}
.store-card__icon img { width: 100%; height: 100%; object-fit: contain; }
.store-card__meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.store-card__name { font-size: 12.5px; font-weight: 600; color: #1f2329; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.store-card__desc {
  font-size: 10.5px; color: #9099a8; line-height: 1.35; overflow: hidden;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.store-card__ops { flex: none; display: flex; align-items: center; gap: 6px; }
.store-card__added {
  display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; color: #0a8756; white-space: nowrap;
}
.store-card__open {
  width: 24px; height: 24px; border: 0; border-radius: 7px; cursor: pointer; flex: none;
  background: rgba(120, 130, 145, 0.12); color: #5c6673;
  display: flex; align-items: center; justify-content: center;
}
.store-card__open:hover { background: rgba(2, 122, 255, 0.14); color: #027aff; }
.store-card__add {
  border: 0; border-radius: 999px; cursor: pointer; padding: 5px 12px; flex: none;
  background: #027aff; color: #fff; font-size: 11.5px; font-weight: 600;
}
.store-card__add:disabled { background: rgba(10, 135, 86, 0.14); color: #0a8756; cursor: default; }

/* ---- 手动添加表单（对齐截图） ---- */
.manual-form { display: flex; flex-direction: column; gap: 12px; max-width: 100%; }
.manual-field {
  display: grid; grid-template-columns: 76px 1fr auto; gap: 10px; align-items: center;
}
.manual-field > label { font-size: 12.5px; color: #3d4854; text-align: right; }
.manual-input-wrap { position: relative; display: flex; align-items: center; min-width: 0; }
.manual-input-wrap input, .manual-input-wrap select {
  width: 100%; box-sizing: border-box; height: 34px;
  border: 1px solid #e2e6ec; border-radius: 8px; background: #f2f4f7;
  padding: 0 64px 0 10px; font-size: 12.5px; color: #1f2329; outline: 0;
}
.manual-input-wrap select { padding-right: 10px; }
.manual-input-wrap input:focus, .manual-input-wrap select:focus { border-color: #027aff; background: #fff; }
.manual-count {
  position: absolute; right: 10px; font-style: normal; font-size: 10.5px; color: #b0b8c4; pointer-events: none;
}
.manual-side-btn {
  height: 34px; flex: none; border: 0; border-radius: 8px; cursor: pointer; padding: 0 14px;
  display: inline-flex; align-items: center; gap: 4px; align-self: center;
  background: #e8f1ff; color: #027aff; font-size: 12px; font-weight: 600;
}
.manual-side-btn:disabled { opacity: 0.6; cursor: wait; }
.manual-icon-preview { width: 34px; height: 34px; border-radius: 8px; border: 1px solid #e2e6ec; object-fit: cover; }
.manual-colors { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.manual-color {
  width: 22px; height: 22px; border-radius: 6px; border: 2px solid #e2e6ec; cursor: pointer; padding: 0;
  background: conic-gradient(#ccc, #fff); /* 空 = 默认 */
}
.manual-color--active { border-color: #027aff; box-shadow: 0 0 0 2px rgba(2, 122, 255, 0.18); }
.manual-more {
  align-self: flex-start; margin-left: 86px; border: 0; background: transparent; cursor: pointer;
  font-size: 12px; color: #5c6673; display: inline-flex; align-items: center; gap: 4px; padding: 2px 0;
}
.manual-more span { transition: transform 0.15s ease; display: inline-block; }
.manual-more span.manual-more--open { transform: rotate(180deg); }
.manual-more-body { margin-left: 86px; display: flex; flex-direction: column; gap: 4px; }
.manual-hint-line { font-size: 11px; color: #9099a8; line-height: 1.5; }
.manual-actions { display: flex; gap: 8px; margin-top: 6px; }
.manual-save {
  flex: 1; height: 36px; border: 0; border-radius: 8px; cursor: pointer;
  background: #027aff; color: #fff; font-size: 13px; font-weight: 600;
}
.manual-save:hover { background: #0268d9; }
.manual-save--ghost { flex: 0 0 130px; background: #e8f1ff; color: #027aff; }
.manual-save--ghost:hover { background: #d7e7ff; }
.manual-hint { font-size: 11px; color: #0a8756; }

/* ---- 添加小组件大卡（对齐截图） ---- */
.widget-section { margin-bottom: 18px; }
.widget-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
.widget-card {
  display: flex; flex-direction: column; gap: 6px;
  border: 1px solid rgba(223, 227, 233, 0.9); border-radius: 14px;
  background: rgba(255, 255, 255, 0.78); padding: 14px 14px 12px;
}
.widget-card:hover { box-shadow: 0 10px 26px rgba(15, 23, 42, 0.12); border-color: rgba(2, 122, 255, 0.4); }
.widget-card__title { text-align: center; font-size: 15px; font-weight: 700; color: #1f2329; }
.widget-card__desc { text-align: center; font-size: 11.5px; color: #9099a8; }
.widget-card__preview {
  height: 130px; border-radius: 12px; margin-top: 4px;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
}
/* 实时预览：按画布真实格子像素渲染（尺寸由 previewBoxStyle 按组件档位注入），
   再等比缩小放进预览区 —— 比例与添加到画布后的实际效果完全一致 */
.widget-live {
  flex: none;
  transform-origin: center center;
  border-radius: 12px; overflow: hidden;
  background: transparent; box-shadow: 0 4px 14px rgba(15, 23, 42, 0.14);
}
:global(.nav-page--dark) .widget-live { background: transparent; box-shadow: none; }
.widget-card__foot { display: flex; align-items: center; justify-content: space-between; margin-top: 4px; }
.widget-card__heat { font-size: 12.5px; font-weight: 700; color: #e34d59; }
.widget-card__add {
  border: 1px solid #dfe3e9; border-radius: 999px; cursor: pointer; padding: 5px 18px;
  background: #fff; color: #1f2329; font-size: 12px; font-weight: 600;
}
.widget-card__add:hover { border-color: #027aff; color: #027aff; }

/* ---- 社区已发布组件卡片 ---- */
.market-label--row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.market-label__count { font-size: 10.5px; font-weight: 400; color: #9099a8; }
.widget-card--published { gap: 5px; }
.widget-card__preview--remote { position: relative; }
.widget-card__preview--remote .pub-status { z-index: 3; }
.community-prompt {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
}
.pub-preview-btn {
  border: 1px solid rgba(2, 122, 255, 0.35); border-radius: 999px;
  padding: 3px 12px; background: rgba(255, 255, 255, 0.86);
  color: #027aff; font-size: 10.5px; font-weight: 600; cursor: pointer;
}
.pub-preview-btn:hover { background: #e8f1ff; }
.pub-hero {
  height: 86px; border-radius: 12px; margin-top: 4px;
  display: flex; align-items: center; justify-content: center; position: relative;
  background: linear-gradient(135deg, #e8f1ff, #f4f7fb);
}
.pub-icon {
  width: 48px; height: 48px; border-radius: 14px;
  display: grid; place-items: center;
  background: #fff; color: #027aff; font-size: 22px; font-weight: 800;
  box-shadow: 0 6px 18px rgba(2, 122, 255, 0.16);
}
.pub-status {
  position: absolute; top: 9px; right: 9px;
  font-size: 9.5px; font-weight: 600; color: #0a8756;
  background: rgba(10, 135, 86, 0.1); border-radius: 999px; padding: 3px 7px;
}
.pub-desc { min-height: 30px; }
.pub-meta {
  font-size: 10px; color: #9099a8; line-height: 1.5;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.pub-size { font-size: 10.5px; color: #9099a8; }
.pub-visibility { font-size: 10.5px; color: #0a8756; font-weight: 600; }

.market-label { font-size: 12px; font-weight: 700; color: #5c6673; margin-bottom: 8px; }

:global(.nav-page--dark) .market-panel { background: rgba(24, 29, 38, 0.94); border-color: rgba(255, 255, 255, 0.14); }
:global(.nav-page--dark) .market-label { color: #9aa5b5; }
:global(.nav-page--dark) .market-tab { color: #cbd5e1; }
:global(.nav-page--dark) .market-tabs { background: rgba(255, 255, 255, 0.08); }
:global(.nav-page--dark) .store-search { background: rgba(255, 255, 255, 0.08); border-color: rgba(255, 255, 255, 0.18); }
:global(.nav-page--dark) .store-search input { color: #e5e7eb; }
:global(.nav-page--dark) .store-chip { background: rgba(255, 255, 255, 0.08); border-color: rgba(255, 255, 255, 0.16); color: #cbd5e1; }
:global(.nav-page--dark) .store-card { background: rgba(255, 255, 255, 0.07); border-color: rgba(255, 255, 255, 0.14); }
:global(.nav-page--dark) .store-card__name { color: #e5e7eb; }
:global(.nav-page--dark) .store-card__open { background: rgba(255, 255, 255, 0.1); color: #cbd5e1; }
:global(.nav-page--dark) .widget-card { background: rgba(255, 255, 255, 0.07); border-color: rgba(255, 255, 255, 0.14); }
:global(.nav-page--dark) .widget-card__title { color: #e5e7eb; }
:global(.nav-page--dark) .widget-card__add { background: rgba(255, 255, 255, 0.08); color: #e5e7eb; border-color: rgba(255, 255, 255, 0.2); }
:global(.nav-page--dark) .pub-hero { background: linear-gradient(135deg, rgba(2,122,255,.18), rgba(255,255,255,.07)); }
:global(.nav-page--dark) .pub-icon { background: rgba(255,255,255,.1); color: #93c5fd; box-shadow: none; }
:global(.nav-page--dark) .pub-meta { color: #94a3b8; }
:global(.nav-page--dark) .pub-size { color: #94a3b8; }
:global(.nav-page--dark) .manual-field > label { color: #cbd5e1; }
:global(.nav-page--dark) .manual-input-wrap input, :global(.nav-page--dark) .manual-input-wrap select { background: rgba(255, 255, 255, 0.08); border-color: rgba(255, 255, 255, 0.18); color: #e5e7eb; }
:global(.nav-page--dark) .manual-save--ghost { background: rgba(2, 122, 255, 0.2); color: #93c5fd; }

@media (max-width: 860px) {
  .market-panel { top: 62px; bottom: 52px; width: 100vw; right: 0; border-radius: 0; }
  .widget-grid { grid-template-columns: 1fr; }
  .manual-field { grid-template-columns: 1fr; }
  .manual-field > label { text-align: left; }
  .manual-more, .manual-more-body { margin-left: 0; }
}
</style>
