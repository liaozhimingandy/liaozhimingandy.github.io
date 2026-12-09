# UI 改造审计报告：MUI + Material Design 3

- 审计日期：2026-12-09
- 仓库：`liaozhimingandy.github.io`
- 审计范围：`frontend/` 全部页面、组件、样式、路由与依赖
- 当前阶段：**第一阶段审计完成，暂停等待人工确认**
- 代码改动：**无**。本报告未安装依赖、未修改业务代码、未调整主题。

---

## 一、结论先行

### 1. 总体状态

| 项目 | 状态 | 说明 |
|---|---|---|
| 现有 React 项目审计 | **BLOCKED** | 仓库内不存在 React / Next.js 工程；唯一前端是 Vue 3.5.45。 |
| MUI 接入 | **BLOCKED** | MUI 是 React 组件库，无法在 Vue 组件树中直接使用；强行接入等于新建一套 React 应用。 |
| 现有 M3 能力 | **PARTIAL** | 项目已有一套自建 M3 令牌与 43 个 Vue 基础组件，但覆盖不完整、存在旧色值残留。 |
| 页面改造 | **NOT_STARTED** | 按任务要求，审计后暂停，未开始页面级改造。 |
| 组件复用治理 | **PARTIAL** | 已有公共组件，但原生按钮、弹窗外壳、通知、空状态仍有大量重复实现。 |

### 2. 最重要的判断

**本项目不是 React 项目，而是 Vue 3 + TypeScript + Vite 8 项目。**

仓库中：

- `frontend/package.json` 依赖为 `vue@3.5.45`、`vue-router@4.5.1`；
- 构建脚本为 `vue-tsc`，插件为 `@vitejs/plugin-vue`；
- `src/` 下有 110 个 `.vue` 文件、100 个 `.ts` 文件、0 个 `.tsx` 文件；
- 全仓检索不到 `react`、`react-dom`、`ReactDOM`、`@mui/material` 的实际引用；
- 没有 Next.js、Remix、React Router 等 React 运行基础。

因此，“在现有 React 项目上安装 MUI”这个前提与仓库事实不符。若直接执行第二阶段，只有三种结果：

1. 安装 MUI 依赖但无法使用；
2. 新建一套 React 应用，与现有 Vue 应用并行，形成双技术栈；
3. 把 110 个 Vue 文件、路由、鉴权、Widget 运行时和 298 项测试整体迁移到 React。

第 3 种已经违反本次任务的“不要推倒重写整体项目”边界。

### 3. 建议决策

建议优先选择 **方案 A：保留 Vue 3，继续完善现有 M3 体系**。原因：

- 项目刚刚完成 TDesign 移除与自建 M3 组件替换，当前方向已经接近目标；
- 现有 M3 语义令牌、43 个基础组件、Light/Dark 角色、导航玻璃层都已落地；
- 保留 298 项测试与现有路由、鉴权、云端同步、Widget 运行时，风险最低；
- MUI 的组件能力在 Vue 中无法复用，迁移成本远大于收益。

如果业务上明确要求“必须使用 React + MUI”，则应把它定义为“新前端工程/技术栈迁移项目”，而不是“现有项目 UI 改造”，并单独评估周期、双栈共存和数据迁移。

---

## 二、审计方法

本次采用静态审计，不修改代码：

1. 读取 `package.json`、`vite.config.ts`、`tsconfig`；
2. 扫描 `src/` 的路由、页面、组件、Composables、Services；
3. 统计 `.vue`、`.ts`、`.css` 数量与行数；
4. 检查 CSS 令牌、主题切换、断点、硬编码色值；
5. 检查 M3 基础组件使用率与原生控件残留；
6. 检查 Dialog、Drawer、Dropdown、Table、Input 的可访问性；
7. 检查现有测试、类型检查、构建能力；
8. 对照 Material Design 3 的颜色、字体、形状、间距、动效与无障碍要求。

---

## 三、当前技术栈

