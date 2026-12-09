<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <header class="topbar">
    <div class="brand"><RouterLink to="/">tools</RouterLink></div>
  </header>
  <div class="app">
    <div class="not-found">
      <div class="not-found-code">404</div>
      <h1>页面不存在</h1>
      <p>没有找到这个工具的路由。请确认地址，或返回工具集首页。</p>
      <RouterLink to="/"><M3Button theme="primary">返回工具集</M3Button></RouterLink>
    </div>
  </div>
</template>

<style scoped>
.not-found {
  padding: 96px 24px;
  text-align: center;
}
.not-found-code {
  font-size: 72px;
  font-weight: 700;
  line-height: 1;
  color: var(--md-sys-color-primary, #0061a4);
}
.not-found h1 {
  margin: 16px 0 8px;
  font-size: 22px;
}
.not-found p {
  margin: 0 0 24px;
  color: var(--md-sys-color-on-surface-variant, #666);
}
</style>
