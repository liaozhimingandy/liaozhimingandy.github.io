# WIDGET P0-A：当前架构审计

- 审计日期：2026-12-03
- 基线：`main@8206db0` + 当前未提交工作树
- 审计范围：`frontend/src/widgets`、导航页宿主、卡片/网格、持久化、云同步、Widget Studio、后端组件包 API
- 审计性质：只读审计；未修改业务代码、Schema、正式数据或部署配置
- 结论有效期：仅对上述基线成立。工作树中的上一轮 UI 修复（翻页钟全屏、Studio 主题、已发布组件搜索）视为当前基线，不视为已提交版本

## 0. 结论摘要

当前 Widget 系统是一个 **“官方内置组件 + 本地静态注册表 + Vue 单宿主”的 MVP**，不是开放式 Widget Platform。

| 能力域 | 状态 | 结论 |
| --- | --- | --- |
| 官方组件注册与加载 | **COMPLETE** | 12 个官方 Lit 组件全部经 `registry.ts` 静态映射加载 |
| Vue 宿主与组件适配 | **COMPLETE** | `NavHomeView → NavCanvas → NavCard → LitWidgetCell` 链路成立 |
| 卡片配置注入 | **COMPLETE** | `card.id`、`data`、`w/h` 通过 `.prop` 注入 |
| 数据回写与本地持久化 | **COMPLETE** | `widget-update → updateCardData → persist → localStorage` 成立 |
| 云同步通用卡片状态 | **COMPLETE** | `nav_home/state` + revision/CAS + 冲突选择成立 |
| Widget 版本闭环 | **PARTIAL** | 有版本选择代码，但 `widgetVersion` 在新建/归一化时丢失 |
| Widget 生命周期清理 | **PARTIAL** | 无统一 unmount/dispose；清理依赖各组件自行实现 |
| 官方组件统一遵守 SDK | **PARTIAL** | 4 个组件直接 import 宿主业务模块；翻页钟绕过 Context 全屏 |
| Widget Studio 发布链路 | **PARTIAL** | 可编辑、预览、上传、发布、公开目录；不能安装到导航页 |
| 第三方组件运行时 | **NOT_IMPLEMENTED** | 无 iframe Origin、postMessage 协议、Capability Broker、动态 tag 渲染 |
| 浏览器扩展 | **NOT_IMPLEMENTED** | 仓库内无扩展 manifest 或扩展壳 |
| iOS / Android / Harmony / 桌面端 | **PARTIAL** | 只有 Context/JSBridge 抽象，无真实端上实现或验收 |

**总体判断：当前适合继续维护官方内置组件；不适合直接开放第三方组件，也不适合宣称已完成多端复用。**

## 1. 真实入口与目录结构

### 1.1 代码目录

```text
frontend/src/widgets/
├── sdk.ts                 # 开发者薄接口 + 类型 + emit/define 辅助
├── widget-context.ts      # 宿主能力契约 + Web/Native 适配 + JSBridge
├── registry.ts            # 12 个内置组件的静态版本表
├── also-*.ts              # 12 个官方 Lit Web Components
└── flipclock-theme.css    # 翻页钟主题样式

frontend/src/navigation/
├── views/NavHomeView.vue          # 页面入口、云同步、卡片变更入口
├── components/NavCanvas.vue       # 网格、分页、滚轮切分类
├── components/NavCard.vue         # 卡片壳、kind → LitWidgetCell 映射
├── components/LitWidgetCell.vue   # Vue ↔ Lit 唯一适配容器
├── components/MarketPanel.vue     # 组件中心（内置预览 + 已发布目录展示）
├── useNavigation.ts               # 状态变更、卡片增删改、本地持久化
├── storage.ts                     # 本地状态归一化、未知组件过滤
└── cloudSyncPlaceholder.ts        # 云端同步适配器
```

### 1.2 运行入口

实际入口是导航页，不是 `registry.ts`：