| 类别 | 当前实现 | 版本 / 事实 |
|---|---|---|
| 框架 | Vue 3 | `3.5.45` |
| 路由 | Vue Router | `4.5.1` |
| 构建 | Vite | `8.3.8` |
| 语言 | TypeScript | `5.9.3` |
| 类型检查 | vue-tsc | `3.3.14` |
| 样式 | Tailwind CSS v4 + 原生 CSS + Scoped SFC CSS | `4.3.5` |
| UI 基础 | 自建 M3 组件库 | `src/ui/`，43 个 SFC |
| 图标 | Lucide Vue | `@lucide/vue@1.89.0` |
| Web Components | Lit | `3.3.3` |
| 测试 | Node Test Runner + happy-dom | 298 项 |
| React | 无 | 0 个 TSX，0 个 React 引用 |
| MUI | 无 | 未安装 |
| TDesign | 已移除 | 上一轮重构完成 |

### 已有依赖中与 UI 相关的部分

```text
vue 3.5.45
vue-router 4.5.1
@lucide/vue 1.89.0
lit 3.3.3
tailwindcss 4.3.5
@tailwindcss/vite 4.3.5
```

没有 `@emotion/react`、`@emotion/styled`、`@mui/material`、`@mui/icons-material`，也没有 Ant Design、Mantine、Chakra UI。

---

## 四、当前 UI 架构

```text
main.ts
  ├─ styles/theme.css         字体栈
  ├─ styles/m3.css            M3 颜色 / 形状 / 字阶 / 高程 / 动效令牌
  ├─ ui/ui.css               M3 基础控件样式
  ├─ styles/global.css       Tailwind v4 + 门户布局骨架
  └─ styles/navigation.css   导航首页专属令牌与玻璃层

App.vue
  └─ vue-router
      ├─ navigation/views/NavHomeView.vue        自定义导航首页
      ├─ views/*View.vue                          应用门户 / 工具 / 工作台
      ├─ website/views/*Page.vue                 官网页面
      └─ widget-studio / widget-sfc               组件开发与运行时

组件层级：
  ui/components/*.vue        43 个 M3 基础组件
  components/*.vue           门户业务组件
  navigation/components/*   导航业务组件
  website/components/*      官网业务组件
```

### 架构优点

- 已有明确的“令牌 → 基础组件 → 业务组件 → 页面”分层；
- 颜色已大量使用 `--md-sys-color-*` 语义角色，而不是直接把品牌色写进页面；
- 已有 Light / Dark 两套 M3 角色；
- 已有统一焦点环、`prefers-reduced-motion` 降级；
- 导航浮层已经使用 `backdrop-filter` 玻璃质感；
- 业务逻辑与 UI 组件基本分离，页面改造有回滚空间。

### 架构问题

- 令牌层与 Tailwind `@theme` 同时维护颜色，存在两套命名体系；
- 基础组件覆盖不全，业务页面仍大量直接写原生 `<button>`、`<input>`；
- 弹窗存在“M3Dialog”和“自建窗口壳”两套实现；
- 提示、确认、空状态、加载状态没有完全收敛；
- 页面级 Scoped CSS 总量约 14,296 行，重复样式较多；
- 响应式断点分散在 560 / 600 / 640 / 720 / 768 / 820 / 860px。

---

## 五、页面与路由清单

### 1. 导航与门户

| 页面 | 文件 | 路由 | 行数 | UI 现状 |
|---|---|---:|---:|---|
| 自定义导航首页 | `navigation/views/NavHomeView.vue` | `/` | 1290 | 高度自定义，未使用 M3Button，原生按钮 6 个 |
| 应用门户首页 | `views/AppsHomeView.vue` | `/apps-home/` | 140 | 已用 M3 组件 |
| 应用中心 | `views/AppsCenterView.vue` | `/products/` | 234 | 已用 M3 组件 |
| 应用详情 | `views/AppDetailView.vue` | `/apps/:code/` | 153 | 已用 M3 组件 |
| 应用后台 | `views/AdminAppsView.vue` | `/admin/apps/` | 519 | M3 使用最充分，94 处 |
| 工具集首页 | `views/HomeView.vue` | `/tools-home/` | 101 | 已用 M3 组件 |

