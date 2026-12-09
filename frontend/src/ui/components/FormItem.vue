<script setup lang="ts">
withDefaults(defineProps<{ label?: string; required?: boolean; name?: string }>(), { required: false })
</script>

<template>
  <div class="m3-form-item">
    <label v-if="label" class="m3-form-item__label">{{ label }}<em v-if="required">*</em></label>
    <slot />
    <div v-if="$slots.help" class="m3-form-item__help"><slot name="help" /></div>
  </div>
</template>
