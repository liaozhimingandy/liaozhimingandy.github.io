# WIDGET P0：审计最终汇总

- 审计日期：2026-12-03
- 基线：`main@8206db0` + 当前未提交工作树
- 性质：只读审计；六份专项审计文档已交付；未修改业务代码、Schema、正式数据或部署配置；未进入 P1
- 状态：**P0 = COMPLETE（审计交付，等待人工验收）**

> **2026-12-03 后续更新：** P1 统一 Widget Contract 已按用户授权实施并完成代码/测试/文档交付；P1 状态见 `WIDGET_P0_ROADMAP.md` 顶部及 `WIDGET_P1_*` 四份文档。本汇总保留 P0 时点的审计结论，不代表 P1 未实施。

## 1. 当前 Widget 架构实际成熟度

当前是 **“官方内置组件 + 本地静态 Registry + Vue 单宿主”的 MVP**，不是开放式 Widget Platform。

| 维度 | 成熟度 | 判断 |
| --- | --- | --- |
| 12 个官方组件运行 | 高（约 80%） | 注册、加载、渲染、数据回写、本地保存、云同步主链路成立 |
| 版本闭环 | 低（约 40%） | 有 Registry 选择逻辑，但 `widgetVersion` 新建/归一化丢失 |
| 生命周期 | 中（约 70%，安全生命周期约 20%） | 清理依赖组件自觉；无统一 unmount/dispose |
| 第三方发布 | 中（约 50%） | 有包/版本/公开目录；无审核/签名/安装 |
| 第三方运行 | 无（0%） | 无 iframe Origin、postMessage、Broker、动态注册 |
| 多端复用 | 低（约 20%） | 只有 Context/JSBridge 接口，没有真实壳 |
| 浏览器扩展 | 无（0%） | 仓库无扩展工程 |

## 2. 三个核心文件的评价

| 文件 | 评价 | 关键结论 |
| --- | --- | --- |
| `sdk.ts` | **PARTIAL** | 薄封装够官方用；Manifest 不足、更新无实例身份、`defineWidget` 无版本替换、`widgetData` 类型断言不安全；重导出 `createContext`，SDK/Runtime 未分离 |
| `widget-context.ts` | **PARTIAL** | 能力接口齐全，但 HTTP 任意 URL 且无白名单/大小/频率限制；权限/授权缺失；定位/剪贴板/全屏跨端不一致；原生存储失败静默降级；JSBridge 无按实例取消，Electron/Tauri 绕过超时 |
| `registry.ts` | **PARTIAL** | 版本选择函数（精确/降级/占位）可用；但只覆盖 12 个内置组件，静态 `import()`，无动态注册、无 tag 唯一强制、无加载缓存/错误分级；不能直接充当第三方市场注册表 |

## 3. Widget 生命周期闭环完成度

- **主链路：成立。** 打开页面 → 读配置 → Registry → 动态加载 → 注册 → Context → 注入 → 渲染 → 更新 → 本地保存 → 云同步。
- **闭环缺口：**
  - 无统一 mount/unmount；卸载只 `generation += 1`，Context 不 dispose。
  - 官方组件清理不统一；`also-numcn` 的 `copyTimer` 无 `disconnectedCallback`。
  - `widget-update` 无 `cardId`，宿主不校验来源；嵌套/第三方可污染其他卡片。
  - `widgetVersion` 在 `addWidgetCard` 未写入、`normalizeCard` 不保留，版本降级实际不闭环。
  - 页面刷新恢复 `data`，不恢复版本；云同步会丢弃未知 kind。
- **整体闭环完成度约 72%；可开放第三方所需的安全生命周期闭环约 20%。**

## 4. 是否适合开放第三方组件

**不适合（当前）。**

必须先解决 5 个 P0：

1. 独立 iframe + 独立 Origin + postMessage，禁止第三方直接进入主应用 JS 环境。
2. Capability Broker + 权限/授权/审计 + HTTP allowlist/大小/频率限制。
3. 动态安装/注册/卸载 + 未知 kind 持久化，取消 12 个硬编码 tag 白名单。
4. 更新事件实例身份与来源校验。
5. 发布审核/签名/客户端 hash 校验/回滚下架。

## 5. 是否适合扩展为浏览器扩展

**适合“New Tab 跳转网站”的轻量扩展；不适合在扩展内重建 Widget Runtime。**

- 现有网站已是完整宿主。
- Manifest V3 限制远程代码执行；远程安装脚本不能直接在扩展页面执行。
- 若只是接管 New Tab，应 `chrome_url_overrides.newtab` 指向跳转页，打开 `go.openaim.cn`，复用现有网站。
- 只有在需要离线/本地组件时，才考虑扩展内置包 + 受限 sandbox。

## 6. 是否适合未来 App 复用

**有潜力，但当前只是接口雏形。**