### 2. 工具与工作台

| 页面 | 文件 | 路由 | 行数 | UI 现状 |
|---|---|---:|---:|---|
| SafeKeep 锦囊 | `views/SafeKeepView.vue` | `/safekeep/` | 428 | 55 处 M3，但仍有 12 个原生控件 |
| AI 文章工作台 | `views/ArticleStudioView.vue` | `/article/studio/` | 1636 | 35 处 M3，页面极大 |
| 文章预览 | `views/ArticlePreview.vue` | `/article/preview/` | 545 | 0 处 M3，独立视觉体系 |
| Widget Studio | `views/WidgetStudioView.vue` | `/widget-studio/` | 1008 | 0 处 M3，27 个原生控件，深色 IDE 风格 |
| 组件 SFC 预览 | `views/StudioSfcPreview.vue` | 子路由 | 200 | 独立沙箱视觉 |

### 3. 官网页面

`website/views/` 下共 11 个页面：首页、登录、产品、Superset、WeDesk、在吗、简历、隐私、条款、测试、404。页面整体结构较轻，但视觉与 M3 组件的耦合度低于门户页。

### 4. 发现的路由缺陷

`src/router/index.ts` 中 `/products/` 注册了两次：

- 第一次指向 `views/AppsCenterView.vue`；
- 第二次指向 `website/views/ProductPage.vue`。

Vue Router 会命中先注册的记录，后一个 `ProductPage` 实际不可达。这是审计中发现的 **P0 级路由缺陷**，与 MUI 改造无关，但应在 UI 改造开始前单独修复并补测试。

---

## 六、组件清单

### 1. M3 基础组件（43 个）

| 分组 | 组件 |
|---|---|
| 操作 | Button、Link、Tooltip、Dropdown |
| 表单 | Input、Textarea、InputNumber、Select、Option、Checkbox、RadioGroup、RadioButton、Switch、Slider、Form、FormItem |
| 反馈 | Alert、Dialog、Drawer、Popup、Loading、Progress、Skeleton（由业务层 AppSkeleton 承担） |
| 数据展示 | Card、Table、Pagination、Tag、Badge、Avatar、Divider |
| 布局 | Layout、Header、Aside、Content、Row、Col、Collapse、CollapsePanel |
| 导航 | Tabs、TabPanel、Menu、MenuItem、Steps、StepItem、Swiper、SwiperItem |

其中一部分是为兼容旧 TDesign API 保留的薄封装，实际能力较浅，例如 `Aside.vue` 只有 4 行、`Content.vue` 3 行、`Header.vue` 4 行。

### 2. 门户业务组件（17 个）

`AppCard`、`AppLauncher`、`AppListItem`、`AppSkeleton`、`BeianInfo`、`BrandMark`、`CopyRight`、`PortalHeader`，以及 `dialogs/` 下 9 个业务弹窗。

### 3. 导航业务组件（19 个）

`NavCanvas`、`NavCard`、`NavDock`、`SideBar`、`TopBar`、`SearchBar`、`PageClock`、`MarketPanel`、`SettingsDialog`、`CardEditorDialog`、`FolderDialog`、`FirstRunDialog`、`SyncConflictDialog`、`ContextMenu`、`MacTrafficLights`、`LitWidgetCell` 等。

### 4. 官网组件（7 个）

`MainTopNav`、`MyHeader`、`MyTooltip`、`PageLayout`、`ProductGridPopover`、`Copyright` 等。

---

## 七、组件复用现状

### 1. 已经做得较好的复用

- `M3Button` 在业务层出现 123 次；
- `M3Input` 35 次、`M3Select` 10 次、`M3Card` 24 次；
- `M3Dialog` 13 次；
- `AppCard` 同时服务门户首页、应用中心与详情入口；
- `MacTrafficLights` 被多个窗口复用；
- `AppSkeleton` 已用于加载占位；
- `PortalHeader` 统一门户顶栏。

### 2. 复用不足的量化证据

