<script setup lang="ts">
/**
 * 卡片内容编辑弹窗：按卡片类型展示对应字段，保存时回传 patch 给状态层。
 * 尺寸切换直接映射到网格 w/h，与拖拽缩放共用同一套布局语义。
 */
import { computed, reactive, ref, watch } from 'vue'
import type {
  AnniversaryCardData, FolderCardData, LinkCardData, NoteCardData,
  NavCard, OffworkCardData, WeatherCardData, CardData,
} from '../types.ts'
import { inferSize } from '../types.ts'
import { DESK_MAX_COLS, clampSpan } from '../layout.ts'
import { resolveFavicon } from '../metadata.ts'
import { DEFAULT_WORK_DAYS, normalizeWorkDays, parseClock } from '../offwork.ts'
import OffworkWidget from './widgets/OffworkWidget.vue'

const props = defineProps<{ visible: boolean; card: NavCard | null }>()
const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'save', cardId: string, patch: Partial<NavCard>): void
  (e: 'minimize'): void
}>()

// mac 红绿灯：绿点 = 放大 / 还原
import MacTrafficLights from './MacTrafficLights.vue'
const zoomed = ref(false)

const form = reactive({
  title: '',
  w: 1,
  h: 1,
  url: '',
  siteTitle: '',
  favicon: '',
  group: '',
  text: '',
  date: '',
  repeatYearly: true,
  city: '',
  workStartTime: '09:00',
  offworkTime: '18:00',
  workDays: [...DEFAULT_WORK_DAYS] as number[],
  payday: '' as string | number,
  monthlySalary: '' as string | number,
  dailyIncome: '' as string | number,
  bgMode: 'color' as 'color' | 'image',
  bgColor: '',
  bgImage: '',
  textColor: '',
  fontFamily: '',
  showPayday: true,
  showFriday: true,
  showFestival: true,
  showTodayIncome: true,
  showYearProgress: true,
  links: [] as Array<{ title: string; url: string; favicon?: string }>,
})

const isOffwork = computed(() => props.card?.widget === 'offwork')
/** 下班卡片字段多，宽屏双栏（左预览右配置）；其他卡片保持原窄弹窗。 */
const dialogWidth = computed(() => {
  if (zoomed.value) return '92vw'
  return isOffwork.value ? 900 : 520
})

const WORK_DAY_OPTIONS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' },
] as const

const BG_COLORS = [
  '#ffffff', '#fff6e3', '#ffe6a7', '#ffd6d6', '#e4f0d8',
  '#dce9ff', '#e9e0ff', '#d5f5ee', '#f4efe4', '#2b2317',
]
const TEXT_COLORS = ['#2b2317', '#0a8756', '#e34d59', '#006ae0', '#8a5a00', '#7a4bd6', '#ffffff']
const FONT_OPTIONS = [
  { label: '系统默认', value: '' },
  { label: 'HarmonyOS Sans', value: '"HarmonyOS Sans SC", "HarmonyOS Sans", system-ui, sans-serif' },
  { label: '苹方 / 微软雅黑', value: '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif' },
  { label: '思源黑体', value: '"Source Han Sans SC", "Noto Sans SC", system-ui, sans-serif' },
  { label: '宋体', value: '"Songti SC", "SimSun", serif' },
  { label: '圆体', value: '"Yuanti SC", "YouYuan", system-ui, sans-serif' },
]
const fontOptions = computed(() => {
  if (!form.fontFamily || FONT_OPTIONS.some((o) => o.value === form.fontFamily)) return FONT_OPTIONS
  return [...FONT_OPTIONS, { label: '自定义', value: form.fontFamily }]
})

