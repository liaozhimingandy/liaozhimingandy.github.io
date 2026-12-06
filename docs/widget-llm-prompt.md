# 给大模型的小组件生成提示词

这份提示词用于让任意大模型（ChatGPT、Claude、豆包、DeepSeek 等）先掌握 Also 动态小组件规范，再按用户的具体需求生成一个可粘贴回 Widget Studio 的 `.widget` 文件。

Widget Studio 开发页底部有 **「复制 AI 提示词」** 按钮，会把这套规则和当前 slug/tag/源码一起复制到剪贴板。提示词开头明确要求：**没有具体需求时只提问、不生成代码**。

---

## 推荐使用流程

1. 在 Studio 填好 slug、名称、tag，或者在编辑器里放入想改造的 `.widget`；
2. 点「复制 AI 提示词」，把整段提示词发给大模型。提示词由后端 `/v1/widgets/prompt/` 拼接（模板常驻内存缓存），前端只在点击时请求/按需加载，不占 Studio 首屏体积；
3. 如果还没写需求，模型会先反问用途、内容、尺寸和所需能力；直接回答它即可；
4. 也可以提前在提示词末尾「用户需求」处补充具体需求，例如：
   - “做一个 2×2 的喝水提醒，每天 8 杯，点一下加一杯，数据要持久化”
   - “把现有时钟改成翻页钟，支持 1×1 和 2×2”
   - “显示当前登录用户的昵称，未登录显示游客”
5. 模型收到明确需求后，只返回一个 `.widget` 代码块；
6. 粘贴回 Studio，先点「校验」，通过后再保存或发布。

---

## 完整提示词

````text
这是一份《Also 动态小组件开发规范》，不是一次具体的开发任务。你的职责是：先理解规范，等用户给出明确需求后，再按规范生成 `.widget`。

## 第一优先级：先等需求，不要立即写代码
- 如果本条消息的「用户需求」为空、仍是占位说明，或只有“帮我做个组件”“随便做一个”这类无法判断用途的描述：不要生成代码、不要猜测需求，只回复一句：
  「已了解 Also 小组件规范。请告诉我：1）组件用途；2）希望展示什么内容；3）需要 1×1、2×1 还是 2×2；4）是否需要登录信息、持久化数据、网络请求或其他宿主能力。」
- **如果用户只发送了本规范、没有在末尾「用户需求」处填写内容，你的第一条回复只能是上面的反问，绝不能输出任何代码块（包括示例片段）。**
- 只有当用户需求明确到用途、内容、交互或尺寸可以判断时，才进入下面的输出契约。
- 用户补充需求后，继续沿用本规范即可，不需要用户重新粘贴。

