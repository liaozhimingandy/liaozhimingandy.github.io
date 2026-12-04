# Widget IR 可行性分析

> 结论先行：**当前不引入完整 Widget IR。**
> 现有 SFC Compiler 继续服务 Web/Electron/Tauri/浏览器扩展；只有确定开发 iOS/Android/Harmony 原生 UI Renderer 时，才引入最小 IR-lite。IR 不能解决业务逻辑、权限和沙箱问题，不能为了架构图引入。

## 1. 问题定义

跨平台需要解决四类不同问题：

1. **数据/协议**：Manifest、Config、Data、Event、Lifecycle 是否能共享；
2. **业务逻辑**：state/computed/methods 是否能共享；
3. **视图**：template 能否映射到不同 UI；
4. **能力**：Storage/HTTP/Location/Clipboard/Fullscreen/Router 是否有平台实现。

Widget IR 只能改善第 3 类（以及部分第 1 类的中间表示），不能自动解决第 2、4 类：

- `methods` 里仍然是任意 JavaScript；原生平台没有 JS 运行时就不能直接执行；
- `context.storage/http/...` 仍然要平台 Adapter；
- 权限、沙箱、CSP 仍然要平台 Host 处理。

因此“有 IR”不等于“跨平台完成”。

## 2. 两种方案

### 方案 A：现有 SFC Compiler 继续扩展多个编译后端

```text
.widget
  → parser
  → Vue AST
  → template.ts
      ├── Web backend → lit-html
      ├── iOS backend → SwiftUI/UIKit source
      ├── Android backend → Compose source
      └── Harmony backend → ArkUI source
  → runtime-specific component
```

特点：

- 不新增中间层；
- 复用现有 `template.ts` 的 AST 遍历思路；
- 各后端直接从 Vue AST 生成目标代码；
- 需要把模板语义（if/for/event/class/style）在每个后端重新实现。

### 方案 B：先编译成平台无关 Widget IR，再由 Backend 生成

```text
.widget
  → parser
  → template/script/config/style
  → Widget IR（可序列化）
      ├── Web Backend → lit-html
      ├── iOS Backend → SwiftUI/UIKit
      ├── Android Backend → Compose
      └── Harmony Backend → ArkUI
```

特点：

- 多一层中间表示；
- 各后端消费同一份 IR；
- 需要定义 IR schema、表达式语义、样式子集、版本和调试映射；
- IR 本身不执行，仍需 runtime/host。

## 3. 评估矩阵

| 维度 | A：多后端直接编译 | B：先 IR 再 Backend | 判断 |
| --- | --- | --- | --- |
| 实现成本 | Web 家族几乎为零；每个原生后端都要重复解析/语义实现 | 前期 schema/编译器/测试成本高；后端仍需实现 | A 在 Web 家族明显更低 |
| 维护成本 | 多个后端容易语义漂移；同一模板行为要改多处 | 语义集中，但 IR 版本/兼容/工具链成本高 | 少于 2 个原生后端时 A 更低 |
| 平台扩展能力 | 新平台加一个 backend | 新平台加一个 backend，但必须先支持 IR | 原生平台 ≥3 时 B 更有价值 |
| 业务逻辑复用 | 不变：script 仍是 JS | 不变：IR 不是业务逻辑运行时 | 两者都不能自动复用 DOM 逻辑 |
| 模板表达能力 | 可逐步支持，后端可拒绝不支持语法 | schema 必须提前定义，表达能力受限 | A 更适合渐进式；B 更容易过度设计 |
| 样式转换难度 | 每个 backend 各写 CSS→原生映射 | IR 可统一 token，但 CSS 子集仍需定义 | 两者都难；IR 不能自动解决 |
| 生命周期适配 | Host 各自适配 | Host 各自适配 | 无本质差异 |
| 调试能力 | 生成代码可直接看；多个后端格式不同 | IR 可快照/单测；多一层映射，source map 更复杂 | A 调试更直接；B 便于语义测试 |
| 运行时安全 | 不解决；仍需避免 `new Function` | 可生成闭包/受限表达式，但需额外设计 | 安全不能只靠 IR |
| 首次原生落地时间 | 第二个原生后端开始明显重复 | 首个原生后端最慢，后续加速 | 若只做一个原生平台，A 更快 |
| 架构风险 | 低（不增加抽象） | 高（IR 成为第二套规范） | 当前阶段倾向 A |

## 4. 关键约束：模板表达式不是“数据”