watch(() => props.card, (card) => {
  if (!card) return
  form.title = card.title
  form.w = card.w
  form.h = card.h
  const d = (card.data ?? {}) as CardData
  if (card.kind === 'link') {
    const l = d as LinkCardData
    form.url = l.url ?? ''
    form.siteTitle = l.siteTitle ?? ''
    form.favicon = l.favicon ?? ''
    form.group = l.group ?? ''
  } else if (card.widget === 'note') {
    form.text = (d as NoteCardData).text ?? ''
  } else if (card.widget === 'anniversary') {
    const a = d as AnniversaryCardData
    form.date = a.date ?? ''
    form.repeatYearly = a.repeatYearly ?? true
  } else if (card.widget === 'weather') {
    form.city = (d as WeatherCardData).city ?? ''
  } else if (card.widget === 'offwork') {
    const o = (d as OffworkCardData)
    form.workStartTime = o.workStartTime ?? '09:00'
    form.offworkTime = o.offworkTime ?? '18:00'
    form.workDays = normalizeWorkDays(o.workDays)
    form.payday = o.payday ?? ''
    form.monthlySalary = o.monthlySalary ?? ''
    form.dailyIncome = o.dailyIncome ?? ''
    form.bgColor = o.bgColor ?? ''
    form.bgImage = o.bgImage ?? ''
    form.bgMode = o.bgImage ? 'image' : 'color'
    form.textColor = o.textColor ?? ''
    form.fontFamily = o.fontFamily ?? ''
    form.showPayday = o.showPayday !== false
    form.showFriday = o.showFriday !== false
    form.showFestival = o.showFestival !== false
    form.showTodayIncome = o.showTodayIncome !== false
    form.showYearProgress = o.showYearProgress !== false
  } else if (card.widget === 'folder') {
    form.links = ((d as FolderCardData).links ?? []).map((l) => ({ ...l }))
  }
}, { immediate: true })

function close(): void { emit('update:visible', false) }

/** 格子数步进：宽 1~列数上限、高 1~4，对应 1×1 / 2×1 / 1×2 / 2×2… 等占格组合。 */
function stepSpan(axis: 'w' | 'h', delta: number): void {
  if (axis === 'w') {
    form.w = clampSpan(form.w + delta, form.h, DESK_MAX_COLS).w
  } else {
    form.h = clampSpan(form.w, form.h + delta).h
  }
}

/** 快捷档位：一键切到常见占格组合。 */
function applySpan(w: number, h: number): void {
  form.w = w
  form.h = h
}

/** 工作日开关：至少保留一天（否则倒计时永远没有目标）。 */
function toggleWorkDay(day: number): void {
  const index = form.workDays.indexOf(day)
  if (index >= 0) {
    if (form.workDays.length === 1) return
    form.workDays.splice(index, 1)
  } else {
    form.workDays.push(day)
    form.workDays.sort((a, b) => a - b)
  }
}

function chooseBgColor(color: string): void {
  form.bgMode = 'color'
  form.bgColor = color
  form.bgImage = ''
}

function stepDaily(delta: number): void {
  const current = Number(form.dailyIncome)
  const next = Math.max(0, (Number.isFinite(current) ? current : 0) + delta)
  form.dailyIncome = next
}

