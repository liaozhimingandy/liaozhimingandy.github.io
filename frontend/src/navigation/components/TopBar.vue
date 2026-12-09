<script setup lang="ts">
/**
 * WeTab 骨架【区域1：右上角工具簇】——对齐 WeTab 截图：
 *  右上角悬浮图标组：布局切换（简洁/完整）、编辑/完成、壁纸、设置。
 * 品牌 Logo 移至左侧贴边栏顶部。
 */
import { useRouter } from 'vue-router'
import { AppIcon, CheckIcon, DashboardIcon, EditIcon, ImageIcon, MoveIcon, SettingIcon } from 'tdesign-icons-vue-next'

defineProps<{
  editing: boolean
  saveError: string
  /** 当前布局模式：full=完整 simple=简洁（按钮切到另一种） */
  layout: 'full' | 'simple'
  /** 移动端没有左侧栏时，在顶部补一个设置入口。 */
  showSettings?: boolean
}>()

const router = useRouter()

const emit = defineEmits<{
  (e: 'toggle-edit'): void
  (e: 'arrange'): void
  (e: 'toggle-layout'): void
  (e: 'open-settings', tab?: 'wallpaper' | 'theme' | 'general'): void
}>()
</script>

<template>
  <header class="wt-topbar">
    <div class="wt-topbar__actions" role="toolbar" aria-label="页面操作">
      <span v-if="saveError" class="wt-topbar__error" :title="saveError">保存异常</span>
      <button
        class="wt-topbar__btn"
        type="button"
        :aria-label="layout === 'full' ? '切换到简洁模式' : '切换到完整模式'"
        :title="layout === 'full' ? '切换到简洁模式（纯壁纸 + 时钟 + 搜索）' : '切换到完整模式（卡片画布 + Dock）'"
        @click="emit('toggle-layout')"
      >
        <DashboardIcon size="16px" />
      </button>
      <button
        v-if="editing"
        class="wt-topbar__btn wt-topbar__btn--arrange"
        type="button"
        aria-label="一键整理"
        title="一键整理（苹果风格：大件有序、图标汇聚成整齐方阵）"
        @click="emit('arrange')"
      >
        <MoveIcon size="16px" />
      </button>
      <button
        class="wt-topbar__btn wt-topbar__btn--edit"
        :class="{ 'wt-topbar__btn--done': editing }"
        type="button"
        :aria-label="editing ? '完成编辑' : '进入编辑'"
        :title="editing ? '完成编辑' : '进入编辑（拖拽卡片、调整布局）'"
        @click="emit('toggle-edit')"
      >
        <CheckIcon v-if="editing" size="16px" />
        <EditIcon v-else size="16px" />
      </button>
      <button
        class="wt-topbar__btn"
        type="button"
        aria-label="打开小组件工作室"
        title="Widget Studio（开发自己的小组件）"
        @click="router.push('/widget-studio/')"
      >
        <AppIcon size="16px" />
      </button>
      <button
        class="wt-topbar__btn"
        type="button"
        aria-label="打开壁纸设置"
        title="壁纸"
        @click="emit('open-settings', 'wallpaper')"
      >
        <ImageIcon size="16px" />
      </button>
      <button
        v-if="showSettings"
        class="wt-topbar__btn"
        type="button"
        aria-label="打开设置"
        title="设置"
        @click="emit('open-settings', 'general')"
      >
        <SettingIcon size="16px" />
      </button>
      <!-- 桌面端设置入口在左侧栏底部；移动端无侧栏时由上方按钮补位。 -->
    </div>
  </header>
</template>

<style scoped>
/* M3 顶栏工具簇：surfaceContainerHigh + outlineVariant，形状用 large，不再堆阴影。 */
.wt-topbar {
  position: fixed; top: 12px; right: 14px; z-index: 46;
  display: flex; align-items: center;
}
.wt-topbar__actions {
  display: flex; align-items: center; gap: 2px;
  padding: 4px; border-radius: var(--nav-shape-lg);
  background: var(--nav-surface-high);
  border: 1px solid var(--nav-outline);
  box-shadow: var(--nav-elevation-1);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
}
.wt-topbar__error {
  max-width: 88px; padding: 4px 8px; border-radius: var(--nav-shape-full);
  background: var(--nav-error-container); color: var(--nav-on-error-container);
  font: var(--md-sys-typescale-label-large); overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap;
}
.wt-topbar__btn {
  width: 40px; height: 40px; padding: 0; border: 0; border-radius: var(--nav-shape-full); cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  background: transparent; color: var(--nav-text-2);
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard),
    box-shadow var(--md-sys-motion-standard);
}
.wt-topbar__btn:hover {
  background: var(--nav-state-hover); color: var(--nav-text);
  box-shadow: inset 0 0 0 999px transparent;
}
.wt-topbar__btn:active { background: var(--nav-state-pressed); }
.wt-topbar__btn:focus-visible {
  outline: 2px solid var(--nav-primary);
  outline-offset: 2px;
}
/* 编辑态是主操作：filled icon button（primary / onPrimary）。 */
.wt-topbar__btn--edit,
.wt-topbar__btn--done {
  background: var(--nav-primary); color: var(--nav-on-primary);
}
.wt-topbar__btn--edit:hover,
.wt-topbar__btn--done:hover {
  background: color-mix(in srgb, var(--nav-primary) 88%, var(--nav-on-primary));
  color: var(--nav-on-primary);
}

/* 移动端：贴边更紧；视觉 40、命中 44，仍高于旧版。 */
@media (max-width: 768px) {
  .wt-topbar { top: calc(8px + env(safe-area-inset-top, 0px)); right: 10px; }
  .wt-topbar__actions { gap: 0; padding: 3px; }
  .wt-topbar__btn { width: 44px; height: 44px; }
}
</style>