当前 `.widget` 模板表达式是 JavaScript：

```text
{{ time }}
v-if="!compact && showCalendar"
@click="toggle(item.id)"
:class="{ done: item.done }"
```

当前 Web 运行时用 `with (__ctx)` + `new Function` 执行这些表达式。原生 Renderer 面临三种选择：

1. **内嵌 JS 引擎**：iOS JavaScriptCore、Android QuickJS/V8、Harmony JS 引擎；可以把表达式执行掉，但引入 JS 引擎、桥接对象、内存和安全成本。
2. **受限表达式语言**：只允许路径、比较、布尔、简单函数调用；复杂 JS 在编译期拒绝。这样 IR 才能安全映射到原生。
3. **每个组件提供原生视图实现**：放弃模板跨端复用，不是真正的 SFC 跨平台。

因此，任何 IR 方案必须先定义“表达式子集”。如果继续允许任意 JS，IR 只是把 `new Function` 藏到另一个后端，原生仍然无法直接执行。

## 5. 推荐方案

### 5.1 当前阶段（Web 家族）

采用 **A+：保留现有 Compiler，增加 Renderer Backend 边界**，不引入序列化 IR。

具体含义：

- Web、Electron、Tauri、浏览器扩展继续共用同一个 Lit/Web Renderer；
- 只把 Host/能力适配成不同平台；
- 在 `template.ts` 内部预留“模板语义 → 目标代码”的 backend 接口，但暂时只实现 Web；
- 不新增 `WidgetIrDocument` 运行时类型，不引入 IR 序列化、版本管理。

这符合“不为架构图好看引入抽象”。

### 5.2 原生 Renderer 决策门

只有同时满足以下条件才启动 IR：

- 产品明确要求 iOS/Android/Harmony 的**原生 UI**，不是 WebView 嵌页；
- 至少两个原生平台进入实施排期；
- 已经接受模板表达式子集限制，或确定内嵌 JS 引擎方案；
- 样式只使用可映射的 token/子集，而不是完整 CSS；
- 有原生 Renderer 的测试与视觉回归预算。

如果只做一个原生平台，先做单平台 backend，不先造 IR。

### 5.3 最小 IR-lite（仅在决策门通过后）

只定义“可序列化、可测试、可版本化”的最小结构，不实现完整框架：

```ts
interface WidgetIrDocument {
  schemaVersion: 1
  manifest: WidgetManifest
  config: WidgetIrConfigSchema
  template: WidgetIrNode[]
  style: WidgetIrStyle
  script: WidgetIrScript
}

type WidgetIrNode =
  | { type: 'element'; tag: string; attrs: WidgetIrAttr[]; children: WidgetIrNode[] }
  | { type: 'text'; value: string }
  | { type: 'interpolation'; expression: WidgetIrExpression }
  | { type: 'if'; branches: Array<{ condition: WidgetIrExpression | null; children: WidgetIrNode[] }> }
  | { type: 'for'; source: WidgetIrExpression; item: string; index?: string; children: WidgetIrNode[] }

interface WidgetIrExpression {
  /** 受限表达式 AST，不是任意 JS 字符串。 */
  kind: 'path' | 'literal' | 'binary' | 'unary' | 'call'
  // ...
}
```

约束：

- **不把任意 JS 函数放进 IR**；`script` 仍是 JS 资产或独立的纯模型产物；
- `style` 只保留 CSS 原文 + 可映射 token/子集，不承诺完整 CSS；
- IR 需要 `sourceFile`/`sourceMap` 字段，保证错误可定位；
- IR 需要 schemaVersion 和兼容策略；
- 先只支持一个原生 backend，验证后再加第二个。

## 6. 最终建议

| 问题 | 结论 |
| --- | --- |
| 当前是否引入 IR | 否 |
| Web/Electron/Tauri/Extension | 复用现有 Compiler + Web Renderer，增加 Host/Adapter |
| 是否增加 backend 边界 | 可以，作为内部重构，不序列化 |
| 原生平台 | 先 WebView 验证；原生 Renderer 进入排期后再做 IR-lite |
| IR 的最大风险 | 模板表达式和样式无法真正平台无关；IR 不能替代业务/能力适配 |
| 推荐路线 | A+ 现在；B-lite 条件性启动 |

## 7. 不实施的边界

本轮不新增 IR 文件、不修改 Compiler、不定义 IR schema 的代码类型、不做原生 backend 原型。本文只提供决策依据与最小结构建议。