| 指标 | 数量 | 影响 |
|---|---:|---|
| 业务层原生 `<button>` | 188 | 按钮状态、焦点、禁用、加载行为不统一 |
| 业务层 `M3Button` | 123 | 已有统一按钮，但覆盖率不足 |
| 业务层原生 `input/select/textarea` | 62 | 标签、校验、错误提示难以统一 |
| `M3Input` | 35 | 表单基础组件存在但未全面接入 |
| 弹窗实现 | 17 处 | 3 处自建窗口壳 + 1 处 DOM confirm + 13 处 M3Dialog |

### 3. 典型重复

#### 重复一：应用图标与首字母占位

`AppCard`、`AppListItem`、`AppLauncher`、`NavCard`、`NavDock` 都各自实现：

- `img` 加载；
- 首字母回退；
- 图标尺寸；
- 圆角与背景；
- 失败态。

建议抽取统一的 `AppIcon` / `AppTileIcon`，统一尺寸档位、加载失败回退和无障碍 `alt` 策略。

#### 重复二：弹窗外壳与窗口装饰

`SettingsDialog`、`CardEditorDialog`、`MarketPanel`、`FolderDialog`、`FirstRunDialog` 都在各自实现：

- 遮罩；
- 窗口标题栏；
- 关闭 / 最小化 / 最大化；
- 红绿灯；
- 内容滚动区；
- 底部操作区。

其中 `SettingsDialog` 909 行、`CardEditorDialog` 671 行、`MarketPanel` 907 行，窗口壳占用了大量重复 CSS。

建议统一成 `AppWindowDialog` 或 `AppModalShell`，把“普通 M3 Dialog”和“桌面窗口式 Dialog”作为两个明确变体，而不是每个页面复制一遍。

#### 重复三：通知与反馈

当前至少存在三条路径：

1. `src/ui/feedback.ts` 的 `MessagePlugin` / `DialogPlugin`；
2. 各业务弹窗 `emit('toast', ...)`；
3. `ArticlePreview.vue` 自己的 `showToast` 与 `SettingsDialog` 自己的 `feedback.value`。

`feedback.ts` 的 `toast` 还忽略了 `Tone` 参数，所有提示视觉一致；同一时刻多次调用可能叠加多个 toast。建议收敛为单一 `AppSnackbar` 服务，支持 tone、去重、队列和超时。

#### 重复四：空状态与加载状态

- `AppSkeleton` 负责骨架屏；
- `M3Loading` 负责转圈；
- `Table` 内部写死“暂无数据”；
- `ArticleStudioView`、`AppsHomeView`、`WidgetStudioView` 各自写空态文案与布局。

建议新增 `AppEmptyState` 与 `AppLoadingState`，统一图标、标题、说明、行动按钮和 `aria-live`。

#### 重复五：按钮样式与图标按钮

`M3Button` 已有 `variant`、`theme`、`size`、`loading`、`disabled`，但页面仍写：

- `<button class="rail-item">`
- `<button class="studio-tab">`
- `<button class="launcher-item">`
- `<button class="wt-topbar__btn">`

这些按钮各自定义 hover、focus、disabled，容易出现状态不一致。图标按钮应统一使用带 `aria-label` 的 `M3Button` 或 `AppIconButton`。

---

## 八、设计令牌现状

### 1. 颜色

已有 M3 Light / Dark 角色，结构正确：

```text
--md-sys-color-primary
--md-sys-color-on-primary
--md-sys-color-primary-container
--md-sys-color-surface-container-high
--md-sys-color-outline-variant
...
```

但存在三个问题：

1. **缺少 success / warning 语义角色**：`ui.css` 使用 `var(--md-sys-color-success-container, #d9f2df)` 这类回退值，暗色下无法自动切换。
2. **旧品牌色残留**：`#027aff` 31 次、`#1a6eeb` 21 次、`#0061a4` / `#027aff` / `#1a6eeb` / `#0052d9` 合计 73 处。部分页面仍使用旧蓝，和 M3 primary 不一致。
3. **Tailwind 与 M3 两套颜色**：`global.css` 的 `@theme` 定义 `--color-brand`、`--color-ink` 等，`m3.css` 又定义 `--md-sys-color-*`，两套色值并不完全同源。

