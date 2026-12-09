<script setup lang="ts">
withDefaults(defineProps<{ labelWidth?: string; layout?: 'vertical' | 'inline' }>(), { layout: 'vertical' })
</script>

<template>
  <form class="m3-form" @submit.prevent><slot /></form>
</template>
