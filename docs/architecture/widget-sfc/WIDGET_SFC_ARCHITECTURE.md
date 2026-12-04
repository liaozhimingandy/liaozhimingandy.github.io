# Widget SFC 总体架构

## 1. 目标与边界

Widget SFC 借鉴 Vue SFC 的开发体验，但**不引入 Vue 作为组件运行时**：

```text
clock.widget
  → Widget SFC Compiler（构建阶段）
  → 解析 template / script / style / config / manifest
  → 生成 lit-html 模板代码
  → 生成 Lit 3 Web Component
  → defineWidget() 注册
  → 现有 Registry
  → 现有 Widget Host（LitWidgetCell.vue）
  → 导航页面
```

保留不变：

- P1 Widget Contract；
- Widget SDK（`defineWidget` / `emitWidgetUpdate` / `widgetData`）；
- Registry 的 Manifest、SemVer、tag、load 缓存；
- Host 的身份、Context、Config、Data、生命周期调用；
- 12 个官方 Lit 组件与 `WidgetKind`。

本轮不做：Vue Runtime、第二套 Widget 平台、批量迁移官方组件、AI 创作工作台、组件市场、第三方 Sandbox。

## 2. 新增模块

```text
frontend/src/widget-sfc/
├── compiler.ts          # 编译编排
├── parser.ts            # @vue/compiler-sfc 顶层区块解析
├── script.ts            # export default 对象提取/语法校验
├── template.ts          # AST → lit-html 模板代码
├── config.ts            # config JSON + 默认值
├── manifest.ts          # WidgetManifest 生成/校验
├── types.ts             # 编译期类型
├── vite-plugin.ts       # .widget → JS 模块
├── widget.d.ts          # *.widget 模块声明
├── runtime/
│   └── component.ts     # script/template/style → LitElement + 生命周期适配
├── examples/
│   ├── clock.widget     # 源文件
│   ├── todo.widget      # 源文件
│   ├── clock-sfc.ts     # 编译产物（Registry 加载）
│   └── todo-sfc.ts      # 编译产物（Registry 加载）
└── sfc-widgets.ts       # 示例 Manifest 与懒加载入口
```

## 3. 两条接入路径

### 3.1 构建阶段直接编译 `.widget`

`vite.config.ts` 注册 `widgetSfcPlugin()`；Vite 的 `load` 钩子把 `.widget` 源文件编译成普通 JS 模块。浏览器只执行编译产物，不解析整份 `.widget`。

### 3.2 示例生成可提交的 `.ts` 产物

`npm run build:widgets` 读取 `examples/*.widget`，生成 `*-sfc.ts`。Registry 的示例入口使用生成文件，原因是：

- Node 测试环境无法直接 import `.widget`；
- 生成文件可被现有 `tsconfig` / Vite / Registry 稳定加载；
- 生成产物与源文件由测试逐字比对，避免漂移。

> `clock-sfc.ts` / `todo-sfc.ts` 是构建产物，不手工修改；改 `.widget` 后运行 `npm run build:widgets`。

## 4. 与现有平台的关系

### Registry

`registry.ts` 新增 SFC 示例登记：

- `also.clock-sfc` / tag `also-clock-sfc`；
- `also.todo-sfc` / tag `also-todo-sfc`；
- 仍使用原有 `WidgetVersionEntry`、`ResolvedWidget`、`loadWidget()`、`validateWidgetRegistry()`；
- `OFFICIAL_WIDGET_COUNT` 仍为 12，`listWidgetKeys()` 仍返回 12 个官方 key。

### Host

`LitWidgetCell.vue` 的 `widgetKey` 增加一个显式入口：

```ts
const explicitId = props.card.widgetId
if (explicitId) {
  const sfc = sfcWidgetById(explicitId)
  if (sfc) return sfc.key
}
```

普通卡片仍按 `NavCard.widget` 的 12 个官方 kind 路由。SFC 示例通过 `widgetId: 'also.clock-sfc'` 接入同一个 Host，不新增组件市场分类，也不改 `WidgetKind`。

### Config / Data / Context

- Host 注入的 `config` 仍是完整 `WidgetCardConfig`；
- SFC runtime 把 `<config>` 的 `default` 与 `config.config.value` 合并成模板可访问的 `props`；
- `data` 直接读取 `config.data`；
- `context` 直接读取 Host 注入的 `WidgetContext`；
- 数据更新仍走 `emitWidgetUpdate` → `widget-update` → Host 校验 → `applyWidgetDataPatch`。

## 5. 运行时结构

`createWidgetComponent(script, meta)` 返回一个 `LitElement` 子类：

- `static properties = { context, config }`，使用 `.prop` 注入；
- `static styles` 来自 `<style>`，落在 Shadow DOM；
- `state()` 只执行一次，用 Proxy 递归包裹，赋值触发 `requestUpdate()`；
- `computed` 每次渲染求值；
- `methods` 绑定到组件实例；
- 七个 `onWidget*` 原样转接到 Host 能调用的组件方法；
- `render()` 用 `new Function` 执行编译后的 lit-html 模板代码。

模板求值使用 `with (__ctx)`，`__ctx` 只暴露 state、computed、methods、props、data、context 和少量布局字段；helper 名称（`__html` / `__class` / `__style` / `nothing` / `$event`）不被 `with` 遮蔽。

## 6. 安全边界

**Shadow DOM 只提供 DOM/CSS 封装，不是 JavaScript 安全沙箱。**

当前实现限制：

- 编译器只接受 `export default` 对象、CSS 和 JSON 区块；
- 不把 Manifest 权限声明当作执行能力；
- 组件不能绕过 `WidgetContext`；
- 模板表达式和 script 仍在宿主同一 Realm 执行，能访问全局对象；
- 不具备安全运行任意第三方代码的能力。

因此当前只适合可信组件（官方/受控开发者）。第三方组件市场需要独立 Sandbox 或 Capability Broker，不在本轮。

## 7. 兼容性

- 原有 12 个官方 Lit 组件不改；
- SFC 组件使用不同 tag，不覆盖 `also-clock` / `also-todo`；
- 多实例通过 Host 的 `instanceId` 隔离；
- 样式在各自 Shadow DOM 内，不污染宿主页面；
- 原有 263 项测试继续通过（详见测试报告）。
