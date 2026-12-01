<script setup lang="ts">
/**
 * WeTab 风格搜索框：左侧引擎图标，右侧「下拉切换」按钮列出全部引擎（百度/Google/必应/搜狗）。
 * 回车/点击在新标签页打开搜索结果；纯网页实现，不依赖扩展 API。
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { ChevronDownIcon, SearchIcon } from 'tdesign-icons-vue-next'
import { SEARCH_ENGINES } from '../search.ts'
import type { SearchEngineId } from '../types.ts'

const props = defineProps<{ engine: SearchEngineId }>()
const emit = defineEmits<{
  (e: 'update:engine', value: SearchEngineId): void
  (e: 'search', query: string): void
}>()

const query = ref('')
const menuOpen = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const active = computed(() => SEARCH_ENGINES.find((e) => e.id === props.engine) ?? SEARCH_ENGINES[0])

function pickEngine(id: SearchEngineId): void {
  menuOpen.value = false
  if (id !== props.engine) emit('update:engine', id)
}

/** 点击组件外部时收起引擎下拉。 */
function onDocClick(e: MouseEvent): void {
  if (menuOpen.value && rootRef.value && !rootRef.value.contains(e.target as Node)) {
    menuOpen.value = false
  }
}

document.addEventListener('click', onDocClick)
onBeforeUnmount(() => document.removeEventListener('click', onDocClick))

function submit(): void {
  if (!query.value.trim()) return
  emit('search', query.value.trim())
}
</script>

<template>
  <form ref="rootRef" class="wt-search" role="search" @submit.prevent="submit">
    <span class="wt-search__engine" :style="{ background: active.color }" :title="active.name">{{ active.mark }}</span>
    <input
      v-model="query"
      class="wt-search__input"
      type="search"
      autocomplete="off"
      :placeholder="active.placeholder"
      aria-label="搜索"
    />
    <!-- 引擎下拉切换（WeTab 交互：右侧按钮展开引擎列表） -->
    <div class="wt-search__switch">
      <button
        class="wt-search__submit"
        type="button"
        :title="`搜索引擎：${active.name}（点击切换）`"
        @click.stop="menuOpen = !menuOpen"
      >
        <SearchIcon v-if="!query" size="17px" />
        <ChevronDownIcon size="15px" :class="{ 'chev-up': menuOpen }" />
      </button>
      <div v-if="menuOpen" class="wt-search__menu">
        <button
          v-for="eng in SEARCH_ENGINES"
          :key="eng.id"
          type="button"
          class="wt-search__option"
          :class="{ 'wt-search__option--active': eng.id === engine }"
          @click.stop="pickEngine(eng.id)"
        >
          <span class="option-mark" :style="{ background: eng.color }">{{ eng.mark }}</span>
          <span>{{ eng.name }}</span>
        </button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.wt-search {
  display: flex; align-items: center; gap: 10px;
  width: min(620px, 92vw); height: 44px; padding: 0 8px 0 10px;
  margin: 0 auto; box-sizing: border-box;
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.9);
  border-radius: 999px;
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  box-shadow: 0 10px 32px rgba(15, 23, 42, 0.14);
  transition: box-shadow 0.2s ease, transform 0.2s ease;
}
.wt-search:focus-within { box-shadow: 0 14px 38px rgba(15, 23, 42, 0.22); transform: translateY(-1px); }
.wt-search__engine {
  width: 30px; height: 30px; flex: none; border-radius: 9px;
  color: #fff; font-size: 14px; font-weight: 700;
  display: flex; align-items: center; justify-content: center;
}
.wt-search__input {
  flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent;
  font-size: 13.5px; color: #1f2329;
}
.wt-search__input::placeholder { color: #8a94a3; }
.wt-search__switch { position: relative; flex: none; display: flex; }
.wt-search__submit {
  width: 32px; height: 32px; flex: none; border: 0; border-radius: 50%; cursor: pointer;
  color: #5c6673; background: transparent; display: flex; align-items: center; justify-content: center; gap: 1px;
}
.wt-search__submit:hover { background: rgba(31, 35, 41, 0.07); color: #027aff; }
.chev-up { transform: rotate(180deg); transition: transform 0.15s ease; }
.wt-search__menu {
  position: absolute; top: 38px; right: 0; z-index: 50;
  min-width: 132px; padding: 5px; border-radius: 12px;
  background: rgba(255, 255, 255, 0.97); border: 1px solid rgba(229, 233, 240, 0.9);
  box-shadow: 0 14px 34px rgba(15, 23, 42, 0.18);
  display: flex; flex-direction: column; gap: 2px;
}
.wt-search__option {
  display: flex; align-items: center; gap: 8px; border: 0; background: transparent;
  border-radius: 8px; padding: 6px 8px; cursor: pointer; font-size: 12.5px; color: #1f2329;
}
.wt-search__option:hover { background: rgba(2, 122, 255, 0.08); }
.wt-search__option--active { color: #027aff; font-weight: 600; }
.option-mark {
  width: 20px; height: 20px; border-radius: 6px; flex: none;
  color: #fff; font-size: 10px; font-weight: 700;
  display: flex; align-items: center; justify-content: center;
}

:global(.nav-page--dark) .wt-search {
  background: rgba(24, 29, 38, 0.78);
  border-color: rgba(255, 255, 255, 0.16);
}
:global(.nav-page--dark) .wt-search__input { color: #f3f4f6; }
:global(.nav-page--dark) .wt-search__submit { color: #cbd5e1; }
:global(.nav-page--dark) .wt-search__menu { background: rgba(28, 33, 43, 0.97); border-color: rgba(255, 255, 255, 0.14); }
:global(.nav-page--dark) .wt-search__option { color: #e5e7eb; }
</style>
