# WIDGET P0：后续演进路线规划

- 审计日期：2026-12-03
- 基线：`main@8206db0` + 当前未提交工作树
- 性质：规划文档；本轮不实施，不进入 P1
- 原则：按现有代码实际缺口调整顺序，不为了“完整平台”一次性建设

> **2026-12-03 更新（P1 状态）**
>
> - P1 统一 Widget Contract：**COMPLETE（等待人工验收）**。身份/Manifest/SemVer/Config/Data/Events/Lifecycle/Context/Size 契约已落地，12 个官方组件已接入，新增 Vue + Lit 真实集成测试；前端 263/263、typecheck、build 通过。
> - P2 Widget Runtime：**NOT STARTED**。本阶段只保留接口边界，未实现状态机/实例管理器/资源管理器。
> - P3 Capability Broker：**NOT STARTED**。只统一权限声明与 Context 类型，未实现授权执行/HTTP 白名单/配额。
> - P4 第三方 Sandbox：**NOT STARTED**。没有 iframe 隔离、动态安装、远程执行或市场。
> - P5 Developer SDK / Studio、P6 审核发布、P7 多端：**NOT STARTED**。
> - P1 详细交付见同目录 `WIDGET_P1_CONTRACT_ARCHITECTURE.md`、`WIDGET_P1_API_REFERENCE.md`、`WIDGET_P1_MIGRATION_REPORT.md`、`WIDGET_P1_TEST_REPORT.md`。
> - 未经明确授权，不进入 P2。

## 0. 路线总览

```text
P0 审计（当前） → 人工验收
   ↓
P1 统一 Widget Contract（身份/Manifest/数据/生命周期协议）
   ↓
P2 Widget Runtime（统一 mount/unmount/错误/版本/资源）
   ↓
P3 Capability Broker（权限/授权/HTTP/Storage/Device 代理）
   ↓
P4 第三方 Sandbox + 安装/执行（独立 iframe Origin + postMessage）
   ↓
P5 Developer SDK / Studio（独立 SDK、mock Context、调试/打包）
   ↓
P6 审核与发布体系（审核/签名/回滚/下架/市场）
   ↓
P7 多端适配（Web / New Tab 扩展 / 移动 WebView / 桌面）
```

**推荐最小顺序：P1 → P2 → P3 → P4。** P5/P6 可与 P4 后半并行，但不得早于 P3；P7 的 New Tab 扩展可独立先行，但不得在扩展内复制 Runtime。

---

## P1：统一 Widget Contract

### 目标

所有官方组件统一遵守一套接口；把“实例身份、Manifest、数据更新、生命周期”从约定变成可验证契约。

### 前置条件

- P0 审计通过人工验收
- 接受本轮风险登记，不把审计发现当成已修复
- 明确“先官方统一，后第三方开放”

### 具体任务

1. **定义 `WidgetInstance`**
   - `instanceId`（持久化卡片身份）
   - `packageId` / `slug`
   - `version`
   - `tag`
   - `publisher`
   - `permissions`
   - 与现有 `NavCard.id` 的映射
2. **统一 `NavCard` 字段**
   - 新建卡片写入 `widgetVersion`
   - `normalizeCard` 保留/校验 `widgetVersion`
   - 复制卡片保留版本
3. **升级 `WidgetUpdateDetail`**
   - 增加 `instanceId/cardId`、`version`、`protocolVersion`、`requestId`
   - 宿主校验来源与实例
4. **明确数据合并语义**
   - 顶层 replace 还是 patch
   - 深合并策略 / 数组策略 / `undefined` 删除
5. **补齐 Manifest v1 契约**
   - 至少：publisher、slug、version、sdkVersion、tag、entry、permissions、configSchema、dataSchema、integrity、author、license
   - 明确必填/可选/兼容规则
6. **统一数据 schema 与迁移**
   - `defaultData()`、`validateData()`、`migrate(old, from, to)`
   - 为 note/hotsearch 现有迁移补契约测试
7. **生命周期契约**
   - `mount → ready → update → error → unmount → dispose`
   - Context `dispose()` 与 timer/abort 注册表
8. **测试基线**
   - 增加真实挂载 Vue + Lit 的集成测试
   - 覆盖多实例、卸载、版本、云同步

### 依赖关系

- 无前置（P0 验收后即可开始）
- 是 P2/P3/P4/P5 的共同前置

### 验收标准