硬编码色最多的文件：

| 文件 | 十六进制色值数量 |
|---|---:|
| `MarketPanel.vue` | 80 |
| `ArticleStudioView.vue` | 77 |
| `WidgetStudioView.vue` | 76 |
| `ArticlePreview.vue` | 55 |
| `CardEditorDialog.vue` | 48 |
| `SettingsDialog.vue` | 28 |

这些页面大多有独立深色视觉，短期可保留，但应逐步改为角色令牌，避免与全站 M3 主题冲突。

### 2. 字体

当前字体栈：

```css
--m3-font-family: 'Source Han Sans SC VF', -apple-system, BlinkMacSystemFont, 'Segoe UI',
  'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Arial, sans-serif;
```

问题：

- 没有 `@font-face`，没有字体文件加载；
- 依赖用户本机已安装 “Source Han Sans SC VF”；
- 未安装时会回退到系统字体，中文排版在不同机器上不一致；
- 已有字阶只有 6 个角色，缺少 `display`、`headline`、`title-small`、`body-small`、`label-medium` 等完整层级；
- 全局 `body` 字号为 14px，和 M3 常用 16px body 基准不同，需要明确这是产品密度选择而不是遗漏。

### 3. 形状与间距

- 已有 `--md-sys-shape-corner-*` 五档 + full；
- 业务 CSS 仍有 30、18、16、14、12、11 等大量硬编码 `border-radius`；
- 没有统一的 spacing token；
- 没有统一的 breakpoint token。

### 4. 高程与动效

- 已有 3 档 elevation 与 standard / emphasized 动效；
- 导航玻璃层已使用统一阴影与高光；
- `prefers-reduced-motion` 只覆盖 `.nav-page`，没有覆盖门户和官网页面。

---

## 九、响应式与移动端

现状：

- `useViewport.ts` 用 768px 判断移动端；
- `SideBar` 在 860px 以下缩窄到 62px；
- `MarketPanel` 在 860px 以下切换布局；
- 各组件还分别使用 560 / 600 / 640 / 720 / 820px 断点；
- 没有统一的 breakpoint 常量或 CSS 变量。

风险：

- 同一产品在不同页面的“移动端”定义不一致；
- 新增页面容易重复写媒体查询；
- 769–860px 之间侧栏缩窄但内容布局不变，需要真机/窄窗口验收；
- 触摸目标并非全部达到 44–48px。

建议：

- 建立 `breakpoints` 常量（compact / medium / expanded）；
- 导航与内容区共享断点；
- 在 768、860、1024 三档做截图回归；
- 统一移动端底部安全区与键盘避让策略。

---

## 十、Light / Dark 主题

当前暗色能力：

- `m3.css` 提供 `.nav-page--dark` 与 `.m3-dark` 两套角色；
- 导航首页根据壁纸明暗切换；
- Toast / Confirm 会根据 `.nav-page--dark` 自动补 `.m3-dark`；
- 设置弹窗通过 `dark` prop 重新挂角色。

不足：

- 门户页、官网页没有全局 Light / Dark 切换；
- `WidgetStudioView`、`ArticlePreview` 使用独立深色主题，不消费 M3 角色；
- 部分旧色值在暗色下依赖回退色，可能对比度不足；
- 没有主题偏好的持久化与系统偏好联动（除导航壁纸推导外）。

结论：**导航页 Dark 已基本可用，全站 Dark 仍为 PARTIAL。**

---

## 十一、可访问性审计

### 已具备

- 全局 `:focus-visible` 焦点环；
- 导航减少动效；
- 多数图标按钮有 `aria-label` 或 `title`；
- M3 Dialog 有 `role="dialog"`、`aria-modal="true"`；
- Toast 使用 `role="status"`、`aria-live="polite"`。

### 关键缺陷

