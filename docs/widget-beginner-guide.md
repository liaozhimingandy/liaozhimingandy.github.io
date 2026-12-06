# 零基础小组件开发指南

这篇文档写给**不会写代码、但想做一个自己小组件**的人。你不需要安装开发环境，也不需要懂 Vue、TypeScript 或构建工具；会用浏览器、会改文字，就能完成第一个小组件。

> 想先看成品：打开导航页 →「组件中心」→「添加小组件」→「更多组件」，里面是系统组件；「社区已发布」是其他用户发布的组件，点「添加」即可使用。

---

## 1. 小组件到底是什么

一个小组件就是一张会显示内容的小卡片，例如：

- 时钟、倒计时、天气；
- 每日一言、纪念日、待办清单；
- 热搜榜、备忘录、数字大写。

在 Also 导航里，小组件统一使用 `.widget` 单文件格式。你可以把它理解成**一个 HTML 文件**，里面固定分成四段：

| 段落 | 作用 | 类比 |
| --- | --- | --- |
| `<manifest>` | 组件的身份证：名字、tag、尺寸、权限 | 商品标签 |
| `<template>` | 卡片里显示什么 | 页面正文 |
| `<script>` | 点击后发生什么、数据怎么保存 | 操作说明 |
| `<style>` | 颜色、字号、间距 | 化妆 |

四段顺序不重要，但都必须是完整闭合的标签。

---

## 2. 打开开发工具

1. 打开导航页，进入左下角「设置」。
2. 在「关于我们」里点「开发小组件」，会打开 Widget Studio。
3. 也可以直接访问：`/widget-studio/`。

Studio 里有：

- 左侧：代码编辑区；
- 中间：实时预览；
- 右侧：主题、尺寸、发布信息；
- 顶部：新建、保存草稿、发布。

第一次打开建议直接选一个模板，不要从空白开始。

---

## 3. 五分钟做第一个组件

下面这个组件会显示一句“你好，今天也要加油”。它没有网络请求，也不会保存数据，是最安全的入门模板。

```html
<template>
  <div class="card">
    <div class="hello">你好 👋</div>
    <div class="text">今天也要加油</div>
  </div>
</template>

<script>
export default {
  name: 'also-hello',
  state() {
    return {}
  },
}
</script>

<manifest>
{
  "id": "also.hello",
  "name": "你好卡片",
  "description": "显示一句问候",
  "tag": "also-hello",
  "entry": "hello.widget",
  "version": "1.0.0",
  "sdkVersion": "1.0.0",
  "publisherId": "your-name",
  "defaultSize": "medium",
  "permissions": [],
  "compatibility": {
    "minHostVersion": "1.0.0",
    "platforms": ["web"]
  }
}
</manifest>

<style>
:host {
  display: block;
  width: 100%;
  height: 100%;
}
.card {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 12px;
  border-radius: 14px;
  background: linear-gradient(135deg, #e8f0ff, #f7fbff);
  color: #1f2937;
}
.hello {
  font-size: 16px;
  font-weight: 700;
}
.text {
  font-size: 12px;
  color: #64748b;
}
</style>
```

### 你需要改的地方

只改这 5 处，其他先保持不动：

1. `name`：组件名称，会显示在组件市场。
2. `description`：一句话介绍。
3. `tag`：组件的唯一英文名，必须包含一个连字符，例如 `also-hello`、`my-today`。
4. `publisherId`：填你的昵称拼音或英文名。
5. `<template>` 和 `<style>` 里的文字、颜色。

改完点右上方「预览」。如果预览里能看到卡片，说明格式正确。

---

## 4. 常用改造配方

### 4.1 换一句文案

找到 `<template>` 里的中文，直接替换。例如：

```html
<div class="text">今天也要加油</div>
```

改成：

```html
<div class="text">先完成最重要的一件事</div>
```

### 4.2 换背景色

找到 `<style>` 里的 `background`：

```css
background: linear-gradient(135deg, #e8f0ff, #f7fbff);
```

换成纯色：

```css
background: #fff7e6;
```

常用颜色：`#fff7e6` 奶油黄、`#eefbf3` 浅绿、`#f3f0ff` 浅紫、`#151b26` 深色。