```text
NavHomeView.vue:856-865
  :cards="nav.cards.value"
  :board-id="nav.state.value.activeBoardId"
      ↓
NavCanvas.vue:503-547
  v-for card in cards，:key="card.id"
  <NavCard :card="card" @update-data="...">
      ↓
NavCard.vue:36-52, 131-132
  12 个 WidgetKind 全部映射到 LitWidgetCell
  <component :is="widgetComponent" :card="card" :editing="editing">
      ↓
LitWidgetCell.vue:40-43, 78-126
  widgetKey → resolveWidget(key, card.widgetVersion)
  → resolved.load() → customElements.get(tag)
      ↓
LitWidgetCell.vue:156-221
  按 12 个固定 tag 的 v-if/v-else-if 渲染
```

`NavCanvas` 使用 `card.id` 作为 Vue key（`NavCanvas.vue:506`）。编辑态切换不会重建卡片；切换分类时 `nav.cards` 指向另一个 board 的数组，当前 board 的所有卡片节点会被卸载。

## 2. 宿主、Context 与身份

### 2.1 Context 创建位置

唯一生产创建点在 `LitWidgetCell.vue:93`：

```ts
context.value = createContext(`${key}:${props.card.id}`)
```

- 按 **卡片实例** 创建，不是按组件类型创建。
- 同一页面两个 `weather` 卡片分别得到 `weather:<cardId>`，Storage 理论上隔离。
- `createContext` 在 `resolveWidget` 之前执行（`LitWidgetCell.vue:93-95`）。即使版本解析失败，也会创建一个不被使用的 Context。
- `reload()` 在 mount、`widgetKey/card.id/widgetVersion` 变化时重跑（`LitWidgetCell.vue:128-134`）。重跑会新建 Context，但旧 Context 没有 `dispose`。
- 卡片卸载时只执行 `generation += 1`（`LitWidgetCell.vue:136`），没有 Context 释放、请求取消或统一 unmount 协议。

`createContext` 工厂位于 `widget-context.ts:544-567`。它按平台检测与原生桥可用性选择 Web 或 Native 适配器；Web 全屏使用 `document.documentElement`（`widget-context.ts:511-523`），不是组件元素。

### 2.2 tag 与 Vue 宿主如何关联

1. `LitWidgetCell` 维护 `LIT_KINDS` 12 个 key（`LitWidgetCell.vue:35-38`）。
2. `resolveWidget` 返回 `{ version, tag, load }`（`registry.ts:64-85`）。
3. `load()` 静态 `import('./also-xxx.ts')`（`registry.ts:45-58`）。
4. 模块顶层执行 `defineWidget('also-xxx', Class)`（例如 `also-note.ts:88`）。
5. `customElements.get(tag)` 成功后，`LitWidgetCell` 用硬编码的 `<also-xxx>` 分支渲染（`LitWidgetCell.vue:156-221`）。

因此 **tag 不是动态驱动渲染的**，而是“registry 提供 tag → 模板只认这 12 个 tag”。任何未知 tag 会落到 `widget-fallback`，不会渲染第三方组件。

### 2.3 是否存在绕过 Registry 的加载路径

官方运行路径没有绕过 `registry.ts` 的 `import()`。但存在三个“旁路/重复映射”问题：

1. `NavCard.vue:36-52` 与 `MarketPanel.vue:303-317` 各自维护一份 `WidgetKind → LitWidgetCell` 映射，新增组件需同步改多处。
2. `LitWidgetCell.vue:156-221` 又维护第三份 tag → 元素模板映射。
3. `registry.ts` 只服务版本选择；真正的渲染白名单在 `LitWidgetCell`。因此不能把 Registry 认定为“唯一组件加载入口”的完整抽象，它只是“内置版本选择入口”。

`MarketPanel` 的社区已发布卡片只展示名称、简介、作者/tag、版本，不提供“安装到画布”按钮（`MarketPanel.vue:552-564`），也没有调用 `add-widget`。这证明“可搜索已发布组件”目前是 **目录展示**，不是运行时安装。

## 3. 配置与持久化

### 3.1 卡片模型

`NavCard` 有 `id`、`kind`、`widget`、`widgetVersion?`、`w/h`、`data`（`navigation/types.ts:203-222`）。`widgetVersion` 的类型存在，但生产链路没有可靠写入/保留：