| 缺陷 | 位置 | 影响 | 优先级 |
|---|---|---|---:|
| Dialog 无焦点陷阱、无关闭后焦点恢复 | `ui/components/Dialog.vue` | 键盘用户可 Tab 到遮罩后的页面 | P1 |
| Drawer 同样无焦点管理 | `ui/components/Drawer.vue` | 抽屉打开后焦点可逃逸 | P1 |
| Dropdown 无键盘导航、无 `aria-expanded` | `ui/components/Dropdown.vue` | 只能用鼠标操作 | P1 |
| Input 无 label 关联、无错误提示关联 | `ui/components/Input.vue` | 屏幕阅读器无法获知字段名称 | P1 |
| 原生图标按钮缺少可访问名称 | `SideBar`、`TopBar`、`NavCard` 等 | 屏幕阅读器只读“按钮” | P1 |
| Toast tone 被忽略 | `ui/feedback.ts` | 成功/错误提示视觉无差异 | P2 |
| 触摸目标不足 44px | 部分 rail / topbar / context menu | 移动端误触 | P2 |
| 文字对比度未系统验证 | 旧色值与玻璃浮层 | 亮壁纸下可能低于 4.5:1 | P1 |

### 结论

**Accessibility：PARTIAL。** 已有基础，但 Dialog / Drawer / Dropdown / Form 四类核心组件尚未达到可发布标准。任何 UI 改造前应先把这四类组件补齐，否则新页面会继续复制缺陷。

---

## 十二、质量验证现状

已执行且通过：

```text
npm run typecheck   通过
npm test            298 项通过
npm run build       成功，2701 个模块
```

已知构建告警：

- `WidgetStudioView` chunk 675.59 kB，gzip 213.63 kB；
- 属于编辑器重依赖，功能正常，但可继续拆分。

质量体系缺口：

- `package.json` 没有 `lint` 脚本；
- 没有 ESLint 依赖与配置；
- 没有统一的视觉回归截图；
- 没有 axe / 可访问性自动检查；
- 没有 Light / Dark 对比度自动校验；
- 没有组件级 Storybook 或独立组件预览页（当前只有一个 `/test/` 页面）。

结论：**测试与构建 COMPLETE，静态质量门禁 PARTIAL。**

---

## 十三、MUI 依赖接入方案（仅在确认迁移 React 后执行）

### 1. 版本清单

截至审计日查询 npm registry：

| 包 | 版本 | 说明 |
|---|---:|---|
| `react` | `19.3.1` | React 运行时 |
| `react-dom` | `19.3.1` | DOM 渲染 |
| `@mui/material` | `9.6.0` | MUI 核心组件，免费 |
| `@mui/icons-material` | `9.6.0` | MUI 图标，免费 |
| `@emotion/react` | `11.14.0` | MUI 样式引擎 |
| `@emotion/styled` | `11.14.1` | MUI styled 引擎 |

MUI 9.6.0 的 peerDependencies 支持 React 17 / 18 / 19；`@emotion/*` 与 `@mui/material-pigment-css` 均为可选 peer。不要安装 MUI X Pro / Premium。

### 2. 目录建议

如果新建 React 工程，建议：

```text
src/
  theme/
    tokens/
      color.ts
      typography.ts
      shape.ts
      spacing.ts
      motion.ts
    overrides.ts
    theme.ts
    ThemeProvider.tsx
  components/
    ui/
      AppButton.tsx
      AppIconButton.tsx
      AppDialog.tsx
      AppTextField.tsx
      AppSelect.tsx
      AppCard.tsx
      AppTabs.tsx
      AppSnackbar.tsx
      AppEmptyState.tsx
      AppLoading.tsx
      AppConfirmDialog.tsx
```

### 3. Theme 映射原则

- `palette.primary` 等映射现有 M3 角色，不使用 MUI 默认紫色；
- `shape.borderRadius` 映射 `--md-sys-shape-corner-*`；
- `typography` 保留现有中文字体栈，不引入第二套字体；
- `components.MuiButton.defaultProps` 统一 `disableElevation`、`variant`、圆角与状态；
- 通过 `CssBaseline` 接管全局背景与文字；
- Light / Dark 用同一个 token 源生成，不在页面写死颜色。

### 4. 必须预估的迁移成本

如果把现有 Vue 迁到 React，不只是替换按钮：