- `widgetVersion` 从新建 → 本地保存 → 云同步 → 另一设备拉回 → Registry 选择，端到端一致
- 同一页面两个同类组件的 Storage 与更新事件互不污染
- 卸载后无 timer/请求/回调残留（有测试证明）
- `WidgetUpdateDetail` 包含实例身份，宿主拒绝不匹配事件
- Manifest 能表达一个可发布组件的最小完整信息
- 现有 12 个官方组件全部通过统一契约测试

### 风险

- 改动 `NavCard`/事件协议会影响现有组件；需要兼容旧数据
- 版本字段加入可能改变现有云同步指纹；需迁移策略
- 测试基础设施（Vue + Lit 挂载）需要投入

### 是否需要数据库 Schema 变更

**否。** `NavCard` 存在 `nav_home/state` JSON 中，`widgetVersion` 已是类型字段；Manifest 扩展属于 JSON 内容。若后端要强制校验新 Manifest 字段，可后续加服务端校验，不需要新表。

### 是否阻碍下一阶段

**是。** P2 的 Runtime 必须基于统一契约。

### P1 能力矩阵（2026-12-03 实际状态）

| 能力 | 状态 | 说明 |
| --- | --- | --- |
| 统一身份 / Manifest / SemVer | **COMPLETE** | `widget-contract.ts` + `official-widgets.ts` |
| Config / Data / Patch / Events | **COMPLETE** | 三层 Config、顶层 patch、身份校验 |
| Lifecycle 接口 | **COMPLETE（P1 适配层）** | Host 调用 7 个钩子；完整状态机留给 P2 |
| SDK / Runtime 分离 | **COMPLETE** | SDK 不再导出 `createContext` |
| Registry 统一 | **COMPLETE（官方 12 个）** | 静态 import、版本解析、加载缓存 |
| Vue Host 接入 | **COMPLETE** | 动态 tag、instanceId、来源校验、ResizeObserver |
| 12 个官方组件迁移 | **COMPLETE** | 全部登记统一 Manifest |
| 真实 Vue + Lit 集成测试 | **COMPLETE** | 5 项运行时测试 + 7 项 Contract 测试 |
| 第三方动态注册 / 市场 | **NOT STARTED** | P4 |
| 权限授权 / Capability Broker | **NOT STARTED** | P3 |
| iframe Sandbox / 远程执行 | **NOT STARTED** | P4 |
| 开发者 SDK / Studio | **NOT STARTED** | P5 |
| 审核 / 签名 / 发布 | **NOT STARTED** | P6 |
| 多端 Native Bridge | **NOT STARTED** | P7 |

---

## P2：Widget Runtime

### 目标

组件不再各自实现加载和生命周期；Runtime 统一负责加载、初始化、更新、卸载、错误处理、资源清理和版本管理。

### 前置条件

- P1 契约完成并通过验收
- Registry 提供显式 `component/tag/version` 元数据

### 具体任务

1. **Runtime 接口**
   - `mount(instance, container)`
   - `update(instance, config)`
   - `unmount(instance)`
   - `dispose(instance)`
2. **统一加载**
   - 动态注册/加载 Promise 缓存
   - 超时、重试、错误分类
   - 重复 tag 检测
3. **统一错误边界**
   - 捕获 `connectedCallback` / `render` / 异步错误
   - 单实例 fallback，不影响整页
4. **统一资源清理**
   - timer/interval/event listener/AbortController 注册表
   - 卸载时统一清理
5. **版本管理**
   - 精确/降级/占位
   - 版本切换时旧实例 unmount → 新实例 mount
   - 数据迁移钩子
6. **消除三处静态映射**
   - `NavCard`、`MarketPanel`、`LitWidgetCell` 改为从单一 Registry/动态元素渲染
7. **测试**
   - 集成测试覆盖 mount/unmount、重复加载、加载失败、版本切换

### 依赖关系

- 依赖 P1
- 是 P3/P4 的前置

### 验收标准

- 新增一个内置组件只需改 Registry 元数据 + 组件文件，不需要改 3 处模板
- 卡片删除/切分类后，Runtime 报告 0 残留 timer/请求
- 加载失败只影响单卡片，重试可恢复
- 版本变化触发完整 unmount/mount，无旧 Context 残留
- 所有官方组件通过 Runtime 生命周期测试

### 风险

- 动态渲染 Custom Element 在 Vue 中需要 `component :is` 或 DOM 插入策略；需避免 Vue 误判
- 统一清理可能暴露现有组件未清理的问题
- 过渡期需要兼容旧 `LitWidgetCell`