- `addWidgetCard()` 创建卡片时只写 `id/kind/widget/title/w/h/size/data`，没有 `widgetVersion`（`useNavigation.ts:247-263`）。
- `normalizeCard()` 只复制 `id/kind/title/w/h/data/widget/size`，没有复制 `raw.widgetVersion`（`storage.ts:175-185`）。
- 未知 `widget` kind 在归一化时被直接丢弃（`storage.ts:130-134`，`VALID_WIDGETS` 在 `storage.ts:107`）。

结果：当前所有内置卡片实际上按“未声明版本 → 本地最新版”加载，版本降级测试（`frontend/tests/nav-layout.test.ts:1222-1226`）只验证了 `resolveWidget()` 纯函数，没有验证端到端 `widgetVersion` 的持久化。

### 3.2 数据回写

```text
组件 emitWidgetUpdate()
  → LitWidgetCell.onWidgetUpdate()（LitWidgetCell.vue:139-152）
  → NavCard emit('update-data')
  → NavCanvas emit('update-data', card.id, data)（NavCanvas.vue:544）
  → NavHomeView.onUpdateData()（NavHomeView.vue:618-620）
  → nav.updateCardData(id, data)（useNavigation.ts:273-278）
  → mutateBoard → persist()（useNavigation.ts:81-107）
```

`updateCardData` 是 **整份 `data` 替换**，不是按字段 patch。`LitWidgetCell` 对非 weather 组件做 `{...data.value, ...detail.data}` 浅合并（`LitWidgetCell.vue:151`）。这要求组件每次回传完整的顶层字段；嵌套对象的局部更新语义没有定义。

### 3.3 云同步

- 本地写入：`saveState` + `localStorage`，key 为 `ap-nav-home:v1` 或登录用户 `ap-nav-home:v1:u:<sub>`。
- 变更监听：`NavHomeView` 对 `nav.state` 深度 `watch`，5 秒防抖后 `pushToCloud`（`NavHomeView.vue:225-229, 397-400`）。
- 定时同步：30 秒（`NavHomeView.vue:101-103, 220-223`）。
- 云端：`GET/PUT /v1/configs/nav_home/state`，revision/CAS，冲突必须用户选择（`cloudSyncPlaceholder.ts:292-354`）。
- 拉取：`normalizeState()` 会再次走 `normalizeCard`，所以 `widgetVersion` 同样丢失，未知第三方 kind 同样被丢弃（`cloudSyncPlaceholder.ts:375`，`storage.ts:121-185`）。

通用卡片状态与云同步是闭环的；**Widget 版本语义不是闭环的**。

## 4. 官方组件遵守 SDK 情况

12 个官方组件全部是 Lit Web Components。逐个检查结果：

| 组件 | 数据回写 | Context 能力 | 直接宿主耦合 | 状态 |
| --- | --- | --- | --- | --- |
| clock | 无业务数据 | 无 | 仅共享 `shared/lunar.ts` | COMPLETE |
| weather | `widget-update` | `http/device/storage` | 无 | COMPLETE |
| hotsearch | `widget-update` | `http/storage/router` | 无 | COMPLETE |
| note | `widget-update` | 无 | 无 | COMPLETE |
| anniversary | 无 | 无 | 无 | COMPLETE |
| folder | 无 | `router` | `navigation/metadata.ts` (`withUtmSource`) | PARTIAL |
| todo | `widget-update` | 无 | 无 | COMPLETE |
| ai | 无 | `router` | 无 | COMPLETE |
| quote | `widget-update` | `http` | 无 | COMPLETE |
| offwork | 无 | 无 | `navigation/offwork.ts` + `navigation/types.ts` | PARTIAL |
| bigclock | 无 | 无 | 直接使用 `document/requestFullscreen` | PARTIAL |
| numcn | `widget-update` | `clipboard` | `navigation/rmbUpper.ts` | PARTIAL |

直接 import 证据：

- `also-folder.ts:6` → `../navigation/metadata.ts`
- `also-offwork.ts:6-7` → `../navigation/offwork.ts`、`../navigation/types.ts`
- `also-numcn.ts:6` → `../navigation/rmbUpper.ts`
- `also-bigclock.ts:90, 99-100, 185-187, 214` 直接使用 `document.fullscreenElement` / `requestFullscreen` / `exitFullscreen`

