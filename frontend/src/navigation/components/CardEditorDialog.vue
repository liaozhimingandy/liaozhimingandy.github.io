<script setup lang="ts">
/**
 * 卡片内容编辑弹窗：按卡片类型展示对应字段，保存时回传 patch 给状态层。
 * 尺寸切换直接映射到网格 w/h，与拖拽缩放共用同一套布局语义。
 */
import { reactive, ref, watch } from 'vue'
import type {
  AnniversaryCardData, FolderCardData, LinkCardData, NoteCardData,
  NavCard, OffworkCardData, WeatherCardData, CardData,
} from '../types.ts'
import { inferSize } from '../types.ts'
import { DESK_MAX_COLS, clampSpan } from '../layout.ts'
import { resolveFavicon } from '../metadata.ts'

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
  offworkTime: '18:00',
  payday: '' as string | number,
  monthlySalary: '' as string | number,
  links: [] as Array<{ title: string; url: string; favicon?: string }>,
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
    form.offworkTime = o.offworkTime ?? '18:00'
    form.payday = o.payday ?? ''
    form.monthlySalary = o.monthlySalary ?? ''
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
    // 发薪日 1~31（非法留空 = 不显示发薪块）；月薪正数（留空 = 不显示「今天赚了」块）
    const payday = Number(form.payday)
    const salary = Number(form.monthlySalary)
    patch.data = {
      offworkTime: /^\d{1,2}:\d{2}$/.test(form.offworkTime.trim()) ? form.offworkTime.trim() : '18:00',
      payday: Number.isInteger(payday) && payday >= 1 && payday <= 31 ? payday : undefined,
      monthlySalary: Number.isFinite(salary) && salary > 0 ? Math.round(salary * 100) / 100 : undefined,
    } satisfies OffworkCardData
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
    :width="zoomed ? '92vw' : 520"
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
    <div class="editor-body">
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
        <div class="field"><label>下班时间（HH:MM，24 小时制）</label><input v-model="form.offworkTime" class="field-input" type="time" /></div>
        <div class="field">
          <label>发薪日（每月几号，1~31，留空不显示发薪倒计时）</label>
          <input v-model="form.payday" class="field-input" type="number" min="1" max="31" placeholder="如：10" />
        </div>
        <div class="field">
          <label>月薪（元/月，留空不显示「今天赚了」）</label>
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
</style>
