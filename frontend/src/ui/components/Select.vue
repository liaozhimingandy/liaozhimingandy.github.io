<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { ChevronDownIcon, CloseIcon } from '@/ui/icons'
type SelectValue = string | number | boolean | null | undefined
const props = withDefaults(defineProps<{
  modelValue?: SelectValue | SelectValue[]
  options?: Array<{ label?: string; value?: SelectValue; content?: string }>
  placeholder?: string
  clearable?: boolean
  multiple?: boolean
  disabled?: boolean
  size?: 'small' | 'medium' | 'large'
}>(), { modelValue: undefined, options: () => [], placeholder: '请选择', size: 'medium' })
const emit = defineEmits<{ 'update:modelValue': [value: SelectValue | SelectValue[]]; change: [value: SelectValue | SelectValue[]] }>()

const open = ref(false)
const host = ref<HTMLElement | null>(null)
const registered = ref<Array<{ label: string; value: SelectValue }>>([])

function registerOption(option: { label: string; value: SelectValue }): void {
  if (!registered.value.some((it) => it.value === option.value)) registered.value.push(option)
}
function unregisterOption(value: SelectValue): void {
  registered.value = registered.value.filter((it) => it.value !== value)
}
provide('m3-select', { registerOption, unregisterOption })

const allOptions = computed(() => {
  const fromProp = props.options.map((it) => ({ label: it.label ?? it.content ?? String(it.value), value: it.value }))
  const merged = [...fromProp]
  for (const it of registered.value) {
    if (!merged.some((x) => x.value === it.value)) merged.push(it)
  }
  return merged
})
const selected = computed<SelectValue[]>(() => {
  if (Array.isArray(props.modelValue)) return props.modelValue
  return props.modelValue === undefined || props.modelValue === null || props.modelValue === '' ? [] : [props.modelValue]
})
const selectedOptions = computed(() => allOptions.value.filter((it) => selected.value.some((v) => v === it.value)))
const label = computed(() => selectedOptions.value.map((it) => it.label).join('、'))

function choose(value: SelectValue): void {
  if (props.multiple) {
    const current = Array.isArray(props.modelValue) ? props.modelValue : []
    const next = current.some((v) => v === value) ? current.filter((v) => v !== value) : [...current, value]
    emit('update:modelValue', next)
    emit('change', next)
    return
  }
  emit('update:modelValue', value)
  emit('change', value)
  open.value = false
}
function clear(event: Event): void {
  event.stopPropagation()
  const next = props.multiple ? [] : ''
  emit('update:modelValue', next)
  emit('change', next)
}
function onDocumentClick(event: MouseEvent): void {
  if (!host.value?.contains(event.target as Node)) open.value = false
}
onMounted(() => document.addEventListener('click', onDocumentClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
watch(() => props.disabled, (v) => { if (v) open.value = false })
</script>

<template>
  <div ref="host" class="m3-select">
    <div
      class="m3-select__control"
      :class="{ 'm3-field--disabled': disabled }"
      role="combobox"
      tabindex="0"
      :aria-expanded="open"
      @click="!disabled && (open = !open)"
      @keydown.enter.prevent="!disabled && (open = !open)"
    >
      <span v-if="multiple && selectedOptions.length" class="m3-select__chips">
        <span v-for="it in selectedOptions" :key="String(it.value)" class="m3-tag m3-tag--primary">{{ it.label }}</span>
      </span>
      <span v-else class="m3-select__value" :class="{ 'm3-select__placeholder': !label }">{{ label || placeholder }}</span>
      <button v-if="clearable && selectedOptions.length" class="m3-field__clear" type="button" aria-label="清空" @click="clear">
        <CloseIcon :size="14" />
      </button>
      <ChevronDownIcon :size="16" aria-hidden="true" />
    </div>
    <div v-if="open" class="m3-select__menu" role="listbox">
      <button
        v-for="it in allOptions"
        :key="String(it.value)"
        class="m3-select__option"
        type="button"
        role="option"
        :aria-selected="selected.some((v) => v === it.value)"
        @click="choose(it.value)"
      >
        <span>{{ it.label }}</span>
        <span v-if="selected.some((v) => v === it.value)" aria-hidden="true">✓</span>
      </button>
    </div>
  </div>
</template>