这不一定违反“组件不碰 localStorage/fetch/navigator”的硬约束，但意味着官方组件包 **不是自包含的独立包**。第三方开发者无法只拿 `sdk.ts + lit` 复刻这些组件；它们依赖宿主源码树。

## 5. Widget Studio 与后端发布链路

### 5.1 前端 Studio

`WidgetStudioView.vue` 已具备：

- 代码/清单编辑，默认亮色主题（`:data-theme="theme"`，`WidgetStudioView.vue:411-433`）
- 自包含脚本脚手架（`WidgetStudioView.vue:66-107`）
- `sandbox="allow-scripts"` iframe 预览，无 same-origin（`WidgetStudioView.vue:498-503`）
- 预览消息检查 `event.source === frame.contentWindow`（`WidgetStudioView.vue:195-201`）
- 创建包、上传版本、发布、载入历史版本（`WidgetStudioView.vue:310-347`）

但预览 iframe **没有注入 Context**。脚手架注释说“宿主会注入 context”，预览里实际没有 `context` 对象（`WidgetStudioView.vue:100-102`）。因此依赖 Storage/HTTP/Location/Router 的组件无法在 Studio 中真实调试。

### 5.2 后端 API

后端已有完整的最小发布 API（`backend/src/app/widgets/router.py`）：

- `author_sub` 来自 `Principal`，不信任 body（`router.py:14-17, 133-166`）
- 服务端不执行脚本，只存文本 + `sha256`（`router.py:241-291`）
- 作者可读草稿脚本；匿名只可读 published + public 的已发布版本（`router.py:322-355`）
- Manifest 只校验 `tag/defaultSize/permissions` 的形状（`router.py:81-102`）

数据表只有两张（`backend/src/app/widgets/models.py:30-104`）：

- `widget_packages`
- `widget_versions`

没有“用户安装记录”“实例配置”“权限授权记录”“审核记录”。`status` 只有 `draft/published/disabled`，作者可以自行把包标成 `published` 并公开（`router.py:204-225`）。没有审核队列、扫描、签名或客户端完整性校验。

### 5.3 发布 ≠ 安装

已发布目录通过 `GET /v1/widgets/catalog` 返回包元信息，不含脚本（`router.py:169-183`）。组件中心只显示目录卡片（`MarketPanel.vue:546-565`）。前端没有 `installWidget()`、没有把第三方包写入本地 card、没有动态 `import` 远程脚本的路径。`downloadScript()` 存在（`services/widgets.ts:124-140`），但只被 Studio 读取/预览，不参与导航页运行。

## 6. 多套配置/注册机制判断

当前不是“多套互不一致的注册协议”，但确实是 **一个 Registry + 三处静态映射 + 两套身份概念**：

1. 版本来源：`registry.ts` 静态表。
2. kind 来源：`types.ts` 的 `WIDGET_DESCRIPTORS` 12 项；`storage.ts` 的 `VALID_WIDGETS` 由它派生。
3. 渲染来源：`LitWidgetCell` 的 12 个 tag 模板。
4. 预览来源：`MarketPanel` 的 `WIDGET_MAP` 12 项。
5. 身份概念：`card.id`（持久化卡片身份）、`context.widgetId`（`kind:cardId` 隔离键）、`widgetId()`（随机业务条目 id）、`slug`（发布包身份）、`tag`（Custom Element 名）。它们职责不同，但命名相近且没有统一的 `WidgetInstance` 类型。

## 7. 能否支持第三方开发者 / 多端复用（P0-A 结论）

- **第三方开发者提交 Widget：PARTIAL（仅发布）**。可以提交包和版本、被公开目录展示；不能安装、不能在导航页运行。
- **第三方组件安全运行：NOT_IMPLEMENTED**。只有 Studio 预览 iframe 隔离；运行时组件与主应用共享 JS 环境和同源权限。
- **浏览器扩展：NOT_IMPLEMENTED**。仓库没有 `manifest.json`、background/content script 或扩展构建目标。若只是接管 New Tab 后打开 `go.openaim.cn`，应复用现有网站，不必复制 Widget Runtime。
- **未来 App 复用：PARTIAL（设计层）**。`WidgetContext` 已抽象 Web/Electron/Tauri/iOS/Android/Harmony，`platform` 可检测；但没有真实 iOS/Android/Harmony 壳、没有原生桥契约测试，且官方组件仍依赖宿主源码与 CSS 变量。

