<script setup lang="ts">
/**
 * WeTab 骨架【区域1：右上角工具簇】——对齐 WeTab 截图：
 *  右上角悬浮图标组：布局切换（简洁/完整）、编辑/完成、壁纸、设置。
 * 品牌 Logo 移至左侧贴边栏顶部。
 */
import { useRouter } from 'vue-router'
import { AppIcon, CheckIcon, DashboardIcon, EditIcon, ImageIcon, MoveIcon } from 'tdesign-icons-vue-next'

defineProps<{
  editing: boolean
  saveError: string
  /** 当前布局模式：full=完整 simple=简洁（按钮切到另一种） */
  layout: 'full' | 'simple'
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
    <div class="wt-topbar__actions">
      <span v-if="saveError" class="wt-topbar__error" :title="saveError">保存异常</span>
      <button
        class="wt-topbar__btn"
        :title="layout === 'full' ? '切换到简洁模式（纯壁纸 + 时钟 + 搜索）' : '切换到完整模式（卡片画布 + Dock）'"
        @click="emit('toggle-layout')"
      >
        <DashboardIcon size="15px" />
      </button>
      <button
        v-if="editing"
        class="wt-topbar__btn wt-topbar__btn--arrange"
        title="一键整理（苹果风格：大件有序、图标汇聚成整齐方阵）"
        @click="emit('arrange')"
      >
        <MoveIcon size="15px" />
      </button>
      <button
        class="wt-topbar__btn wt-topbar__btn--edit"
        :class="{ 'wt-topbar__btn--done': editing }"
        :title="editing ? '完成编辑' : '进入编辑（拖拽卡片、调整布局）'"
        @click="emit('toggle-edit')"
      >
        <CheckIcon v-if="editing" size="15px" />
        <EditIcon v-else size="15px" />
      </button>
      <button class="wt-topbar__btn" title="Widget Studio（开发自己的小组件）" @click="router.push('/widget-studio/')">
        <AppIcon size="16px" />
      </button>
      <button class="wt-topbar__btn" title="壁纸" @click="emit('open-settings', 'wallpaper')">
        <ImageIcon size="16px" />
      </button>
      <!-- 设置入口收敛到左侧栏底部（右上角不再重复放置） -->
    </div>
  </header>
</template>

<style scoped>
/* 右上角悬浮图标组：不再铺满通栏，与壁纸直接融合 */
.wt-topbar {
  position: fixed; top: 12px; right: 14px; z-index: 46;
  display: flex; align-items: center;
}
.wt-topbar__actions {
  display: flex; align-items: center; gap: 6px;
  padding: 5px 7px; border-radius: 999px;
  background: rgba(17, 21, 28, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
}
.wt-topbar__error { font-size: 11px; color: #ffb4be; padding: 0 4px; }
.wt-topbar__btn {
  width: 32px; height: 32px; border: 0; border-radius: 999px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  background: transparent; color: rgba(255, 255, 255, 0.85);
}
.wt-topbar__btn:hover { background: rgba(255, 255, 255, 0.16); color: #fff; }
.wt-topbar__btn--edit { background: rgba(2, 122, 255, 0.9); color: #fff; }
.wt-topbar__btn--edit:hover { background: #0268d9; color: #fff; }
.wt-topbar__btn--done { background: #0a8756; }

/* 移动端：贴边更紧 + 按钮加触摸热区（视觉缩小、命中区保持 ≥40px） */
@media (max-width: 768px) {
  .wt-topbar { top: calc(8px + env(safe-area-inset-top, 0px)); right: 10px; }
  .wt-topbar__btn { width: 36px; height: 36px; }
}
</style>