### 4.3 加一个可以点击的链接

在 `<template>` 里加：

```html
<a class="link" href="https://www.example.com" target="_blank">打开网站</a>
```

在 `<style>` 里加：

```css
.link { font-size: 12px; color: #027aff; text-decoration: none; }
```

注意：外链直接写 `href` 即可；如果组件需要“在当前导航里打开”，要用 `this.context.router.open(url)`，见第 6 节。

### 4.4 显示当前日期

把 `<script>` 换成：

```js
export default {
  name: 'also-today',
  state() {
    return { date: '' }
  },
  onWidgetMount() {
    this.updateDate()
  },
  methods: {
    updateDate() {
      const now = new Date()
      this.state.date = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`
    },
  },
}
```

再在 `<template>` 里放：

```html
<div class="text">{{ date }}</div>
```

### 4.5 做一个能保存的待办

需要保存数据时，不要直接写 `localStorage`，统一使用宿主提供的能力：

```js
export default {
  name: 'also-my-todo',
  state() {
    return { text: '' }
  },
  onWidgetMount() {
    this.state.text = this.data?.text ?? ''
  },
  methods: {
    save(value) {
      this.state.text = value
      this.emitUpdate({ text: value })
    },
  },
}
```

模板里：

```html
<input :value="text" @input="save($event.target.value)" placeholder="写点什么" />
```

`this.data` 是这张卡片自己的业务数据；`this.emitUpdate()` 会把数据交给宿主保存和同步。换设备后仍能恢复。

---

## 5. Manifest 字段怎么填

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `name` | 是 | 显示名称，建议 2～8 个汉字 |
| `tag` | 是 | 全局唯一英文标签，必须含连字符，例如 `also-note` |
| `version` | 是 | 版本号，第一次填 `1.0.0`，以后每次发布递增 |
| `defaultSize` | 是 | `small` / `medium` / `large`，决定添加时的默认占格 |
| `permissions` | 是 | 需要的能力，不需要就填 `[]` |
| `description` | 否 | 市场里的介绍 |
| `entry` | 否 | 源码文件名，通常写 `slug.widget` |
| `publisherId` | 否 | 作者标识，建议填自己的英文名 |

### 权限不要多填

| 权限 | 什么时候需要 |
| --- | --- |
| `storage` | 需要跨天保存缓存/设置 |
| `http` | 需要请求公开 API（例如热搜、天气） |
| `location` | 需要获取定位 |
| `router` | 需要打开网址或切换导航页 |
| `clipboard` | 需要复制文本 |
| `fullscreen` | 需要全屏时钟/屏保 |
| `auth` | 需要显示当前登录用户信息 |

不需要就留空：`"permissions": []`。多填权限会让用户不敢添加，也可能审核不通过。

---

## 6. 组件能用的宿主能力

统一通过 `this.context` 使用，不要直接访问浏览器 API：

```js
// 请求网络
const res = await this.context.http.get('https://api.example.com/data')

// 打开网址
await this.context.router.open('https://www.example.com')

// 复制文本
await this.context.device.clipboard.writeText('要复制的内容')

// 读写组件自己的存储空间
await this.context.storage.set('key', { any: 'json' })
const value = await this.context.storage.get('key')

// 获取定位
const pos = await this.context.device.getLocation()

