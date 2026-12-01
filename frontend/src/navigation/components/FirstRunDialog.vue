<script setup lang="ts">
/**
 * 首次使用引导（本地无任何布局数据时弹出，登录恢复云端数据则不弹）：
 *  - 极简单模式：空画布 + 空 Dock，没有任何预置图标，用户自己添加；
 *  - 默认模式：内置「首页 + AI/娱乐/工具/办公/游戏」默认分类与常用网址，
 *    后续同样可以自由自定义（增删卡片/分类/设置均不受限）。
 * 选择结果立即落盘当前作用域，下次进入不再弹出。
 */
const emit = defineEmits<{
  (e: 'choose', mode: 'empty' | 'default'): void
}>()
</script>

<template>
  <div class="setup-mask" role="dialog" aria-label="选择初始模式">
    <div class="setup-card">
      <h2 class="setup-title">欢迎使用 Also 导航</h2>
      <p class="setup-sub">选择一种初始方式，之后随时可以自由自定义</p>
      <div class="setup-options">
        <button class="setup-option" type="button" @click="emit('choose', 'empty')">
          <span class="setup-option__icon">
            <svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">
              <rect x="8" y="8" width="32" height="32" rx="8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="5 5" />
              <path d="M24 18v12M18 24h12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
            </svg>
          </span>
          <span class="setup-option__name">极简单模式</span>
          <span class="setup-option__desc">干净空画布，没有任何预置图标，全部由你自己添加</span>
        </button>
        <button class="setup-option" type="button" @click="emit('choose', 'default')">
          <span class="setup-option__icon">
            <svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">
              <rect x="6" y="8" width="16" height="14" rx="4" fill="currentColor" opacity="0.85" />
              <rect x="26" y="8" width="16" height="14" rx="4" fill="currentColor" opacity="0.55" />
              <rect x="6" y="26" width="16" height="14" rx="4" fill="currentColor" opacity="0.55" />
              <rect x="26" y="26" width="16" height="14" rx="4" fill="currentColor" opacity="0.85" />
            </svg>
          </span>
          <span class="setup-option__name">默认模式</span>
          <span class="setup-option__desc">内置首页与 AI / 娱乐 / 工具 / 办公 / 游戏分类和常用网址，可再自由增删</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.setup-mask {
  position: fixed; inset: 0; z-index: 200;
  display: flex; align-items: center; justify-content: center;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  animation: setup-in 0.25s ease;
}
@keyframes setup-in { from { opacity: 0; } to { opacity: 1; } }
.setup-card {
  width: min(620px, 92vw);
  border-radius: 22px;
  padding: 30px 30px 26px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.35);
  animation: card-in 0.3s ease;
}
@keyframes card-in { from { opacity: 0; transform: translateY(14px) scale(0.97); } to { opacity: 1; transform: none; } }
.setup-title { margin: 0; font-size: 20px; font-weight: 700; color: #0f172a; text-align: center; }
.setup-sub { margin: 8px 0 22px; font-size: 13px; color: #64748b; text-align: center; }
.setup-options { display: flex; gap: 14px; }
.setup-option {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 22px 16px 20px;
  border: 1.5px solid #e2e8f0; border-radius: 16px;
  background: #f8fafc; color: #027aff;
  cursor: pointer; text-align: center;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease, background 0.18s ease;
}
.setup-option:hover {
  border-color: #027aff; background: #eff6ff;
  box-shadow: 0 10px 26px rgba(2, 122, 255, 0.18); transform: translateY(-2px);
}
.setup-option__icon { color: #027aff; }
.setup-option__name { font-size: 15px; font-weight: 700; color: #0f172a; }
.setup-option__desc { font-size: 12px; line-height: 1.6; color: #64748b; }
@media (max-width: 560px) {
  .setup-options { flex-direction: column; }
}
</style>