| 模块 | 影响 |
|---|---|
| 110 个 `.vue` 文件 | 全部重写 |
| Vue Router 路由 | 改为 React Router / Next 路由 |
| Vue Composables | 改为 Hooks |
| Lit Widget 运行时与 Vue 宿主 | 需要重写宿主桥接 |
| Logto 鉴权 | 需要重接 React 生命周期 |
| 云端同步 / 加密 / SafeKeep | 业务逻辑可复用 TS，但组件绑定全部重写 |
| 298 项测试 | 大部分需重写 |
| 导航拖拽、文件夹、壁纸 | 高交互组件全部重建 |

这不是“UI 改造”，而是“前端技术栈迁移”。

---

## 十四、改造风险与兼容性

| 风险 | 等级 | 说明 | 应对 |
|---|---:|---|---|
| 误判技术栈导致 MUI 无法落地 | 高 | 当前是 Vue，不是 React | 先做技术栈决策，不安装依赖 |
| 双技术栈并行 | 高 | Vue + React 会分裂路由、鉴权、构建与测试 | 不建议；如必须，限定独立子应用 |
| 现有 M3 与 MUI 默认样式冲突 | 高 | MUI 默认更接近 M2，组件密度、圆角、字体不同 | 只通过 Theme 覆盖，不允许页面级覆盖 |
| 旧色值 / Tailwind 色彩体系冲突 | 中 | 73 处旧蓝色，两个 token 源 | 先收敛令牌，再改页面 |
| 弹窗被裁剪 / 层级错乱 | 中 | Teleport 到 body 与 scoped CSS 混用 | 统一 Dialog 壳与 z-index 层级 |
| 移动端断点不一致 | 中 | 7 个断点分散 | 建 breakpoint token |
| 字体回退 | 中 | 无 `@font-face` | 确认是否随包分发字体 |
| 可访问性退化 | 高 | 自定义按钮 / 弹窗较多 | 先修基础组件，再做页面 |
| Widget Studio 体积 | 低 | 675 kB chunk | 继续按需加载 |
| 测试覆盖下降 | 高 | 若大规模替换组件 | 每阶段跑 298 项并新增组件测试 |

---

## 十五、建议新增的公共组件

### P0（改造前必须具备）

| 组件 | 职责 | 替代的重复实现 |
|---|---|---|
| `AppIconButton` | 图标按钮，强制 `aria-label`、44px 命中区 | TopBar / SideBar / NavCard / ContextMenu 原生按钮 |
| `AppConfirmDialog` | 统一确认框，危险操作明确 | `DialogPlugin.confirm` 与页面内联确认条 |
| `AppField` | label、helper、error、必填、`aria-describedby` | Input / Textarea / Select 的分散用法 |
| `AppEmptyState` | 图标、标题、说明、行动按钮、空态语义 | Table 空态、文章空态、组件市场空态 |
| `AppToast` | tone、队列、去重、超时、可关闭 | `feedback.ts` + 页面 `showToast` + `feedback.value` |

### P1（页面改造时抽取）

| 组件 | 职责 |
|---|---|
| `AppWindowDialog` | 桌面窗口式弹窗：标题栏、红绿灯、最小化、最大化 |
| `AppIconTile` | 应用图标 + 首字母回退 + 尺寸档位 |
| `AppListTile` | 列表项：图标、标题、副标题、徽标、右侧动作 |
| `AppPageHeader` | 页面标题、说明、主次操作、面包屑 |
| `AppSection` | 标题 + 说明 + 内容，统一间距 |
| `AppSegmentedControl` | 视图切换、布局切换 |
| `AppBreakpoints` | 统一断点常量与工具函数 |

### 不建议抽象

- SafeKeep 的条目编辑器、加密状态机；
- Widget Studio 的代码编辑器与预览沙箱；
- 导航拖拽引擎、分页装箱算法；
- 每个页面仅出现一次的业务表单。

这些组件业务耦合高，强行复用会降低可读性。

---

## 十六、分阶段实施计划

### 阶段 0：技术栈决策（当前）

- 输出本报告；
- 人工确认选择方案 A / B / C；
- 未确认前不安装 MUI、不改页面。

