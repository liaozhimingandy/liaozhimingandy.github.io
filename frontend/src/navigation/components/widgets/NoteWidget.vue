<script setup lang="ts">
/** 多条备忘录：新增、编辑、删除，失焦即写回 localStorage。 */
import { computed, ref, watch } from 'vue'
import { uid } from '../../defaults.ts'
import type { NavCard, NoteCardData, NoteItem } from '../../types.ts'

const props = defineProps<{ card: NavCard }>()
const emit = defineEmits<{ (e: 'update-data', data: NoteCardData): void }>()

const data = computed(() => (props.card.data ?? {}) as NoteCardData)
const notes = ref<NoteItem[]>([...(data.value.notes ?? [])])
watch(() => props.card.id, () => {
  notes.value = [...((props.card.data as NoteCardData | undefined)?.notes ?? [])]
})

function save(): void {
  emit('update-data', {
    ...data.value,
    notes: notes.value.map((n) => ({ ...n })),
    updatedAt: Date.now(),
  })
}
function addNote(): void {
  notes.value.push({ id: uid('note'), text: '', createdAt: Date.now() })
  save()
}
function removeNote(id: string): void {
  notes.value = notes.value.filter((n) => n.id !== id)
  save()
}
</script>

<template>
  <div class="w-note">
    <div class="note-head">
      <span>📝 备忘录</span>
      <button class="note-add" title="新增笔记" @click.stop="addNote">＋</button>
    </div>
    <div class="note-list">
      <div v-for="note in notes" :key="note.id" class="note-row">
        <textarea
          v-model="note.text"
          class="note-input"
          placeholder="写点什么…（失焦自动保存）"
          @blur="save"
          @pointerdown.stop
        />
        <button class="note-del" title="删除这条" @click.stop="removeNote(note.id)">×</button>
      </div>
      <div v-if="!notes.length" class="note-empty">还没有笔记，点右上角 ＋ 添加</div>
    </div>
  </div>
</template>

<style scoped>
.w-note { height: 100%; display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; }
.note-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--nav-text-2); }
.note-add { border: 0; background: rgba(255, 255, 255, 0.3); color: var(--nav-text); border-radius: 6px; width: 20px; height: 20px; cursor: pointer; line-height: 1; }
.note-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.note-row { display: flex; align-items: flex-start; gap: 4px; border-bottom: 1px dashed rgba(120, 130, 145, 0.24); padding-bottom: 4px; }
.note-input {
  flex: 1; min-height: 34px; resize: none; border: 0; outline: none;
  background: transparent; color: var(--nav-text); font: inherit; font-size: 12.5px; line-height: 1.5;
}
.note-input::placeholder { color: var(--nav-text-3); }
.note-del { border: 0; background: transparent; color: var(--nav-text-3); cursor: pointer; font-size: 14px; padding: 0 2px; }
.note-del:hover { color: #e34d59; }
.note-empty { font-size: 11px; color: var(--nav-text-3); padding: 12px 0; text-align: center; }
</style>
