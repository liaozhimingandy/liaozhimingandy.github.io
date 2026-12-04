# WIDGET P1：测试报告

- 阶段：P1 统一 Widget Contract
- 日期：2026-12-03
- 环境：Windows / Node.js 22.23.2 / Vue 3.5.45 / Vite 8.3.8 / happy-dom 21.0.4
- 工作目录：`D:\Projects\liaozhimingandy.github.io\frontend`
- 结论：前端 **263/263 通过**；TypeScript 类型检查通过；生产构建通过。

## 1. 执行命令

```powershell
cd D:\Projects\liaozhimingandy.github.io\frontend
npm test
npm run typecheck
npm run build
```

`npm test` 实际执行：`node --test tests/*.test.ts`。

## 2. 总体结果

| 检查 | 结果 | 实际输出 |
| --- | --- | --- |
| 前端全量测试 | **PASS** | 263 passed / 0 failed / 0 skipped |
| TypeScript 类型检查 | **PASS** | `vue-tsc --noEmit -p tsconfig.app.json`，exit 0 |
| 生产构建 | **PASS** | `vite build`，约 11.72s，exit 0 |

构建仅有既有的 `>500 kB chunk` 警告，不是错误。

## 3. 新增测试明细

### 3.1 `tests/widget-contract.test.ts`（7/7 PASS）

| 用例 | 覆盖 |
| --- | --- |
| SemVer 比较与 SDK 兼容 | 精确比较、预发布、SDK 版本 |
| 官方 Manifest 合法且 tag 唯一 | 12 个 Manifest、tag/publisher/平台 |
| Registry 精确/旧数字降级/非法/未知版本 | `1.0.0`、`2→1.0.0`、`0`、`bad-version`、未知 widget |
| Config 三层优先级 | 默认 → 安装 → 实例，实例优先，不修改输入 |
| Data 默认值合并 | `widgetData` 不把 `{}` 断言成完整 TData |
| Patch merge/replace/remove | 嵌套对象整体替换、数组整体替换、删除顶层字段、原对象不被修改 |
| 更新事件身份校验 | 协议、身份、伪造 instanceId、非法 operation |

### 3.2 `tests/widget-runtime.integration.test.ts`（5/5 PASS）

运行方式：在 happy-dom 全局 DOM 下，用 `@vue/compiler-sfc` 编译真实 `LitWidgetCell.vue`，再通过 Vue `createApp()` 挂载；Lit 组件是真实 `also-note` 模块，不是 mock。

| 用例 | 覆盖 | 结果 |
| --- | --- | --- |
| Vue + Lit 真实挂载 | Custom Element 注册、Context/Config/Data 注入、instanceId、onWidgetMount、卸载 | PASS |
| 多实例隔离 | 两个 note 实例 instanceId/cardId 不同，数据更新只到来源卡片，伪造 instanceId 被拒绝 | PASS |
| 生命周期 UPDATE 与 patch | 嵌套对象/数组整体替换、remove、Host 原对象不污染 | PASS |
| 12 个官方组件加载 | Registry 解析 + 动态 import + `customElements` 注册 + `defineWidget` Manifest 登记 | PASS |
| Registry 端到端 | 旧数字版本/新 SemVer 加载，非法版本显示 fallback 占位 | PASS |

### 3.3 兼容性测试（`tests/nav-storage.test.ts`）

新增 1 项：旧卡片补 `widgetId`、缺失版本补 `1.0.0`、旧数字版本 `2` 保留、新 SemVer 保留、legacy `kind` 保留。

全量测试共 263 项 = P0 基线 250 项 + P1 新增 13 项（7 contract + 5 runtime + 1 storage compat）。

## 4. 覆盖情况对照

| 验收要求 | 状态 | 证据 |
| --- | --- | --- |
| Vue Host 创建 Widget | PASS | runtime test 1 |
| Lit Custom Element 注册 | PASS | runtime test 1/4 |
| Context/Config/Data 注入 | PASS | runtime test 1 |
| UI 正常渲染 / 卸载 | PASS | `also-note` 真实渲染，app.unmount 后元素移除 |
| 多实例身份隔离 | PASS | runtime test 2 |
| 数据互不污染 / 来源校验 | PASS | runtime test 2/3 |
| Data 正常/嵌套/数组/删除/无效/过期/伪造/连续 | PASS（契约层） | contract test 6/7；runtime 2/3；连续更新按顺序 patch，未单独计时压测 |
| Lifecycle 钩子存在/顺序/卸载/重挂载 | PASS（P1 适配层） | runtime test 1 校验 CREATE→MOUNT→ACTIVATE→DEACTIVATE→UNMOUNT→DESTROY 顺序与卸载；runtime test 3 校验 data patch，未单独断言 onWidgetUpdate 回调 |
| Registry 精确/默认/降级/不支持/tag 冲突/缓存 | PASS | contract test 3；Registry 校验；12 组件加载 |
| 12 个官方组件 | PASS（加载/注册/Manifest） | runtime test 4；note 真实挂载，其余加载注册 |
| 类型检查 / 构建 | PASS | 上述命令 |
| 旧数据 / 本地持久化 | PASS（归一化/单测） | nav-storage P1 用例；未跑真实浏览器存储迁移 |
| 云同步 | **PARTIAL（仅结构/单测）** | 未执行真实云端网络同步；结构与版本字段兼容由现有 cloud-sync/cloud 单测覆盖 |

## 5. 失败与例外

- 本轮新增测试：0 失败。
- 本轮引入的失败：无。
- 既有前端失败：无；P0 基线 250 项在本轮全部通过。
- 后端 P0 既有失败 `tests.test_decoupling.test_langgraph_json_points_to_safe_factory` 与本 P1 无代码关系；本轮未修改后端、未重跑后端全量测试，状态仍按 P0 记录。
- P1 未运行真实浏览器（Chrome）手工验收，也未运行真实云端双向同步；运行时测试使用 happy-dom + 真实 Vue/Lit 代码，不等于生产浏览器像素级验收。

## 6. 测试限制

1. 集成测试用 `@vue/compiler-sfc` 编译真实 SFC，而不是启动 Vite Dev Server；组件源码、Vue render、Lit 生命周期是真实的，但宿主环境是 happy-dom。
2. 12 个组件测试覆盖“解析 + 动态加载 + Custom Element 注册 + Manifest 登记”；只有 `also-note` 做了完整 Vue 挂载与事件回写，其余组件未逐一做 UI 快照。
3. 多实例连续快速更新未做压力/并发测试；当前实现按事件顺序同步 patch。
4. 云同步未做真实网络端到端；只验证数据结构、归一化和现有单测。
5. 未执行可访问性、视觉回归、移动端/原生壳测试。

## 7. 结论

P1 的 Contract、官方组件接入、Vue + Lit 集成测试基线已经成立；类型检查和生产构建通过。云同步真实网络验证是本轮环境边界，不以“已实测”表述。
