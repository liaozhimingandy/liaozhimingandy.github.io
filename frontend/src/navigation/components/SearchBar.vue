<script setup lang="ts">
/**
 * WeTab 风格搜索框：左侧引擎图标，右侧「下拉切换」按钮列出全部引擎（百度/Google/必应/搜狗）。
 * 回车/点击在新标签页打开搜索结果；纯网页实现，不依赖扩展 API。
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { CheckIcon, ChevronDownIcon, SearchIcon } from 'tdesign-icons-vue-next'
import SearchEngineLogo from './SearchEngineLogo.vue'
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
    <SearchEngineLogo class="wt-search__engine" :engine="active" :size="30" />
    <input
      v-model="query"
      class="wt-search__input"
      type="search"
      autocomplete="off"
      enterkeyhint="search"
      :placeholder="active.placeholder"
      aria-label="搜索"
    />
    <!-- 引擎切换：M3 search bar trailing icon button + menu -->
    <div class="wt-search__switch">
      <button
        class="wt-search__submit"
        type="button"
        aria-label="切换搜索引擎"
        aria-haspopup="listbox"
        :aria-expanded="menuOpen"
        :title="`搜索引擎：${active.name}（点击切换）`"
        @click.stop="menuOpen = !menuOpen"
      >
        <SearchIcon v-if="!query" size="18px" />
        <ChevronDownIcon size="16px" :class="{ 'chev-up': menuOpen }" />
      </button>
      <div v-if="menuOpen" class="wt-search__menu" role="listbox" aria-label="搜索引擎">
        <button
          v-for="eng in SEARCH_ENGINES"
          :key="eng.id"
          type="button"
          role="option"
          :aria-selected="eng.id === engine"
          class="wt-search__option"
          :class="{ 'wt-search__option--active': eng.id === engine }"
          @click.stop="pickEngine(eng.id)"
        >
          <SearchEngineLogo :engine="eng" :size="22" />
          <span>{{ eng.name }}</span>
          <CheckIcon v-if="eng.id === engine" class="wt-search__check" size="16px" />
        </button>
      </div>
    </div>
  </form>
</template>

<style scoped>
/* M3 search bar：surfaceContainerHigh、full shape、56dp 高；焦点用 primary 描边。 */
.wt-search {
  display: flex; align-items: center; gap: 12px;
  width: min(620px, 92vw); height: 56px; padding: 0 8px 0 16px;
  margin: 0 auto; box-sizing: border-box;
  background: var(--nav-surface-high);
  border: 1px solid var(--nav-outline);
  border-radius: var(--nav-shape-full);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  box-shadow: var(--nav-elevation-1);
  transition: border-color var(--md-sys-motion-standard), box-shadow var(--md-sys-motion-standard);
}
.wt-search:focus-within {
  border-color: var(--nav-primary);
  box-shadow: var(--nav-elevation-2), 0 0 0 1px var(--nav-primary);
}
.wt-search__engine { flex: none; }
.wt-search__input {
  flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent;
  font: var(--md-sys-typescale-body-large); color: var(--nav-text);
  caret-color: var(--nav-primary);
}
.wt-search__input::placeholder { color: var(--nav-text-3); }
.wt-search__switch { position: relative; flex: none; display: flex; }
.wt-search__submit {
  width: 40px; height: 40px; flex: none; border: 0; border-radius: var(--nav-shape-full); cursor: pointer;
  color: var(--nav-text-2); background: transparent;
  display: flex; align-items: center; justify-content: center; gap: 1px;
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.wt-search__submit:hover { background: var(--nav-state-hover); color: var(--nav-text); }
.wt-search__submit:active { background: var(--nav-state-pressed); }
.wt-search__submit:focus-visible { outline: 2px solid var(--nav-primary); outline-offset: 2px; }
.chev-up { transform: rotate(180deg); transition: transform var(--md-sys-motion-standard); }
/* M3 menu：surfaceContainer、medium shape、48dp 选项。 */
.wt-search__menu {
  position: absolute; top: 46px; right: 0; z-index: 50;
  min-width: 196px; padding: 8px; border-radius: var(--nav-shape-md);
  background: var(--nav-surface);
  border: 1px solid var(--nav-outline);
  box-shadow: var(--nav-elevation-2);
  display: flex; flex-direction: column; gap: 2px;
}
.wt-search__option {
  display: flex; align-items: center; gap: 10px; min-height: 48px;
  border: 0; background: transparent; border-radius: var(--nav-shape-sm);
  padding: 0 12px; cursor: pointer;
  font: var(--md-sys-typescale-label-large); color: var(--nav-text);
  text-align: left;
  transition: background-color var(--md-sys-motion-standard), color var(--md-sys-motion-standard);
}
.wt-search__option:hover { background: var(--nav-state-hover); }
.wt-search__option--active {
  background: var(--nav-secondary-container);
  color: var(--nav-on-secondary-container);
}
.wt-search__check { margin-left: auto; color: var(--nav-primary); }

@media (max-width: 640px) {
  .wt-search { height: 52px; padding-left: 14px; gap: 10px; }
}
</style>
