<script setup lang="ts">
withDefaults(defineProps<{
  title?: string
  bordered?: boolean
  headerBordered?: boolean
  shadow?: boolean | string
  hoverable?: boolean
  compact?: boolean
}>(), { bordered: true, hoverable: false, compact: false })
</script>

<template>
  <section class="m3-card" :class="{ 'm3-card--flat': !bordered, 'm3-card--hover': hoverable }">
    <header v-if="title || $slots.title || $slots.header" class="m3-card__header" :class="{ 'm3-card__header--border': headerBordered }">
      <slot name="title">{{ title }}</slot>
      <slot name="header" />
    </header>
    <div class="m3-card__body" :class="{ '!p-3': compact }"><slot /></div>
    <footer v-if="$slots.footer || $slots.actions" class="m3-card__footer"><slot name="footer" /><slot name="actions" /></footer>
  </section>
</template>
