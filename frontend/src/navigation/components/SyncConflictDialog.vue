<script setup lang="ts">
import { computed } from 'vue'
import type { NavSyncConflict } from '../cloudSyncPlaceholder.ts'
import { summarizeConfig } from '../syncMerge.ts'

const props = defineProps<{
  visible: boolean
  conflict: NavSyncConflict | null
  busy?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'resolve', action: 'merge' | 'local' | 'remote'): void
  (e: 'cancel'): void
}>()

const localSummary = computed(() => props.conflict ? summarizeConfig(props.conflict.local) : null)
const remoteSummary = computed(() => props.conflict ? summarizeConfig(props.conflict.remote) : null)

function fmtTime(ts: number): string {
  if (!ts) return '未知'
  const d = new Date(ts)
  const pad = (n: number): string => `${n}`.padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function resolve(action: 'merge' | 'local' | 'remote'): void {
  if (props.busy) return
  emit('resolve', action)
}
</script>

<template>
  <M3Dialog
    :visible="visible"
    :close-btn="false"
    :footer="false"
    :width="'min(580px, 92vw)'"
    attach="body"
    @update:visible="emit('update:visible', $event)"
  >
    <template #header>
      <div class="sync-conflict__title">检测到云端配置冲突</div>
    </template>

    <div v-if="conflict" class="sync-conflict">
      <p class="sync-conflict__intro">
        本机与云端都有改动，且云端版本不比本机旧。请选择处理方式，确认后才会继续上传同步。
      </p>

      <div class="sync-conflict__compare">
        <div class="sync-cmp-card">
          <div class="sync-cmp-card__label">本机配置</div>
          <div class="sync-cmp-card__version">v{{ conflict.localVersion }}</div>
          <div class="sync-cmp-card__meta">
            {{ localSummary?.boards ?? 0 }} 个分类 · {{ localSummary?.cards ?? 0 }} 张卡片
          </div>
          <div class="sync-cmp-card__time">修改于 {{ fmtTime(conflict.localSavedAt) }}</div>
        </div>
        <div class="sync-cmp-card sync-cmp-card--remote">
          <div class="sync-cmp-card__label">云端配置</div>
          <div class="sync-cmp-card__version">v{{ conflict.remoteVersion }}</div>
          <div class="sync-cmp-card__meta">
            {{ remoteSummary?.boards ?? 0 }} 个分类 · {{ remoteSummary?.cards ?? 0 }} 张卡片
          </div>
          <div class="sync-cmp-card__time">修改于 {{ fmtTime(conflict.remoteSavedAt) }}</div>
        </div>
      </div>

      <p class="sync-conflict__hint">
        智能合并会按分类/卡片 id 取并集，保留双方新增内容；删除项可能被恢复。
        若只想保留其中一侧，请选择「使用云端」或「保留本机」。
      </p>

      <div class="sync-conflict__actions">
        <M3Button theme="primary" :loading="busy" @click="resolve('merge')">智能合并并上传</M3Button>
        <M3Button theme="default" :disabled="busy" @click="resolve('remote')">使用云端配置</M3Button>
        <M3Button theme="default" :disabled="busy" @click="resolve('local')">保留本机并覆盖</M3Button>
        <M3Button theme="default" variant="text" :disabled="busy" @click="emit('cancel')">稍后处理</M3Button>
      </div>
    </div>
  </M3Dialog>
</template>

<style scoped>
.sync-conflict__title { font-size: 17px; font-weight: 600; color: var(--md-sys-color-on-surface); }
.sync-conflict { display: flex; flex-direction: column; gap: 14px; }
.sync-conflict__intro { margin: 0; font-size: 14px; line-height: 1.65; color: var(--md-sys-color-on-surface-variant); }
.sync-conflict__compare { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.sync-cmp-card {
  padding: 14px 16px; border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: 12px; background: var(--md-sys-color-surface-container-lowest);
}
.sync-cmp-card--remote { border-color: rgba(0, 82, 217, 0.32); background: rgba(0, 82, 217, 0.04); }
.sync-cmp-card__label { font-size: 12px; color: var(--md-sys-color-outline); }
.sync-cmp-card__version { margin-top: 4px; font-size: 22px; font-weight: 700; color: var(--md-sys-color-primary); }
.sync-cmp-card__meta { margin-top: 6px; font-size: 13px; color: var(--md-sys-color-on-surface); }
.sync-cmp-card__time { margin-top: 4px; font-size: 12px; color: var(--md-sys-color-on-surface-variant); }
.sync-conflict__hint {
  margin: 0; padding: 10px 12px; border-radius: 10px;
  background: var(--md-sys-color-surface-container);
  font-size: 12px; line-height: 1.6; color: var(--md-sys-color-on-surface-variant);
}
.sync-conflict__actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
</style>
