# Widget Studio · 单文件示例

这里的 `*.widget` 是 Studio 内置示例，和仓库官方组件使用同一种单文件 SFC 语法：

```text
<template>  Vue 风格模板（编译为 lit-html）
<script>    export default { state / computed / methods / 生命周期 }
<config>    实例配置 schema（JSON）
<manifest>  id / name / tag / version / defaultSize / permissions
<style>     组件自身样式
```

## 使用方式

1. 打开 `/widget-studio/`；
2. 点「示例 · 时钟」或「示例 · 待办」；
3. Studio 在浏览器内调用 `src/widget-sfc/compiler.ts` 编译，并挂到当前预览区；
4. 改完源码点「刷新预览」即可看到结果。

`clock.widget` / `todo.widget` 不含 import，可以直接在 Studio 预览。
带仓库模块 import 的官方组件（如 `offwork`、`folder`）由 Vite/Registry 编译后在真实导航页 Host 中运行；Studio 预览会提示这类源码需要走 Host。
