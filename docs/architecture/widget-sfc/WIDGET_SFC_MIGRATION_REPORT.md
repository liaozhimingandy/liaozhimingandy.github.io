# clock / todo 迁移与示例报告

## 1. 迁移策略

- 保留原始 `frontend/src/widgets/also-clock.ts` 与 `also-todo.ts`，不批量替换 12 个官方组件；
- 新增 `clock.widget` / `todo.widget` 作为 SFC 示例；
- SFC 示例使用独立 tag：
  - `also-clock` → `also-clock-sfc`
  - `also-todo` → `also-todo-sfc`
- 通过 `NavCard.widgetId` 显式接入现有 Host，不新增用户可见 `WidgetKind`；
- 原官方组件仍按 `also.clock` / `also.todo` 加载。

## 2. clock 对照

| 能力 | 原 `also-clock.ts` | `clock.widget` |
|---|---|---|
| 时间 | 时分秒 | 时分 + 秒 |
| 日期/星期 | 有 | 有 |
| 农历 | `lunarText` | `Intl.DateTimeFormat` 中国农历 |
| 月历 | 有 | 有（含月份标题） |
| 紧凑模式 | `config.compact` | `config.compact` |
| 主题变量 | `--widget-bg` / `--widget-fg` / `--widget-muted` | 同名变量优先，兼容 `--widget-text` / `--widget-background` fallback |
| 定时器 | `connectedCallback` 启动，`disconnectedCallback` 清理 | `onWidgetCreate` / `onWidgetActivate` 启动，`onWidgetDeactivate` / `onWidgetUnmount` / `onWidgetDestroy` 清理 |

说明：农历实现从项目 `lunarText` 换成浏览器 `Intl` 中国历，节假日/节气细节可能与原实现不同；SFC 版本是展示与契约迁移示例，不是像素级复制。

## 3. todo 对照

| 能力 | 原 `also-todo.ts` | `todo.widget` |
|---|---|---|
| 数据读取 | `widgetData(config).items` | `data.items` |
| 添加 | 输入 + 按钮/回车 | 输入 + 按钮/回车 |
| 切换完成 | checkbox `@change` | checkbox `@change` |
| 删除 | `removeItem` | `remove` |
| 剩余统计 | `remaining` | `computed.remaining` |
| 回写 | `emitWidgetUpdate` | `this.emitUpdate` |
| 指针事件隔离 | input/checkbox `pointerdown` stop | `stopPointer($event)` |
| 额外能力 | 无 | `hideCompleted` / 清除已完成 |

## 4. 验证

- `tests/widget-sfc.test.ts`：clock/todo 直接运行、生命周期、computed/methods、widget-update、data 注入。
- `tests/widget-sfc-host.integration.test.ts`：真实 `LitWidgetCell.vue` + Vue 挂载，验证 Registry/Host/Config/Data/Context/生命周期。
- `npm test`：273 项全部通过。
- `npm run typecheck` / `npm run build`：通过。

## 5. 未做

- 未批量迁移其余 10 个官方组件；
- 未在真实浏览器做视觉像素对比；
- 未接入组件市场/Studio 的 SFC 编辑与发布流程；
- 未实现第三方 Sandbox。