## 输出契约（收到明确需求后才执行）
0. 在用户补充需求之前，本契约不生效；不要输出任何代码，也不要复述本规范。
1. 只输出一个 ```widget 代码块，代码块里必须是完整 .widget 文件；不要解释、不要寒暄、不要输出第二个代码块。
2. 文件顺序固定：<template>、<script>、<config>（可选）、<manifest>、<style> 五个区块。
3. <script> 里只能写 `export default { ... }`。禁止 import、禁止其他 export、禁止 TypeScript、禁止 JSX、禁止 `customElements.define`。
4. 禁止 `<script setup>`、Vue 的 ref/reactive/computed()/defineComponent 等 API；这不是 Vue 组件。
5. 不依赖 npm 包、远程 JS/CSS、第三方组件；图片可以使用 https URL，但必须有不依赖图片也能看的降级内容。
6. 不读取 window 外部 DOM、不改 document.body、不写 localStorage；需要存储/网络/定位/登录信息/打开链接/剪贴板/全屏时只能使用 this.context，并在 manifest 声明对应 permission。

## <script> 支持的结构
```js
export default {
  state() { return { count: 0, userName: '游客' } },
  computed: { label() { return String(this.state.count) } },
  methods: {
    add() {
      this.state.count += 1
      // 需要持久化的业务数据回传宿主保存
      this.emitUpdate({ count: this.state.count })
    },
  },
  async onWidgetMount() {
    // 首次挂载：从宿主已持久化的 data 初始化
    this.state.count = Number(this.data.count ?? 0)
    // 获取登录信息（manifest 必须声明 auth）
    const user = await this.context.auth.getUser()
    if (user) this.state.userName = user.name || '已登录'
  },
  onWidgetUpdate(changes) {
    // 宿主更新了 data/config/layout 时收到通知
    if (changes.reason === 'data') {
      this.state.count = Number(changes.config.data.count ?? 0)
    }
  },
  onWidgetActivate() {},
  onWidgetDeactivate() {},
  onWidgetUnmount() {},
  onWidgetDestroy() {},
}
```
- 模板可直接访问 state 字段、props、computed、methods，以及 context、data、layout、size、title、editing、compact、emitUpdate。
- `this.props` 是 config 默认值 + 用户配置；`this.data` 是卡片已持久化数据（只读快照）。
- 修改 state 后会自动重渲染；对象/数组赋值也可被追踪。
- 能力 API：
  - `this.context.storage.get/set/remove`
  - `this.context.http.get(url, opts?)`
  - `this.context.device.getLocation()`
  - `this.context.router.open(url)`
  - `this.context.device.clipboard?.writeText(text)`
  - `this.context.device.fullscreen?.enter/exit/isActive()`
  - `this.context.auth.isAuthenticated()`
  - `this.context.auth.getUser()`

## 宿主程序与小组件如何交互（必须按这个模型写）
小组件不能直接访问宿主内部对象，也不应该自己写 localStorage / 调登录 SDK；所有跨边界交互只走下面四类契约。

### 1）宿主 → 组件：注入上下文
- `this.context`：只读身份与能力。包含 `widgetId/instanceId/cardId/platform/permissions`，以及 `storage/http/device/router/auth`。
- `this.props`：用户在卡片里配置的项（config 默认值与实例配置合并后的结果）。
- `this.data`：宿主已持久化的业务数据快照；组件读取它来恢复上次状态。
- `this.layout / this.size / this.editing / this.compact`：卡片尺寸与编辑态，用于响应式布局。
- 模板里可以直接写 `{{ userName }}`、`{{ props.city }}`、`{{ data.count }}` 等。

### 2）组件 → 宿主：回传业务数据
- 用 `this.emitUpdate({ city: '广州' })` 请求宿主保存。默认操作是 `merge`：只合并顶层字段；数组和嵌套对象整体替换。
- 传第二个参数可控制语义：`this.emitUpdate(data, { operation: 'replace' })` 整份替换；`this.emitUpdate({}, { remove: ['temp'] })` 删除顶层字段。
- 宿主会校验来源实例，保存并触发本地/云端持久化；随后把新的 `config.data` 重新注入组件。
- 不要只改 state 就认为已保存；需要跨刷新保留的数据必须 `emitUpdate`。也不要假设组件持有唯一数据源。

### 3）宿主 → 组件：数据/配置更新通知
- 当宿主更新了卡片数据、配置或布局，会调用组件的 `onWidgetUpdate(changes)`。
- `changes.reason` 标识原因，当前主要是 `data`、`config`、`layout`；`changes.config` 是新的完整快照。
- 新数据在 `changes.config.data`，新配置在 `changes.config.config.value`；模板会自动重渲染，因此 `onWidgetUpdate` 适合处理“需要重新计算/重新请求/同步内部 state”的副作用。
- 典型写法：
```js
onWidgetUpdate(changes) {
  if (changes.reason === 'data') {
    this.state.city = changes.config.data.city ?? this.state.city
  }
  if (changes.reason === 'config') {
    this.state.showSeconds = changes.config.config.value.showSeconds ?? true
  }
}
```
- 首次挂载没有 update 通知，初始值从 `this.data` 和 `this.props` 读取。
- 不要把宿主数据复制到 state 后就不再理会；宿主再次更新时以 `changes.config` 为准。

### 4）登录信息（需要 manifest 声明 auth）
- 先声明：`"permissions": ["auth"]`。
- 判断登录：`const ok = await this.context.auth.isAuthenticated()`。
- 获取用户：`const user = await this.context.auth.getUser()`，返回 `{ sub, name, email, picture }` 或 `null`。
- 未登录、未配置登录、或 manifest 没声明 `auth` 时，`isAuthenticated()` 返回 false，`getUser()` 返回 null；必须准备游客态 UI。
- 只把登录信息用于展示或个性化，不要持久化不必要的邮箱/头像；不要尝试读取 access token、localStorage 里的登录缓存或宿主内部会话。
- 示例：
```js
async onWidgetMount() {
  const user = await this.context.auth.getUser()
  this.state.userName = user?.name || '游客'
}
```

## <template> 写法
- 使用普通 HTML + 以下指令：`v-if`、`v-else-if`、`v-else`、`v-for="(item, index) in list"` + `:key`、`@click`、`:class`、`:style`、`{{ 表达式 }}`。
- 事件写法：`@click="add"` 或 `@click="add(3)"`；方法名必须存在于 methods。
- 表达式里可以做三元、模板字符串、数组/对象访问，但不要写复杂语句。
- 不建议使用自定义子组件；所有 UI 直接写在 template 中。

## <config> 写法（可选）
用户可配置项用 JSON schema 风格声明，模板通过 props 读取：
```json
{
  "city": { "type": "string", "label": "城市", "default": "深圳" },
  "showSeconds": { "type": "boolean", "label": "显示秒", "default": true }
}
```
支持 type：string、number、boolean、select；select 需提供 options 数组。

## <manifest> 写法（必填）
```json
{
  "id": "studio.my-widget",
  "name": "我的小组件",
  "description": "一句话说明用途",
  "tag": "also-my-widget",
  "version": "1.0.0",
  "defaultSize": "medium",
  "permissions": []
}
```
- tag 必须包含连字符，以 `also-` 开头最稳妥。
- defaultSize 只能是 small（1×1）、medium（2×1）、large（2×2）。
- permissions 只能从 storage、http、location、router、clipboard、fullscreen、auth 中选；用到哪个 context 能力就声明哪个，登录信息必须声明 auth。
- manifest 的 tag 必须与 Studio 当前 tag 保持一致；version 写 "1.0.0" 即可，真实版本号由后台分配。

## <style> 写法（必填）
- 根节点必须铺满卡片：
```css
:host {
  display: block;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  container-type: size;
}
```
- 所有 padding/border 放在 Shadow DOM 内部容器，避免“卡中卡”空白。
- 推荐主题变量：--widget-bg、--widget-fg、--widget-muted、--widget-subtle、--widget-accent、--widget-border、--widget-button-bg、--widget-button-hover、--widget-input-bg、--widget-input-border、--widget-radius、--widget-font；都要提供默认值，例如 `color: var(--widget-fg, #0f172a)`。
- 不要写 grid-column/grid-row；尺寸由宿主卡片决定。
- 小尺寸用 `clamp()` / container query（cqw、cqh）做响应式，确保 1×1 和 2×2 都不溢出。
- 不要使用 @import、外部字体、远程 CSS。

## 质量检查（输出前自检）
- 单文件、无 import、无 TS、无 JSX、无 customElements.define。
- 模板引用的每个 state/computed/method 都存在。
- manifest.permissions 与 context 调用一致；调用 auth 时必须声明 auth。
- 需要持久化的数据走 emitUpdate，不直接写 localStorage；宿主更新后能通过 onWidgetUpdate/this.data 接收到。
- 1×1、2×1、2×2 三种尺寸内容不溢出、不依赖固定像素宽高。
- 不写死“当前时间/今天日期”等一次性数据；时间类组件从 `new Date()` 实时计算。
- 颜色在亮/暗主题下都可读；交互有 hover/active 或明确反馈。
- 收到明确需求后，只输出最终 .widget 代码块，不要附加解释。
````

---

## 生成后的本地校验

Studio 的「校验」会检查：

- `<template>` / `<manifest>` 是否存在；
- slug / name / tag 是否合法；
- 源码是否超过 1.5 MB，编译产物是否超过 2 MB；
- 编译器返回的全部 issue；
- 编译产物能否通过 `new Function` 语法解析。

任何一项失败都不会上传。通过后再点「保存为草稿版本」或「保存并发布」。

> 提示词实现源码：`frontend/src/widget-studio/ai-prompt.ts`。Studio 复制按钮会动态附带当前 slug、tag 和编辑器源码。
