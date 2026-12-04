# Widget SFC 开发者指南

## 1. 最小示例

````widget
<template>
  <div class="hello">
    <strong>{{ message }}</strong>
    <button @click="bump">+1</button>
  </div>
</template>

<script>
export default {
  state() {
    return { count: 0 }
  },
  computed: {
    message() {
      return `点击了 ${this.state.count} 次`
    },
  },
  methods: {
    bump() {
      this.state.count += 1
    },
  },
}
</script>

<config>
{
  "compact": {
    "type": "boolean",
    "label": "紧凑模式",
    "default": false
  }
}
</config>

<manifest>
{
  "id": "also.hello-sfc",
  "name": "Hello SFC",
  "tag": "also-hello-sfc"
}
</manifest>

<style>
:host {
  display: block;
  width: 100%;
  height: 100%;
}
.hello {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 100%;
  padding: 12px;
}
</style>
````

## 2. 开发流程

```text
1. 新建 xxx.widget
2. 写 template / script / config / style / manifest
3. 编译：
   npm run build:widgets
   或由 Vite 插件在 dev/build 时自动处理
4. 产物：xxx-sfc.ts
5. 在 Registry 登记 Manifest 与 load（示例见 sfc-widgets.ts）
6. 在 NavCard 中显式指定 widgetId（SFC 示例接入方式）
7. 测试
```

### 命令

```bash
cd frontend
npm run build:widgets
npm run typecheck
npm test
npm run build
```

## 3. 数据与配置

### 读取 Host 数据

```js
computed: {
  items() {
    return Array.isArray(this.data.items) ? this.data.items : []
  },
},
```

### 读取配置

```js
computed: {
  compactMode() {
    return Boolean(this.props.compact)
  },
},
```

`props` 是 `<config>` 默认值与 Host 实例配置合并后的结果。

### 回写数据

```js
methods: {
  save() {
    this.emitUpdate({ items: this.state.items })
  },
},
```

底层仍调用 SDK `emitWidgetUpdate`，Host 校验身份后按 merge/replace/remove patch。

### 处理 Host 重新注入数据

```js
onWidgetUpdate(changes) {
  if (changes && changes.reason === 'data') {
    this.state.items = Array.isArray(changes.config.data.items)
      ? changes.config.data.items.map((item) => ({ ...item }))
      : []
  }
},
```

不要假设 `onWidgetUpdate` 会自动同步 state；由组件自己决定。

## 4. 生命周期

- `onWidgetCreate`：一次性初始化；
- `onWidgetMount`：需要 DOM 尺寸/焦点时；
- `onWidgetActivate`：恢复定时器/订阅；
- `onWidgetUpdate`：Host 配置/数据/布局/编辑态变化；
- `onWidgetDeactivate`：暂停；
- `onWidgetUnmount` / `onWidgetDestroy`：释放。

重复启动要加 guard，避免重复 timer / listener：

```js
start() {
  if (this.state.timer !== null) return
  this.state.timer = setInterval(() => this.tick(), 1000)
}
```

## 5. 样式

- 使用 `:host { width:100%; height:100%; }`；
- 用 `box-sizing`、`min-width:0`、`overflow` 防止撑破 Host 卡片；
- 通过 `--widget-*` 变量适配主题；
- 需要按卡片尺寸适配时用 `container-type: size` + `@container` 或 `clamp()`；
- 不写全局选择器（`body` / `*` / 导航页 class）。

## 6. 调试

- 编译错误会打印区块 + 行列；先修 `.widget`，不要手改生成 `.ts`；
- 生成文件顶部有 `@ts-nocheck`；类型检查覆盖编译器源码与测试；
- 模板表达式报错会出现在浏览器控制台；检查字段是否在 state/computed/props/methods 中；
- `widget-update` 被 Host 拒绝时，检查 `widgetId / instanceId / cardId / version` 是否匹配；
- Shadow DOM 内查不到节点时，先确认组件是否已 `ready`、模板是否命中 `v-if`。

## 7. 安全边界

**不要用 SFC 运行不可信第三方代码。**

- `<script>` 在宿主同一 Realm 执行；
- 模板表达式用 `with` + `new Function`；
- Shadow DOM 只隔离 DOM/CSS，不是 JS 沙箱；
- Manifest 的 `permissions` 只是声明，当前没有 Capability Broker；
- 第三方组件市场需要独立 Sandbox，本轮不提供。

## 8. 示例

- `frontend/src/widget-sfc/examples/clock.widget`：时钟、定时器、computed、日历、主题变量、紧凑模式。
- `frontend/src/widget-sfc/examples/todo.widget`：state 响应式、computed、methods、用户交互、widget-update、data 重新注入。

### 在现有 Host 中运行示例

示例不占用 12 个官方 `WidgetKind`。创建一个卡片并显式指定 widgetId：

```ts
{
  id: 'card-clock-sfc',
  kind: 'widget',
  widget: 'clock',
  widgetId: 'also.clock-sfc',
  widgetVersion: '1.0.0',
  title: 'SFC 时钟',
  w: 2,
  h: 2,
  size: 'medium',
  data: {},
}
```

`LitWidgetCell` 检测到显式 `widgetId` 属于 SFC 示例后，走 `resolveWidgetResult('clock-sfc')`，加载 `also-clock-sfc`。

## 9. 当前限制

- 只支持 JavaScript script、纯 CSS；
- 模板不支持完整 Vue 语法；
- 无 `watch`、无 source map、无 TS 类型提示；
- 无第三方 Sandbox / 权限执行；
- 未接入组件市场 UI，仅示例级 Registry 接入。
