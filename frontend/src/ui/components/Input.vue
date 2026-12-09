<script setup lang="ts">
import { computed, useAttrs } from 'vue'
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  modelValue?: string | number
  placeholder?: string
  type?: string
  size?: 'small' | 'medium' | 'large'
  clearable?: boolean
  disabled?: boolean
}>(), { modelValue: '', type: 'text', size: 'medium' })
const emit = defineEmits<{ 'update:modelValue': [value: string | number]; enter: [value: string | number] }>()
const attrs = useAttrs()
const cleanAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})
const classes = computed(() => [
  'm3-field',
  `m3-field--${props.size}`,
  { 'm3-field--disabled': props.disabled },
  attrs.class,
])
function onInput(event: Event): void {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}
function onEnter(): void {
  emit('enter', props.modelValue)
}
function clear(): void {
  emit('update:modelValue', '')
}
</script>

<template>
  <div :class="classes" :style="attrs.style">
    <span v-if="$slots['prefix-icon']" class="m3-field__prefix"><slot name="prefix-icon" /></span>
    <input
      v-bind="cleanAttrs"
      class="m3-field__input"
      :value="modelValue"
      :type="type"
      :placeholder="placeholder"
      :disabled="disabled"
      @input="onInput"
      @keydown.enter.prevent="onEnter"
    />
    <span v-if="$slots['suffix-icon']" class="m3-field__suffix"><slot name="suffix-icon" /></span>
    <button v-if="clearable && modelValue !== '' && modelValue != null" class="m3-field__clear" type="button" aria-label="清空" @click="clear">×</button>
  </div>
</template>