// 获取登录信息（manifest 需要声明 "auth"）
const user = await this.context.auth.getUser()
// 返回 { sub, name, email, picture } 或 null（未登录）
```

### 宿主更新数据后，组件怎么知道

组件持久化的数据用 `this.emitUpdate()` 回传，宿主保存后会重新注入 `this.data`，并调用：

```js
onWidgetUpdate(changes) {
  if (changes.reason === 'data') {
    this.state.notes = changes.config.data.notes ?? []
  }
}
```

模板会自动重新渲染；`onWidgetUpdate` 用来把新数据同步到内部 state，或重新计算/重新请求。

### 为什么不能直接写 `fetch` / `localStorage`

导航页可能运行在 Web、桌面客户端、手机壳里。直接写浏览器 API 的组件换端就会坏；通过 `this.context` 才能被所有端支持。发布时也会被检查。

---

## 7. 预览、保存、发布

1. **预览**：Studio 中间区域会实时渲染；报错会显示在下方。
2. **校验**：底部「校验」只做本地检查，不建包、不上传；通过或失败会直接显示在按钮右侧，同时写入预览日志。
3. **保存草稿**：只保存在你的账号下，别人看不到。
4. **发布**：在右侧把可见性设为「公开」，状态设为「发布」。
5. **添加到自己画布**：发布后进入「组件中心 → 添加小组件 → 社区已发布」，点「添加」。
6. **不会写代码**：点底部「复制 AI 提示词」，把完整规范和当前源码发给大模型；模型只返回一个 `.widget` 代码块，粘回 Studio 校验即可。详见 [给大模型的小组件生成提示词](./widget-llm-prompt.md)。
7. **别人使用**：公开组件会出现在社区目录；你点发布时 Studio 会先在本地校验并编译好函数体，全部通过后才和源码一起存到后台，对方添加后优先加载这份已编译版本。

发布后不要随意删除旧版本。已经添加过的人仍可能在用旧版本；要更新就发新版本，而不是改旧版本。

---

## 8. 常见问题

### 预览是空白

按顺序检查：

1. `<template>` 是否闭合；
2. `<manifest>` 是否是合法 JSON（最后一项后面不能多逗号）；
3. `tag` 是否包含连字符；
4. 浏览器控制台是否有红色报错。

### 提示 tag 已存在

说明这个 `tag` 被别的组件占用了。换一个更独特的，例如 `yourname-today-quote`。

### 组件添加后显示“组件暂不可用”

通常是运行时产物加载失败或编译失败：

- 确认组件已发布；
- 确认版本仍然是 published；
- 重新打开 Studio 看预览是否正常；
- 不要在一个 `.widget` 的 `<script>` 里写 `import`，社区组件必须是自包含文件。

### 改了代码但画布还是旧效果

画布卡片记录的是安装时的版本。需要：

1. 发布新版本；
2. 重新从市场添加一次；
3. 或等待后续版本升级功能。

### 能不能用图片/字体/图标

可以，但建议使用：

- Emoji（`🔥`、`⏰`、`📝`）最稳；
- 内联 SVG；
- 系统字体，例如 `system-ui`、`PingFang SC`。

不要依赖外部字体 CDN，加载失败会让卡片变形。

---

## 9. 安全与红线

- 不收集用户隐私，不偷偷上传内容。
- 不诱导用户输入密码、验证码、银行卡。
- 不加载来路不明的远程脚本。
- 不伪造系统提示、登录框、支付界面。
- 不发布色情、赌博、诈骗、侵权内容。
- 组件只能操作自己的卡片数据，不能读取其他卡片或账号信息。

违反以上规则会被下架，严重时封禁发布权限。

---

## 10. 一页速查表

| 我想…… | 改哪里 |
| --- | --- |
| 改文字 | `<template>` |
| 改颜色/字号/圆角 | `<style>` |
| 改名字 | `<manifest>` 的 `name` |
| 改默认大小 | `<manifest>` 的 `defaultSize` |
| 让组件记住输入 | `this.data` + `this.emitUpdate()` |
| 请求网络 | `this.context.http.get()` + `permissions: ["http"]` |
| 打开网址 | `this.context.router.open()` + `permissions: ["router"]` |
| 复制内容 | `this.context.device.clipboard.writeText()` + `permissions: ["clipboard"]` |
| 显示登录用户 | `this.context.auth.getUser()` + `permissions: ["auth"]` |
| 发布给别人 | Studio 右侧「公开 + 发布」 |

---

## 11. 进阶阅读

- 完整 SDK 与工程规范：[`widget-sdk.md`](./widget-sdk.md)
- 让大模型直接写组件：[`给大模型的小组件生成提示词`](./widget-llm-prompt.md)
- 组件市场接口：`GET /v1/widgets/system/`、`GET /v1/widgets/catalog/`
- 运行时读取：`GET /v1/widgets/{id}/versions/{version}/runtime/`（发布版本必须带预编译函数体；旧版缺产物会提示重装，不在浏览器编译）

如果只想做一个小东西，看到这里就够了：复制第 3 节模板，改文字和颜色，点预览，再点发布。