### 是否需要数据库 Schema 变更

**否。**

### 是否阻碍下一阶段

**是。** P3 的 Broker 需要 Runtime 管理实例生命周期。

---

## P3：Capability Broker

### 目标

所有能力由宿主控制；组件不能越权；每次能力调用有权限、授权、审计与限制。

### 前置条件

- P1 契约（permissions/capabilities 字段）
- P2 Runtime（实例生命周期）
- 明确能力清单：Storage / HTTP / Location / Clipboard / Router / Fullscreen

### 具体任务

1. **Capability 定义**
   - 能力名、参数 schema、返回 schema、错误码
   - 权限声明与最小权限原则
2. **权限模型**
   - Manifest `permissions` → 用户授权
   - 首次使用提示、拒绝、撤销
   - 授权记录持久化
3. **Broker 实现**
   - 组件调用 → Broker → Host Service
   - 禁止组件直接 `fetch/localStorage/navigator`
4. **HTTP 约束**
   - 协议/域名 allowlist
   - 超时、响应大小、Content-Type、重定向、频率
   - 敏感 header 过滤
5. **Storage 约束**
   - 按实例命名空间
   - 配额、TTL、清理、版本迁移
   - 持久化失败明确返回
6. **Device 约束**
   - 定位权限/拒绝/降级明确
   - 剪贴板失败 reject
   - 全屏语义统一（页面/元素/窗口）
7. **审计**
   - 记录能力调用（谁、何时、何种能力、结果）
   - 便于用户查看与风控
8. **服务端二次校验**
   - 敏感 API 不信任前端声明
   - 按用户/安装记录校验权限

### 依赖关系

- 依赖 P1、P2
- 是 P4 的前置（第三方只能通过 Broker）

### 验收标准

- 组件无法直接访问 `window/localStorage/fetch/navigator`（在沙箱内由隔离保证；在官方组件内由 lint/架构检查保证）
- 未授权时 Location/Clipboard/HTTP 返回明确错误，不静默降级
- HTTP 只能访问 allowlist；超限请求被拒绝
- 用户可查看/撤销授权
- 服务端对敏感调用有二次校验

### 风险

- 官方组件现有直接能力调用需要迁移
- 权限提示可能影响体验
- allowlist 维护成本
- 原生端权限模型差异大

### 是否需要数据库 Schema 变更

**可能需要。** 若授权记录需要跨设备同步，新增 `widget_grants`（user_sub、package_id、capability、granted_at、revoked_at）；若只本机保存，可用 localStorage，但跨端不一致。建议正式平台阶段建表。

### 是否阻碍下一阶段

**是。** 没有 Broker，P4 的第三方沙箱仍会暴露宿主能力。

---

## P4：第三方 Sandbox + 安装/执行

### 目标

不可信组件不能直接访问主应用 JS 环境和内部凭证；建立安装、执行、卸载的完整链路。

### 前置条件

- P1/P2/P3 完成
- 确定独立 Origin 部署方案（例如 `widgets.example.com` 或独立子域）
- 确定包格式、资源清单、完整性校验
- 明确浏览器 CSP/COOP/COEP 策略

### 具体任务

1. **独立 iframe Sandbox**
   - `sandbox="allow-scripts"`，不含 `allow-same-origin`
   - 独立 Origin（不要与主站同源）
   - 禁止 top navigation / popups / forms（按需）
2. **postMessage 协议**
   - `protocolVersion`
   - `requestId`
   - 消息类型：init/update/capability-request/capability-result/error/dispose
   - 来源校验（`event.origin` + `event.source`）
   - Schema 校验
   - 消息大小/频率限制
3. **Capability Broker 对接**
   - iframe 内不直接 fetch/localStorage
   - 所有能力经 postMessage → Broker → Host
4. **安装链路**
   - `install(packageId, version)` → 下载脚本/资源 → hash 校验 → 本地缓存
   - 安装记录（用户、包、版本、时间、来源）
   - 卸载/更新/回滚
5. **动态 Registry**
   - 安装包注册为可渲染实例
   - 与内置 Registry 分离命名空间
6. **运行**
   - Runtime 创建 iframe、注入 config、处理更新/错误/卸载
   - 资源配额（CPU/内存/请求/消息频率）
7. **测试**
   - 恶意脚本尝试访问 parent DOM/localStorage/fetch 被阻止
   - 伪造 postMessage 被拒绝
   - 安装/卸载/更新/回滚闭环
   - 包 hash 不匹配拒绝安装

### 依赖关系