- 可直接复用：Lit Web Components、`WidgetCardConfig`/`WidgetUpdateDetail` 类型、Context 接口形状。
- 需要 Adapter：Storage/HTTP/Location/Clipboard/Fullscreen/Router。
- 必须重新实现：iOS/Android/Harmony/Electron/Tauri 壳、桥、原生权限、离线包、移动 UI。
- Lit 适合作为 Web UI 统一层；**不能替代 JS 沙箱**。

## 7. 最重要的 5 个技术风险

1. **R-P0-01 第三方无 JS 安全沙箱**：Shadow DOM 只隔离 DOM/CSS，不隔离 `window`/token/localStorage。
2. **R-P0-02 无 Capability Broker / 权限模型**：Context 直接暴露能力；HTTP 任意 URL。
3. **R-P0-03 运行时只认 12 个硬编码 tag，未知 kind 被丢弃**：第三方无法安装/渲染/同步。
4. **R-P0-04 `widget-update` 无实例身份/来源校验**：可跨实例/嵌套污染。
5. **R-P0-05 发布无审核/签名/客户端完整性校验**：供应链风险。

## 8. 推荐的最小实施顺序

```text
P1 统一 Widget Contract
  → P2 Widget Runtime
  → P3 Capability Broker
  → P4 第三方 Sandbox + 安装/执行
  → P5 Developer SDK / Studio
  → P6 审核与发布体系
  → P7 多端适配
```

- **P1 先做身份/Manifest/数据/生命周期契约**，不要先做市场。
- **P2 把生命周期从“组件自觉”变成“宿主负责”**。
- **P3 是安全分水岭；P4 是开放第三方硬门槛。**
- P5/P6 可与 P4 后半并行，但不得早于 P3。
- P7 的 New Tab 扩展可独立先行，但只跳转网站，不复制 Runtime。

## 9. 本轮发现的既有测试失败

| 检查 | 结果 |
| --- | --- |
| 前端 `npm test` | **250/250 通过** |
| 前端 `npm run typecheck` | **通过** |
| 前端 `npm run build` | **通过**（4.40s；仅有 >500KB chunk 警告） |
| 后端 Widget API `tests.test_widgets` | **2/2 通过** |
| 后端既有 `tests.test_decoupling` | **20 通过，1 失败**：`test_langgraph_json_points_to_safe_factory` 期望 `dependencies=["../graph"]`，实际 `["./agent"]`；`backend/langgraph/aegra.json` 与本 Widget 审计无关 |

**说明：** 前端 250 个测试以源码字符串/结构断言为主，没有真实挂载 Vue + Lit 的运行时集成测试；后端 2 个测试只覆盖发布 API。测试通过不等于生命周期已验证。

## 10. 下一阶段建议及进入条件

### 建议下一阶段：P1 统一 Widget Contract

**进入条件：**

1. 本 P0 六份文档经人工验收。
2. 明确接受 P0/P1 风险登记，不把审计发现视为已修复。
3. 明确“先官方统一，后第三方开放”。
4. 先补运行时集成测试基线（Vue + Lit 挂载），否则 P1 无法验收。

**P1 退出条件：**

- `widgetVersion` 端到端持久化/云同步一致。
- `WidgetUpdateDetail` 带实例身份并被宿主校验。
- Manifest v1 字段完整（publisher/sdkVersion/entry/configSchema/dataSchema/integrity 等）。
- 12 个官方组件统一生命周期契约，卸载无残留。
- 多实例 Storage/事件隔离有测试证明。

### 明确禁止

- 不进入 P1 之前不得修改业务代码、Schema、正式数据或部署配置。
- 不启动/停止/重启生产服务。
- 不把 Studio 预览 iframe 的隔离能力误认为运行时隔离。
- 不在浏览器扩展内复制一套 Runtime。

## 11. 架构路线图/能力矩阵更新建议

仓库当前未发现独立的“统一架构路线图/能力矩阵”文档；仅有 `docs/widget-sdk.md` 设计规范。建议后续（获得授权后）将本 P0 的 Contract/Manifest/权限/生命周期结论回写到统一架构文档，并明确区分“设计规范”和“已实现代码”。**本轮未修改 `docs/widget-sdk.md` 或任何现有文档。**

## 12. 交付物

- `WIDGET_P0_A_CURRENT_ARCHITECTURE_AUDIT.md`
- `WIDGET_P0_B_CORE_FILES_AUDIT.md`
- `WIDGET_P0_C_LIFECYCLE_AUDIT.md`
- `WIDGET_P0_D_PLATFORM_GAP_ANALYSIS.md`
- `WIDGET_P0_RISK_REGISTER.md`
- `WIDGET_P0_ROADMAP.md`
- 本汇总：`WIDGET_P0_FINAL_SUMMARY.md`

**P0 = COMPLETE（审计交付，等待人工验收）。未经明确授权，不进入 P1，不自动实施任何修复。**