function clockText(raw: string, fallback: { h: number; m: number }): string {
  const { h, m } = parseClock(raw, fallback)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}`
}

/** 由表单组装下班卡片数据（保存与实时预览共用同一份，所见即所得）。 */
function buildOffworkData(): OffworkCardData {
  const payday = Number(form.payday)
  const salary = Number(form.monthlySalary)
  const daily = Number(form.dailyIncome)
  return {
    workStartTime: clockText(form.workStartTime, { h: 9, m: 0 }),
    offworkTime: clockText(form.offworkTime, { h: 18, m: 0 }),
    workDays: normalizeWorkDays(form.workDays),
    payday: Number.isInteger(payday) && payday >= 1 && payday <= 31 ? payday : undefined,
    monthlySalary: Number.isFinite(salary) && salary > 0 ? Math.round(salary * 100) / 100 : undefined,
    dailyIncome: Number.isFinite(daily) && daily > 0 ? Math.round(daily * 100) / 100 : undefined,
    bgColor: form.bgMode === 'color' ? (form.bgColor.trim() || undefined) : undefined,
    bgImage: form.bgMode === 'image' ? (form.bgImage.trim() || undefined) : undefined,
    textColor: form.textColor.trim() || undefined,
    fontFamily: form.fontFamily.trim() || undefined,
    showPayday: form.showPayday,
    showFriday: form.showFriday,
    showFestival: form.showFestival,
    showTodayIncome: form.showTodayIncome,
    showYearProgress: form.showYearProgress,
  }
}

/** 编辑器左侧实时预览：真实组件 + 当前表单数据。 */
const previewCard = computed<NavCard>(() => ({
  id: 'offwork-preview',
  kind: 'widget',
  widget: 'offwork',
  title: form.title || '下班倒计时',
  w: 2,
  h: 2,
  size: 'large',
  data: buildOffworkData(),
}))

function save(): void {
  const card = props.card
  if (!card) return
  const span = clampSpan(form.w, form.h)
  const patch: Partial<NavCard> = {
    title: form.title.trim() || card.title,
    size: inferSize(span.w, span.h),
    w: span.w,
    h: span.h,
  }
  if (card.kind === 'link') {
    patch.data = {
      url: form.url.trim(),
      siteTitle: form.siteTitle.trim() || undefined,
      favicon: form.favicon.trim() || undefined,
      group: form.group.trim() || undefined,
    } satisfies LinkCardData
  } else if (card.widget === 'note') {
    patch.data = { text: form.text, updatedAt: Date.now() } satisfies NoteCardData
  } else if (card.widget === 'anniversary') {
    patch.data = {
      title: form.title.trim() || '重要日子',
      date: form.date,
      repeatYearly: form.repeatYearly,
    } satisfies AnniversaryCardData
  } else if (card.widget === 'weather') {
    patch.data = { city: form.city.trim() || undefined } satisfies WeatherCardData
  } else if (card.widget === 'offwork') {
    patch.data = buildOffworkData()
  } else if (card.widget === 'folder') {
    patch.data = { links: form.links.filter((l) => l.url.trim()) } satisfies FolderCardData
  }
  emit('save', card.id, patch)
  close()
}

const iconInput = ref<HTMLInputElement | null>(null)
const faviconResolving = ref(false)

/** 自动获取图标：按候选链探测（cccyun → 镜像 → 直连 favicon.ico → Google），成功即回填。 */
async function autoFetchFavicon(): Promise<void> {
  if (!form.url.trim() || faviconResolving.value) return
  faviconResolving.value = true
  try {
    const found = await resolveFavicon(form.url.trim())
    if (found) form.favicon = found
  } finally {
    faviconResolving.value = false
  }
}

/** 常用占格快捷档位（点击步进器可继续微调到任意宽高组合）。 */
const SPAN_PRESETS = [
  { w: 1, h: 1 },
  { w: 2, h: 1 },
  { w: 1, h: 2 },
  { w: 2, h: 2 },
]

/** 自定义图标：本地图片压缩为 128px dataURL，避免撑爆 localStorage。 */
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
      form.favicon = canvas.toDataURL('image/png')
    }
    img.src = String(reader.result)
  }
  reader.readAsDataURL(file)
  ;(e.target as HTMLInputElement).value = ''
}

function addFolderLink(): void {
  form.links.push({ title: '', url: '' })
}
function removeFolderLink(i: number): void {
  form.links.splice(i, 1)
}
</script>

<template>
  <t-dialog
    :visible="visible"
    :close-btn="false"
    :width="dialogWidth"
    :footer="false"
    @update:visible="emit('update:visible', $event)"
  >
    <template #header>
      <div class="editor-header">
        <span class="editor-header__title">编辑卡片</span>
        <MacTrafficLights
          :zoomed="zoomed"
          @close="close"
          @minimize="emit('minimize')"
          @zoom="zoomed = !zoomed"
        />
      </div>
    </template>
    <div class="editor-body" :class="{ 'editor-body--offwork': isOffwork }">
      <aside v-if="isOffwork" class="offwork-preview-pane">
        <div class="preview-label">实时预览</div>
        <div class="preview-frame">
          <OffworkWidget :card="previewCard" />
        </div>
        <div class="preview-hint">预览随下方配置实时更新；实际卡片尺寸会按占格自动铺满。</div>
      </aside>

      <div class="editor-main">
      <div class="field">
        <label>卡片标题</label>
        <input v-model="form.title" class="field-input" placeholder="标题" />
      </div>

      <div class="field">
        <label>占格大小（宽 × 高）</label>
        <div class="size-row">
          <div class="span-stepper">
            <button type="button" title="宽度减一格" @click="stepSpan('w', -1)">−</button>
            <span class="span-value">{{ form.w }}</span>
            <button type="button" title="宽度加一格" @click="stepSpan('w', 1)">＋</button>
          </div>
          <span class="span-x">×</span>
          <div class="span-stepper">
            <button type="button" title="高度减一格" @click="stepSpan('h', -1)">−</button>
            <span class="span-value">{{ form.h }}</span>
            <button type="button" title="高度加一格" @click="stepSpan('h', 1)">＋</button>
          </div>
          <span class="span-preview">占 {{ form.w }}×{{ form.h }} 格</span>
        </div>
        <div class="span-presets">
          <button
            v-for="p in SPAN_PRESETS"
            :key="`${p.w}x${p.h}`"
            class="size-btn"
            :class="{ 'size-btn--active': form.w === p.w && form.h === p.h }"
            @click="applySpan(p.w, p.h)"
          >{{ p.w }}×{{ p.h }}</button>
        </div>
      </div>

      <template v-if="card?.kind === 'link'">
        <div class="field"><label>网址 URL</label><input v-model="form.url" class="field-input" placeholder="https://..." /></div>
        <div class="field"><label>网站标题</label><input v-model="form.siteTitle" class="field-input" /></div>
        <div class="field">
          <label>favicon 地址 / 自定义图标</label>
          <div class="icon-row">
            <input v-model="form.favicon" class="field-input" placeholder="留空则自动获取" />
            <button class="icon-upload" :disabled="faviconResolving" title="按网址自动探测可用图标" @click="autoFetchFavicon">{{ faviconResolving ? '获取中…' : '自动获取' }}</button>
            <button class="icon-upload" @click="iconInput?.click()">上传</button>
            <input ref="iconInput" type="file" accept="image/*" hidden @change="onIconFile" />
          </div>
          <img v-if="form.favicon" :src="form.favicon" class="icon-preview" alt="图标预览" />
        </div>
        <div class="field"><label>分组（可选）</label><input v-model="form.group" class="field-input" /></div>
      </template>

      <template v-else-if="card?.widget === 'note'">
        <div class="editor-hint">便签内容请直接在卡片上新增 / 编辑 / 删除，失焦即自动保存。</div>
      </template>

      <template v-else-if="card?.widget === 'anniversary'">
        <div class="field"><label>日期（YYYY-MM-DD）</label><input v-model="form.date" class="field-input" placeholder="2026-01-01" /></div>
        <div class="field"><label><input v-model="form.repeatYearly" type="checkbox" /> 每年重复</label></div>
      </template>

      <template v-else-if="card?.widget === 'weather'">
        <div class="field"><label>城市（留空自动定位）</label><input v-model="form.city" class="field-input" placeholder="如：深圳" /></div>
      </template>

      <template v-else-if="card?.widget === 'offwork'">
        <div class="ow-section">
          <div class="ow-section__title">工作日</div>
          <div class="ow-day-row">
            <button
              v-for="d in WORK_DAY_OPTIONS"
              :key="d.value"
              type="button"
              class="ow-day"
              :class="{ 'ow-day--active': form.workDays.includes(d.value) }"
              @click="toggleWorkDay(d.value)"
            >{{ d.label }}</button>
          </div>
        </div>

        <div class="ow-section">
          <div class="ow-section__title">工作时间</div>
          <div class="ow-time-row">
            <input v-model="form.workStartTime" class="field-input ow-time" type="time" />
            <span class="ow-time-sep">至</span>
            <input v-model="form.offworkTime" class="field-input ow-time" type="time" />
          </div>
        </div>

        <div class="ow-section">
          <div class="ow-section__head">
            <span class="ow-section__title">背景</span>
            <div class="ow-tabs">
              <button type="button" :class="{ 'ow-tab--active': form.bgMode === 'color' }" @click="form.bgMode = 'color'">颜色</button>
              <button type="button" :class="{ 'ow-tab--active': form.bgMode === 'image' }" @click="form.bgMode = 'image'">图片</button>
            </div>
          </div>
          <div v-if="form.bgMode === 'color'" class="ow-swatches">
            <button
              v-for="color in BG_COLORS"
              :key="color"
              type="button"
              class="ow-swatch"
              :class="{ 'ow-swatch--active': form.bgColor === color }"
              :style="{ background: color }"
              :title="color"
              @click="chooseBgColor(color)"
            />
            <label class="ow-swatch ow-swatch--custom" title="自定义颜色">
              <input v-model="form.bgColor" type="color" />
            </label>
          </div>
          <input
            v-else
            v-model="form.bgImage"
            class="field-input"
            placeholder="背景图片 URL，如 https://.../bg.jpg"
          />
        </div>

        <div class="ow-section">
          <div class="ow-section__title">字体颜色</div>
          <div class="ow-swatches">
            <button
              v-for="color in TEXT_COLORS"
              :key="color"
              type="button"
              class="ow-swatch"
              :class="{ 'ow-swatch--active': form.textColor === color }"
              :style="{ background: color }"
              :title="color"
              @click="form.textColor = color"
            />
            <label class="ow-swatch ow-swatch--custom" title="自定义颜色">
              <input v-model="form.textColor" type="color" />
            </label>
          </div>
        </div>

        <div class="ow-section">
          <div class="ow-section__title">字体</div>
          <select v-model="form.fontFamily" class="field-input">
            <option v-for="font in fontOptions" :key="font.label" :value="font.value">{{ font.label }}</option>
          </select>
        </div>

        <div class="ow-section">
          <div class="ow-section__head">
            <span class="ow-section__title">显示更多</span>
            <span class="ow-section__hint">勾选底部统计块</span>
          </div>
          <div class="ow-check-row">
            <label class="ow-check"><input v-model="form.showPayday" type="checkbox" /> 发薪日</label>
            <label class="ow-check"><input v-model="form.showFriday" type="checkbox" /> 距离周五</label>
            <label class="ow-check"><input v-model="form.showFestival" type="checkbox" /> 下一个节日</label>
            <label class="ow-check"><input v-model="form.showTodayIncome" type="checkbox" /> 今天收入</label>
            <label class="ow-check"><input v-model="form.showYearProgress" type="checkbox" /> 今年已过</label>
          </div>
        </div>

        <div class="ow-grid2">
          <div class="field">
            <label>发薪日</label>
            <select v-model="form.payday" class="field-input">
              <option value="">不显示</option>
              <option v-for="n in 31" :key="n" :value="n">每月 {{ n }} 日</option>
            </select>
          </div>
          <div class="field">
            <label>每天收入（元）</label>
            <div class="ow-stepper">
              <button type="button" @click="stepDaily(-100)">−</button>
              <input v-model="form.dailyIncome" type="number" min="0" step="100" placeholder="如：1000" />
              <button type="button" @click="stepDaily(100)">＋</button>
            </div>
          </div>
        </div>

        <div class="field">
          <label>月薪（可选，未填每天收入时按 21.75 天折算）</label>
          <input v-model="form.monthlySalary" class="field-input" type="number" min="0" step="100" placeholder="如：20000" />
        </div>
      </template>

      <template v-else-if="card?.widget === 'folder'">
        <div class="field">
          <label>文件夹内的网址</label>
          <div v-for="(link, i) in form.links" :key="i" class="folder-edit-row">
            <input v-model="link.title" class="field-input" placeholder="名称" />
            <input v-model="link.url" class="field-input" placeholder="https://..." />
            <button class="mini-btn" title="移除" @click="removeFolderLink(i)">×</button>
          </div>
          <button class="add-link-btn" @click="addFolderLink">＋ 添加网址</button>
        </div>
      </template>

      <div class="editor-actions">
        <button class="cancel-btn" @click="close">取消</button>
        <button class="save-btn" @click="save">保存</button>
      </div>
      </div>
    </div>
  </t-dialog>
</template>

<style scoped>
.editor-header { display: flex; align-items: center; justify-content: space-between; width: 100%; }
.editor-header__title { font-size: 15px; font-weight: 700; color: #1f2329; }
.editor-body { display: flex; flex-direction: column; gap: 12px; }
.field { display: flex; flex-direction: column; gap: 5px; }
.field label { font-size: 12px; color: #5c6673; display: flex; align-items: center; gap: 6px; }
.field-input {
  width: 100%; box-sizing: border-box; border: 1px solid #dfe3e9; border-radius: 8px;
  padding: 8px 10px; font-size: 13px; font-family: inherit; color: #1f2329; background: #fff;
}
.field-input:focus { outline: 2px solid rgba(2, 122, 255, 0.2); border-color: #027aff; }
.field-textarea { resize: vertical; }
.icon-row { display: flex; gap: 6px; align-items: center; }
.icon-upload { flex: none; border: 1px solid #dfe3e9; background: #fff; border-radius: 8px; padding: 8px 10px; cursor: pointer; font-size: 12px; }
.icon-preview { width: 40px; height: 40px; border-radius: 10px; object-fit: cover; border: 1px solid #e5e8ed; }
.editor-hint { font-size: 12px; color: #5c6673; background: #f5f7fa; border-radius: 8px; padding: 10px; }
.size-row { display: flex; gap: 8px; align-items: center; }
.span-stepper {
  display: flex; align-items: center; border: 1px solid #e5e8ed; border-radius: 8px; background: #fff; overflow: hidden;
}
.span-stepper button {
  width: 30px; height: 30px; border: 0; background: transparent; cursor: pointer;
  font-size: 14px; color: #1f2329;
}
.span-stepper button:hover { background: #f2f5f9; }
.span-value { min-width: 26px; text-align: center; font-size: 13.5px; font-weight: 600; color: #1f2329; }
.span-x { color: #9099a8; font-size: 13px; }
.span-preview { margin-left: 6px; font-size: 11.5px; color: #9099a8; }
.span-presets { display: flex; gap: 6px; margin-top: 8px; }
.size-btn { flex: 1; padding: 7px; border: 1px solid #e5e8ed; border-radius: 8px; background: #fff; cursor: pointer; font-size: 12.5px; }
.size-btn--active { border-color: #027aff; color: #006ae0; background: #e1effe; }
.folder-edit-row { display: grid; grid-template-columns: 1fr 1.4fr 24px; gap: 5px; align-items: center; margin-bottom: 5px; }
.mini-btn { border: 0; background: none; cursor: pointer; color: #e34d59; font-size: 16px; }
.add-link-btn { align-self: flex-start; border: 1px dashed #b8c2cf; background: #fff; border-radius: 7px; padding: 5px 9px; cursor: pointer; font-size: 12px; }
.editor-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
.cancel-btn, .save-btn { border: 0; border-radius: 8px; padding: 8px 18px; cursor: pointer; font-size: 13px; }
.cancel-btn { background: #f0f2f5; color: #5c6673; }
.save-btn { background: #027aff; color: #fff; }

/* ---------------- 下班卡片：左预览 + 右配置（参考 iTab 配置面板） ---------------- */
.editor-body--offwork {
  display: grid;
  grid-template-columns: minmax(300px, 360px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.offwork-preview-pane {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  background: #f6f7f9;
  border-radius: 12px;
}
.preview-label { font-size: 12px; color: #8a93a2; text-align: center; }
.preview-frame {
  height: 170px;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 8px 22px rgba(20, 30, 50, 0.10);
}
.preview-hint { font-size: 11px; line-height: 1.5; color: #9099a8; }
.editor-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.editor-body--offwork .editor-main {
  max-height: 68vh;
  overflow-y: auto;
  padding-right: 6px;
}

.ow-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  background: #f7f8fa;
  border-radius: 10px;
}
.ow-section__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ow-section__title { font-size: 12.5px; font-weight: 600; color: #3b4351; }
.ow-section__hint { font-size: 11px; color: #9099a8; }
.ow-day-row { display: flex; flex-wrap: wrap; gap: 6px; }
.ow-day {
  flex: none;
  border: 1px solid #e2e6ec;
  background: #fff;
  color: #5c6673;
  border-radius: 999px;
  padding: 5px 11px;
  font-size: 12px;
  cursor: pointer;
}
.ow-day--active { border-color: #027aff; background: #e1effe; color: #006ae0; font-weight: 600; }
.ow-time-row { display: flex; align-items: center; gap: 8px; }
.ow-time { flex: 1; width: auto; background: #fff; }
.ow-time-sep { flex: none; font-size: 12px; color: #8a93a2; }
.ow-tabs { display: flex; gap: 4px; }
.ow-tabs button {
  border: 0;
  background: transparent;
  color: #8a93a2;
  font-size: 12px;
  padding: 4px 9px;
  border-radius: 6px;
  cursor: pointer;
}
.ow-tabs .ow-tab--active { background: #fff; color: #1f2329; font-weight: 600; box-shadow: 0 1px 4px rgba(20, 30, 50, 0.08); }
.ow-swatches { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ow-swatch {
  position: relative;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 50%;
  cursor: pointer;
}
.ow-swatch--active { outline: 2px solid #027aff; outline-offset: 2px; }
.ow-swatch--custom { background: conic-gradient(#ff5a5a, #ffd24a, #6ed36e, #4aa8ff, #b06aff, #ff5a5a); overflow: hidden; }
.ow-swatch--custom input[type='color'] { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.ow-check-row { display: flex; flex-wrap: wrap; gap: 6px; }
.ow-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 9px;
  background: #fff;
  border: 1px solid #e2e6ec;
  border-radius: 7px;
  font-size: 12px;
  color: #3b4351;
  cursor: pointer;
}
.ow-check input { margin: 0; accent-color: #027aff; }
.ow-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.ow-stepper {
  display: flex;
  align-items: center;
  border: 1px solid #dfe3e9;
  border-radius: 8px;
  background: #fff;
  overflow: hidden;
}
.ow-stepper button {
  flex: none;
  width: 32px;
  height: 34px;
  border: 0;
  background: transparent;
  cursor: pointer;
  font-size: 15px;
  color: #1f2329;
}
.ow-stepper button:hover { background: #f2f5f9; }
.ow-stepper input {
  flex: 1;
  min-width: 0;
  width: 100%;
  border: 0;
  padding: 8px 4px;
  font-size: 13px;
  text-align: center;
  font-family: inherit;
  color: #1f2329;
  background: transparent;
}
.ow-stepper input:focus { outline: none; }

@media (max-width: 820px) {
  .editor-body--offwork { grid-template-columns: 1fr; }
  .offwork-preview-pane { position: static; }
  .editor-body--offwork .editor-main { max-height: none; overflow: visible; padding-right: 0; }
}
</style>
