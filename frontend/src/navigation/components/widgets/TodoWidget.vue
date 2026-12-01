<script setup lang="ts">
/** 待办清单：新增、勾选完成、删除，数据与画布一起落盘。 */
import { computed, ref, watch } from 'vue'
import { uid } from '../../defaults.ts'
import type { NavCard, TodoCardData } from '../../types.ts'

const props = defineProps<{ card: NavCard }>()
const emit = defineEmits<{ (e: 'update-data', data: TodoCardData): void }>()

const data = computed(() => (props.card.data ?? {}) as TodoCardData)
const items = ref<Array<{ id: string; text: string; done: boolean }>>([...(data.value.items ?? [])])
const draft = ref('')
watch(() => props.card.id, () => { items.value = [...((props.card.data as TodoCardData | undefined)?.items ?? [])] })

const remaining = computed(() => items.value.filter((i) => !i.done).length)

function save(): void {
  emit('update-data', { items: items.value.map((i) => ({ ...i })) })
}
function add(): void {
  const text = draft.value.trim()
  if (!text) return
  items.value.push({ id: uid('todo'), text, done: false })
  draft.value = ''
  save()
}
function toggle(id: string): void {
  const target = items.value.find((i) => i.id === id)
  if (!target) return
  target.done = !target.done
  save()
}
function remove(id: string): void {
  items.value = items.value.filter((i) => i.id !== id)
  save()
}
</script>

<template>
  <div class="w-todo">
    <div class="todo-head">
      <span>✅ 待办</span>
      <span class="todo-count">剩 {{ remaining }} 项</span>
    </div>
    <div class="todo-list">
      <div v-for="item in items" :key="item.id" class="todo-row">
        <input type="checkbox" :checked="item.done" @change="toggle(item.id)" @pointerdown.stop />
        <span class="todo-text" :class="{ 'todo-text--done': item.done }">{{ item.text }}</span>
        <button class="todo-del" title="删除" @click.stop="remove(item.id)">×</button>
      </div>
      <div v-if="!items.length" class="todo-empty">今天想完成什么？</div>
    </div>
    <div class="todo-add">
      <input v-model="draft" placeholder="添加待办，回车确认" @keydown.enter.prevent="add" @pointerdown.stop />
      <button @click.stop="add">＋</button>
    </div>
  </div>
</template>

<style scoped>
.w-todo { height: 100%; display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; }
.todo-head { display: flex; justify-content: space-between; font-size: 12px; color: var(--nav-text-2); }
.todo-count { font-size: 10.5px; }
.todo-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 3px; }
.todo-row { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.todo-row input { accent-color: var(--td-brand-color); cursor: pointer; }
.todo-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--nav-text); }
.todo-text--done { text-decoration: line-through; color: var(--nav-text-3); }
.todo-del { border: 0; background: transparent; color: var(--nav-text-3); cursor: pointer; }
.todo-del:hover { color: #e34d59; }
.todo-empty { font-size: 11px; color: var(--nav-text-3); padding: 10px 0; }
.todo-add { display: flex; gap: 5px; }
.todo-add input {
  flex: 1; min-width: 0; border: 1px solid rgba(255, 255, 255, 0.45); border-radius: 8px;
  background: rgba(255, 255, 255, 0.22); padding: 5px 8px; font-size: 11.5px;
  outline: none; color: var(--nav-text);
}
.todo-add input::placeholder { color: var(--nav-text-3); }
.todo-add button { border: 0; border-radius: 8px; background: var(--td-brand-color); color: #fff; width: 28px; cursor: pointer; }
</style>