## 8. 现存测试与验证证据

本轮只读验证（均未修改数据/配置）：

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 前端单测 | `frontend: npm test` | 250/250 通过（5.30s） |
| 前端类型检查 | `frontend: npm run typecheck` | 通过，无输出错误 |
| 前端构建 | `frontend: npm run build` | 通过（4.40s）；仅有 chunk >500KB 警告 |
| Widget 后端 API | `backend: PYTHONPATH=src .venv/Scripts/python.exe -m unittest tests.test_widgets -v` | 2/2 通过（0.63s） |
| 既有后端回归 | `backend: ... -m unittest tests.test_decoupling -v` | 20 通过，1 失败；`test_langgraph_json_points_to_safe_factory` 期望 `../graph`，实际 `./agent`；与本 Widget 审计无关 |

前端 250 个测试以源码字符串/结构断言为主（例如 `frontend/tests/nav-layout.test.ts:1222-1297`），没有真实挂载 Vue + Lit 的运行时集成测试；因此“测试通过”不能等同于“生命周期闭环已验证”。后端 2 个测试只覆盖发布 API 的包/版本/权限，不覆盖运行时安装。

## 9. 审计发现索引（详细证据见 P0-B/C/D/E）

| ID | 发现 | 状态 | 影响 |
| --- | --- | --- | --- |
| A-01 | `LitWidgetCell` 硬编码 12 个 tag，Registry 返回的 tag 不能驱动任意元素渲染 | NOT_IMPLEMENTED（第三方） | 第三方组件无法进入画布 |
| A-02 | `widgetVersion` 新建不写、归一化不保留 | PARTIAL / 缺陷 | 版本选择、降级、跨设备一致性失效 |
| A-03 | `normalizeCard` 丢弃未知 widget kind | NOT_IMPLEMENTED（第三方） | 云同步会删除第三方卡片 |
| A-04 | 官方组件依赖宿主源码模块（folder/offwork/numcn） | PARTIAL | 组件包不自包含，SDK 不是唯一依赖 |
| A-05 | 翻页钟绕过 Context 直接元素全屏 | PARTIAL | Web/Native 全屏语义分裂 |
| A-06 | Studio 预览 iframe 不注入 Context | PARTIAL | Context 组件无法真实调试 |
| A-07 | 社区已发布卡片无安装动作 | NOT_IMPLEMENTED | “组件中心”只是目录，不是市场安装 |
| A-08 | 后端作者可直接发布，无审核/签名 | PARTIAL | 供应链风险，开放平台前必须补 |
| A-09 | 三处静态 kind/tag 映射 | 技术债务 | 新增组件易漏改，第三方无法扩展 |
| A-10 | 无运行时集成测试 | UNKNOWN / 测试缺口 | 生命周期与多实例行为无自动证据 |

## 10. 待确认 / UNKNOWN

以下事项本轮无法仅凭代码证明，标记 UNKNOWN：

1. 生产环境是否真的运行了 `widget_packages/widget_versions` 建表（`create_all` 只在启动时建缺失表，不改已有表；见 `backend/src/app/core/database.py` 注释）。
2. 真实 iOS/Android/Harmony/Electron/Tauri 壳是否实现了 `storage.* / http.get / device.* / router.open` 全部桥方法，以及返回结构是否与 Context 类型一致。
3. 线上 `go.openaim.cn` 的 CSP/COOP/COEP 头是否允许未来 iframe 沙箱与独立 Origin；仓库内未见部署头配置证据。
4. 已发布脚本在真实浏览器中的执行行为、恶意脚本防护，当前没有自动化安全测试。

## 11. P0-A 结论

- 当前架构对 **12 个官方内置组件** 是成立的，且具备本地保存与云同步闭环。
- 当前架构对 **第三方组件、浏览器扩展、移动/桌面原生复用** 不成立；只能算有接口雏形和发布后台。
- 最关键的阻断不是“缺一个页面”，而是 **运行时身份、动态 tag 渲染、JS 隔离、权限代理、版本持久化** 五项基础契约尚未闭环。

**P0-A 状态：COMPLETE（审计交付，等待人工验收）。**