- 依赖 P1/P2/P3
- 是 P5/P6 的运行基础

### 验收标准

- 第三方脚本无法读取主应用 `window`/token/localStorage
- 未授权能力调用被 Broker 拒绝
- 伪造来源/协议/实例 ID 的消息被拒绝
- 安装包 hash 校验失败不可运行
- 卸载后 iframe、timer、请求、消息监听全部清理
- 官方组件不受影响

### 风险

- 独立 Origin 的部署/证书/CSP 成本
- postMessage 协议设计复杂，易出安全漏洞
- 跨域资源加载与缓存
- 第三方组件性能不可控
- 包体积/资源清单

### 是否需要数据库 Schema 变更

**是。** 建议新增：

- `widget_installations`（user_sub、package_id、version、installed_at、status）
- `widget_installed_files` 或对象存储引用（包/资源/hash）
- `widget_instances` 可选（若实例配置要从 `nav_home/state` 拆出）

### 是否阻碍下一阶段

**是。** P5/P6 都依赖可运行的沙箱与安装链路。

---

## P5：Developer SDK / Studio

### 目标

第三方开发者可以独立开发 Widget：模板、SDK、Manifest、调试、打包、本地预览。

### 前置条件

- P1 契约
- P3 Broker 协议
- P4 沙箱协议
- 独立 SDK 包边界

### 具体任务

1. **独立 `@alsoapp/widget-sdk`**
   - 仅类型、Manifest、emit、生命周期辅助
   - 不含 `createContext`/Web/Native 实现
2. **开发模板**
   - Lit Web Component + TypeScript
   - 本地 mock Context
   - Manifest 示例
3. **Studio 增强**
   - mock Context（Storage/HTTP/Location/Clipboard/Router）
   - 权限模拟
   - 协议日志/错误堆栈
   - 包打包/资源清单
4. **本地预览**
   - 与生产沙箱一致的 iframe/协议
   - 预览不触碰真实用户数据
5. **文档**
   - SDK 版本、Manifest、权限、数据 schema、迁移、发布 checklist

### 依赖关系

- 依赖 P1/P3/P4
- 是 P6 的开发者入口

### 验收标准

- 开发者只安装 SDK 即可开发，不依赖主仓库源码
- Studio 预览可调试 Context 能力（mock）
- 打包产物可在 P4 沙箱运行
- 文档覆盖发布/权限/版本/回滚

### 风险

- SDK 版本兼容管理
- mock 与真实 Broker 行为偏差
- 开发者体验投入大

### 是否需要数据库 Schema 变更

**否**（除非 Studio 需要保存草稿资源，已有 `widget_versions` 可复用）。

### 是否阻碍下一阶段

否，但 P6 审核需要开发者提交完整包。

---

## P6：审核与发布体系

### 目标

组件审核、版本管理、发布、回滚、下架、权限管理；市场可运营。

### 前置条件

- P4 沙箱可运行
- P5 开发者可提交
- 安全扫描/人工审核流程

### 具体任务

1. **审核状态机**
   - `draft → submitted → reviewing → approved/rejected → published → disabled`
   - 审核意见、审核人、时间
2. **自动扫描**
   - 脚本静态分析、危险 API/网络域名、包大小、资源清单
   - 恶意模式/混淆检测
3. **签名与完整性**
   - 发布签名/证书
   - 客户端校验 `sha256`/签名
4. **版本发布/回滚/下架**
   - 指定版本发布
   - 回滚到历史版本
   - 下架后客户端提示/禁用
5. **市场**
   - 安装、更新、卸载、评分、举报、分类
   - 兼容性提示（SDK/宿主版本）
6. **运营与风控**
   - 举报处理、封禁、开发者信誉
   - 下载/安装统计

### 依赖关系

- 依赖 P4/P5

### 验收标准

- 未审核组件不能进入公开目录
- 客户端安装时校验 hash/签名
- 下架/禁用能传播到已安装实例
- 回滚可用
- 市场可安装/更新/卸载

### 风险

- 审核人力/自动化误报
- 签名密钥管理
- 市场运营冷启动
- 法律合规（license/隐私）

### 是否需要数据库 Schema 变更

**是。** 建议扩展：

- `widget_versions.review_status/review_notes/reviewed_by/reviewed_at`
- `widget_reviews` 审核记录
- `widget_reports` 举报
- `widget_metrics` 安装/使用统计（可选）

### 是否阻碍下一阶段

否，但开放市场前必须完成。

---

## P7：多端适配

