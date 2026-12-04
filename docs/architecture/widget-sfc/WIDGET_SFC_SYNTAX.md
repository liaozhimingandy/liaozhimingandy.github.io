# .widget 文件格式与语法

第一版 `.widget` 由五个顶层区块组成：

```text
<template>...</template>
<script>export default {...}</script>
<config>{...}</config>
<manifest>{...}</manifest>   <!-- 可选 -->
<style>...</style>
```

- `template`、`script` 必填；
- `config`、`manifest` 可选（示例都提供）；
- `style` 最多一个，第一版只接受纯 CSS；
- 不允许出现未知顶层区块；重复 `template` / `script` / `config` / `manifest` 会报错。

## 1. template

### 支持

| 语法 | 示例 | 编译结果 |
|---|---|---|
| 文本插值 | `{{ title }}` | `${__interp(title)}` |
| 条件渲染 | `v-if` / `v-else-if` / `v-else` | 三元表达式，未命中返回 `nothing` |
| 列表渲染 | `v-for="item in items"`、`(item, index) in items` | `.map(... => __html\`...\`)` |
| 事件绑定 | `@click="save"`、`@click="remove(item.id)"` | 事件监听函数，支持 `$event` |
| 动态 class | `:class="{ active: active }"` | `__class(...)` |
| 动态 style | `:style="{ color: color }"` | `__style(...)` |
| 普通属性绑定 | `:title="title"` | `title="${title}"` |
| 属性绑定 `.prop` | `:checked.prop="item.done"` | `.checked=${item.done}` |

### 不支持（会报错，不静默忽略）

- `v-html`、`v-text`、`v-model`、`v-slot`、`v-once`；
- 同一元素同时使用 `v-for` 和 `v-if`（第一版限制）；
- 事件修饰符除 `.stop` / `.prevent` / `.self` 以外；
- 没有属性名的 `v-bind="object"`；
- 组件/插槽（`.widget` 第一版只输出原生 HTML）。

`key` / `ref` 会被忽略，不输出到 DOM。

### 求值上下文

模板表达式可访问：

- `state` 字段（可读写）；
- `<config>` 默认值与 Host 实例配置合并后的 `props`；
- `computed`；
- `methods`（已绑定组件实例）；
- `data`（Host 注入的只读数据快照）；
- `context`（Host 注入的 `WidgetContext`）；
- `layout` / `editing` / `compact` / `size` / `title`；
- `emitUpdate(data, options)`。

## 2. script

```js
export default {
  name: 'clock-sfc',
  state() {
    return { now: new Date(), timer: null }
  },
  computed: {
    time() {
      return this.state.now.toLocaleTimeString()
    },
  },
  methods: {
    tick() {
      this.state.now = new Date()
    },
  },
  onWidgetCreate() {},
  onWidgetMount() {},
  onWidgetActivate() {},
  onWidgetUpdate(changes) {},
  onWidgetDeactivate() {},
  onWidgetUnmount() {},
  onWidgetDestroy() {},
}
```

### state

- `state()` 只在组件构造时执行一次；
- 返回对象会被递归 Proxy 包裹；
- 对象/数组属性赋值、数组 push/filter 等变化会触发 Lit 重新渲染；
- 不要依赖 Vue 的 `ref` / `reactive`。

### computed

- 每次 `render()` 重新求值；
- `this` 是组件实例，可访问 `this.state`、`this.props`、`this.data`、`this.context`；
- 不做缓存；依赖变化由 state Proxy 触发渲染。

### methods

- 方法绑定到组件实例；
- 模板和生命周期中可以直接调用；
- 修改 state 后仍由 Proxy 触发渲染。

### watch

第一版**未实现** `watch`。数据变化请优先用 `state` + `computed`，或由 `onWidgetUpdate` 处理 Host 注入的 data/config 变化。

### 生命周期

只支持 P1 Contract 的七个钩子，名称固定：

```text
onWidgetCreate
onWidgetMount
onWidgetActivate
onWidgetUpdate(changes)
onWidgetDeactivate
onWidgetUnmount
onWidgetDestroy
```

生命周期由 Host 调用，不依赖 Lit 的 `connectedCallback`。详细顺序见 `WIDGET_SFC_LIFECYCLE.md`。

### 限制

- 第一版只接受 `export default { ... }` 对象字面量；
- 只接受 JavaScript，`<script lang="ts">` 会报错；
- 不允许 `import` / `export` 其他成员；需要共享能力时通过 `context` 或 SDK 暴露；
- 不暴露 Vue 实例或 Vue 响应式对象。

## 3. style

```css
:host {
  display: block;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
```

- 编译后进入 Lit `static styles`，默认落在 Shadow DOM；
- 支持 `--widget-text`、`--widget-muted`、`--widget-accent` 等现有主题变量；
- 建议 `:host` 宽高 100%，内部使用 `box-sizing`、`overflow` 和 `clamp()`/container query 适配；
- 不污染导航页 Grid；
- 第一版不支持 Sass/Less，不支持 `<style lang="...">`；
- 多个实例共享同一份 CSS，但 DOM 作用域各自隔离。

## 4. config

```json
{
  "compact": {
    "type": "boolean",
    "label": "紧凑模式",
    "default": false
  }
}
```

- JSON 对象，key 是配置项名；
- `default` 会被编译器提取为 SFC 运行时默认值；
- `configSchema` 自动写入 Manifest；
- 生效优先级：`<config>` 默认 → Host 安装级 → Host 卡片实例级；当前 Host 安装级为空；
- 运行时 `<config>` 默认值与 `config.config.value` 浅合并成模板 `props`；
- 第一版不对 `type` 做强制校验，`type` / `label` 供后续配置面板消费。

## 5. manifest

```json
{
  "id": "also.clock-sfc",
  "name": "SFC 时钟",
  "description": "由 clock.widget 编译的示例时钟组件",
  "tag": "also-clock-sfc",
  "version": "1.0.0",
  "defaultSize": "medium",
  "permissions": []
}
```

### 自动生成

未在 `<manifest>` 提供时，编译器生成：

- `id`：`also.<文件名>`
- `name`：文件名
- `version`：`1.0.0`
- `sdkVersion`：当前 `WIDGET_SDK_VERSION`
- `publisherId`：`also`
- `entry`：源文件名
- `tag`：`also-<文件名>`
- `configSchema`：`<config>` 内容
- `permissions`：`[]`

### 开发者提供/覆盖

- `id` / `tag`：避免与现有组件冲突（示例使用独立 tag）；
- `name` / `description`；
- `version` / `sdkVersion`；
- `defaultSize`；
- `permissions`；
- `dataSchema`；
- `compatibility`。

### 发布系统补充

发布系统后续可补充审核状态、下载地址、签名、市场元数据；`WidgetManifest` 形状不变。

## 6. 示例

完整源文件：

- `frontend/src/widget-sfc/examples/clock.widget`
- `frontend/src/widget-sfc/examples/todo.widget`

编译产物：

- `frontend/src/widget-sfc/examples/clock-sfc.ts`
- `frontend/src/widget-sfc/examples/todo-sfc.ts`
