# Widget SFC 现有架构审计

- 审计日期：2026-12-03
- 审计范围：`frontend/src/widgets/`、`frontend/src/navigation/components/LitWidgetCell.vue`、`frontend/src/navigation/types.ts`、构建配置、现有测试。
- 结论先行：P1 Contract、SDK、Registry、Host 已经真实落地；P1 的七个生命周期钩子由 Host 调用，但完整运行时状态机仍是 P2 范围，当前不能等同于“完整生命周期运行时”。

## 1. 组件注册

现有注册入口是 `defineWidget(tag, ctor, manifest?)`：

1. 组件模块调用 `defineWidget('also-clock', AlsoClock, officialWidgetManifest('clock'))`。
2. `defineWidget` 注册 Manifest、校验 tag 与 Manifest 一致性；同 tag 不同 id/version 会明确报错。
3. 再通过 `customElements.define(tag, ctor)` 注册 Lit Custom Element。

结论：Contract 已定义、代码已实现、现有测试已验证（12 个官方组件的 Registry 加载测试）。

## 2. Registry 如何找到组件

`frontend/src/widgets/official-widgets.ts` 是 12 个官方 Manifest 的唯一源；`registry.ts` 在模块加载时构建 `WIDGET_REGISTRY`：

- key 支持 `also.clock` / `clock` 两种写法；
- 版本支持 SemVer 与旧数字版本；
- 解析结果包含 `manifest`、`tag`、`legacyVersion`、`load`；
- `loadWidget()` 按 `widgetId@version` 缓存动态 import，失败清缓存；
- 解析失败返回 `UNKNOWN_WIDGET / INVALID_VERSION / NO_VERSION / INCOMPATIBLE`。

结论：Contract 已定义、代码已实现、测试已验证（Registry 精确/降级/非法版本测试）。

## 3. Host 如何创建 Lit Custom Element

`frontend/src/navigation/components/LitWidgetCell.vue` 是 Vue 侧 Host：

1. 根据 `NavCard.widget` 得到官方 `WidgetKey`；
2. `resolveWidgetResult()` 得到 tag/version；
3. 动态 `<component :is="tag">` 渲染自定义元素；
4. 每次 `reload()` 创建新的 `wi-*` instanceId；
5. 加载成功后设置 `ready=true`，并调用生命周期。

结论：Contract 已定义、代码已实现、测试已验证；但只对 12 个官方组件做了完整 Vue 挂载验证。

## 4. Config、Data、Context 注入

Host 通过 Lit 属性注入：

```html
<component :is="tag" :context.prop="context" :config.prop="widgetConfig" />
```

- `WidgetContext` 由 `createContext({ widgetId, instanceId, cardId, permissions })` 创建；
- `widgetConfig` 是 `WidgetCardConfig`，包含身份、版本、尺寸、布局、编辑态、`config` 快照和 `data`；
- Config 三层由 `resolveWidgetConfig({}, {}, instanceConfig)` 生成：默认 → 安装级 → 实例级；
- 当前 Host 的安装级配置传空对象，实际实例级来自 `NavCard.config`。

结论：Contract 已定义、代码已实现、测试已验证（真实 Vue + Lit 挂载测试）。

## 5. 生命周期从 Host 到组件

Host 当前真实调用顺序：

```text
加载完成
  → onWidgetCreate
  → onWidgetMount
  → onWidgetActivate

data / config / layout / editing 变化
  → onWidgetUpdate({ reason, config })

reload / 页面卸载
  → onWidgetDeactivate
  → onWidgetUnmount
  → onWidgetDestroy
```

Host 会捕获同步异常，并对返回 Promise 的钩子挂 catch；没有完整状态机、重试、超时和资源管理器。

结论：Contract 已定义、代码已实现、测试已验证到“调用顺序 + 卸载清理”；完整 Runtime 状态机未实现（P2）。

## 6. widget-update 处理

- 组件通过 SDK `emitWidgetUpdate(host, config, data, options)` 发出 `widget-update`；
- Host 校验 `widgetId / instanceId / cardId / version`；
- 校验通过后 `applyWidgetDataPatch()`：`merge` 顶层浅合并、`replace` 整份替换、`remove` 删除顶层字段；
- Host 通过 Vue 的 `update-data` 事件回传新 data，再由页面持久化或继续注入。

结论：Contract 已定义、代码已实现、测试已验证（来源校验、多实例隔离、Patch 语义）。

## 7. 样式隔离

- 官方 Lit 组件使用 Lit 的 `static styles`；
- Custom Element 默认 Shadow DOM，组件 CSS 与宿主页面隔离；
- 现有组件依赖 `--widget-*` CSS 变量继承主题；
- Host 卡片容器宽高 100%，组件需要自己处理容器尺寸和溢出。

结论：代码已实现；SFC 新机制继续使用同一方式，但 Shadow DOM 不是 JavaScript 安全沙箱。

## 8. 构建与测试

- `vite.config.ts` 使用 `@vitejs/plugin-vue`，`isCustomElement: tag => tag.startsWith('also-')`；
- `tsconfig.app.json` 只包含 `src/**/*.ts`、`src/**/*.d.ts`、`src/**/*.vue`；
- 本次新增 `widget-sfc` Vite 插件和 `.widget` 模块声明；
- 现有测试体系是 Node `node --test tests/*.test.ts` + happy-dom + 真实 Vue/Lit 集成测试；
- P1 基线为 263 项前端测试通过。

## 9. Contract / 实现 / 测试状态矩阵

| 能力 | Contract 已定义 | 代码已实现 | 测试已验证 |
|---|---|---|---|
| WidgetManifest / SemVer | 是 | 是 | 是 |
| WidgetContext | 是 | 是 | 是 |
| Config 三层 | 是 | 是（安装级当前为空） | 是 |
| Data / Patch / 事件身份校验 | 是 | 是 | 是 |
| 七个生命周期钩子 | 是 | 是（Host 调用） | 是（顺序/清理） |
| 完整 Runtime 状态机 | P2 计划 | 否 | 否 |
| 权限执行 / Capability Broker | P3 计划 | 否 | 否 |
| 第三方代码安全隔离 | 未定义 | 否 | 否 |
| SFC Parser/Compiler | 本次新增 | 是 | 是（8 项 SFC 测试） |
| SFC 编译产物接入 Registry/Host | 本次新增 | 是 | 是（2 项 Host 集成测试） |

## 10. 审计结论与边界

1. 不重写 Contract、SDK、Registry、Host；SFC 只作为新的组件生产方式和运行时适配层。
2. SFC 示例使用独立 widgetId（`also.clock-sfc` / `also.todo-sfc`），通过显式 `NavCard.widgetId` 走现有 Host；不新增用户可见 `WidgetKind`，12 个官方组件数量不变。
3. 当前不具备安全运行任意第三方代码的能力：`<script>` 仍会在同一 Realm 中执行，`new Function` 模板求值不是沙箱，Manifest 权限只是声明。
4. P2 之前不宣称完整生命周期运行时；本次只保证 Host 现有调用顺序下的适配与资源清理。