### 目标

Web、浏览器扩展、iOS/Android/Harmony、Electron/Tauri 复用同一套 Widget 能力。

### 前置条件

- P1-P6 Web 平台稳定
- 原生/扩展壳立项
- 权限模型跨端统一

### 具体任务

1. **Web**
   - 现有 Vue + Lit + Runtime + Broker
2. **浏览器扩展（New Tab）**
   - 优先复用网站：`chrome_url_overrides.newtab` → `go.openaim.cn`
   - 不在扩展内复制 Runtime
   - 若要离线组件，走扩展内置包/受限 sandbox
3. **iOS / Android / Harmony**
   - WebView + JSBridge
   - 原生 storage/http/location/clipboard/fullscreen/router
   - 权限模型与 Web 对齐
4. **Electron / Tauri**
   - preload/command 桥
   - 统一 timeout/错误/schema
5. **离线与包管理**
   - 本地包缓存、更新、回滚
   - 完整性校验
6. **UI 适配**
   - 触摸、小屏、安全区、暗色/亮色
   - 组件尺寸档位

### 依赖关系

- New Tab 扩展可独立先行（仅跳转网站），不依赖 P4-P6
- 原生 App 依赖 P3/P4/P6

### 验收标准

- 同一组件在 Web/扩展/移动端渲染一致（允许尺寸差异）
- Context 能力在每端有契约测试
- 权限拒绝/失败有统一错误
- 扩展不执行远程代码，符合 MV3
- 原生桥超时/取消/错误一致

### 风险

- 多端维护成本
- WebView 差异
- 扩展商店审核
- 原生权限/隐私合规

### 是否需要数据库 Schema 变更

**否**（客户端本地包管理；服务端可复用安装记录）。

### 是否阻碍下一阶段

否，属于平台成熟后的扩展。

---

## 阶段依赖图

```mermaid
flowchart LR
    P0[P0 审计] --> P1[P1 Contract]
    P1 --> P2[P2 Runtime]
    P2 --> P3[P3 Broker]
    P3 --> P4[P4 Sandbox + 安装]
    P4 --> P5[P5 SDK / Studio]
    P4 --> P6[P6 审核 / 发布]
    P5 --> P6
    P6 --> P7[P7 多端]
    P1 -.-> T[集成测试基线]
    T --> P2
```

## 最小实施顺序与进入条件

| 顺序 | 阶段 | 进入条件 | 退出条件 |
| ---: | --- | --- | --- |
| 1 | P1 Contract | P0 人工验收；确认风险登记 | 版本/身份/Manifest/生命周期契约通过测试 |
| 2 | P2 Runtime | P1 完成；Registry 元数据收敛 | 统一 mount/unmount/错误/清理通过测试 |
| 3 | P3 Broker | P2 完成；权限清单确认 | 未授权能力被拒绝；HTTP 有约束；授权可撤销 |
| 4 | P4 Sandbox | P3 完成；独立 Origin 可部署 | 第三方无法访问宿主 JS；安装/卸载闭环 |
| 5 | P5 SDK/Studio | P4 可运行；SDK 包边界确定 | 开发者仅依赖 SDK 可开发并在沙箱运行 |
| 6 | P6 审核/市场 | P4/P5 完成；审核流程/签名方案确定 | 未审核不可发布；hash/签名校验；下架生效 |
| 7 | P7 多端 | P6 Web 稳定；原生/扩展立项 | 各端 Context 契约测试通过；MV3 合规 |

## 不建议现在做的事

- 不要直接把第三方脚本 `import()` 进 Vue 主应用。
- 不要在浏览器扩展中复制一套 Widget Runtime；New Tab 先复用网站。
- 不要在没有 Broker 的情况下先做“安装按钮”。
- 不要在没有实例身份/版本持久化的情况下先做“组件市场”。
- 不要一次性实现 P1-P7；每阶段必须有可验收的退出条件。

## P0-F 结论

- 当前最合理的下一步不是“做市场”，而是 **P1 统一 Contract**。
- P1 完成后，P2 Runtime 才能把生命周期从“组件自觉”变成“宿主负责”。
- P3 Broker 是安全分水岭；P4 Sandbox 是开放第三方组件的硬门槛。
- P5/P6 是开发者与市场层，必须建立在 P1-P4 之上。
- P7 的 New Tab 扩展可以独立先做，但只做跳转网站，不复制 Runtime。

**P0-F 状态：COMPLETE（规划交付，等待人工验收；不进入 P1）。**