**状态：等待确认。**

### 方案 A：保留 Vue + 完善现有 M3（推荐）

1. **P0 修复（0.5–1 天）**
   - 修复 `/products/` 重复路由；
   - 补 success / warning M3 角色；
   - 统一旧品牌色到 M3 primary；
   - 修 Dialog focus trap / 焦点恢复。
2. **基础组件补齐（2–3 天）**
   - `AppIconButton`、`AppField`、`AppEmptyState`、`AppToast`、`AppConfirmDialog`；
   - 补 Dialog / Drawer / Dropdown 键盘行为；
   - 增加组件测试。
3. **试点页面（1–2 天）**
   - 选 `AppsCenterView` 作为试点：卡片、列表、筛选、空态、加载态齐全；
   - 验证桌面 + 移动 + Light/Dark。
4. **推广（按页面小步）**
   - `SafeKeepView` → `ArticleStudioView` → `NavHomeView` → 官网页面；
   - 每页单独提交、单独回归。
5. **收口（1 天）**
   - 清理旧 CSS、统一断点、补 lint、视觉回归。

预计 1–2 周，风险低，可逐步回滚。

### 方案 B：新建 React + MUI 子应用

只适合“新业务新前端”，不适合替换现有站点。需要单独域名/路由前缀、独立鉴权回调、独立构建部署。UI 组件无法与现有 Vue 共享，长期维护成本高。

### 方案 C：全量 Vue → React 迁移

需要重写 110 个 Vue 文件、路由、鉴权、Widget 宿主与大部分测试。预计数周至数月，且违反“不要推倒重写”的边界。不建议在没有明确业务收益时执行。

---

## 十七、组件复用治理规则（建议写入团队规范）

### 必须复用

- 所有按钮与图标按钮；
- 所有输入、选择、开关、表单错误提示；
- Dialog、Drawer、Menu、Popover；
- Toast、Confirm、EmptyState、Loading；
- 页面容器、页面标题、工具栏；
- 应用图标、卡片、列表项；
- 导航栏与响应式断点。

### 不应强行复用

- 仅视觉相似、交互模型不同的复杂业务组件；
- 只出现一次且业务语义极强的编辑器；
- 需要不同键盘 / 拖拽 / 画布模型的组件；
- 抽象后需要 10 个以上互斥 props 的“万能组件”。

### 组件准入标准

1. 单一职责；
2. Props 有明确类型与默认值；
3. 默认状态、hover、focus、pressed、disabled、loading、error 完整；
4. 键盘可操作；
5. 有可访问名称；
6. 不写死颜色、圆角、间距；
7. 至少一个真实页面使用；
8. 有对应测试或截图验收。

---

## 十八、需要人工确认的问题

请确认以下一项后再进入第二阶段：

1. **是否接受“本项目是 Vue，不是 React”的审计结论？**
2. 选择方向：
   - **A. 保留 Vue 3，继续完善现有 M3 体系（推荐）**；
   - **B. 新建独立 React + MUI 子应用**；
   - **C. 全量迁移到 React + MUI**。
3. 若选 A，是否先修 `/products/` 重复路由与 Dialog 可访问性，再进入页面改造？
4. 试点页面是否同意使用 `AppsCenterView`（应用中心）？
5. 字体是否继续依赖本机 “Source Han Sans SC VF”，还是需要随前端分发字体文件？

---

## 十九、交付状态

| 交付项 | 状态 |
|---|---|
| UI 架构审计报告 | **COMPLETE** |
| 页面与组件清单 | **COMPLETE** |
| 重复组件识别 | **COMPLETE** |
| 现有组件复用评估 | **COMPLETE** |
| MUI 依赖方案 | **COMPLETE（仅方案，未安装）** |
| M3 Design Tokens 评估 | **COMPLETE** |
| 风险与兼容性 | **COMPLETE** |
| 分阶段计划 | **COMPLETE** |
| 代码改造 | **NOT_STARTED（按要求暂停）** |

**下一步：等待人工确认技术栈方向，不提前修改代码。**
