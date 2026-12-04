# Widget SFC 测试报告

- 执行日期：2026-12-03
- 环境：Windows / Node 22.23.2 / happy-dom 21.0.4
- 结论：**PASS**（本轮 SFC 范围完成；完整 Runtime 状态机仍为 P2，不在本轮验收范围）

## 1. 测试结果

```text
npm test
tests 273
pass 273
fail 0
```

其中：

- P1 原有测试：263 项；
- Widget SFC 单元/运行时测试：8 项；
- SFC + 现有 Host 集成测试：2 项。

```text
npm run typecheck
exit 0

npm run build
exit 0
```

构建产物包含：

- `dist/assets/clock-sfc-*.js`
- `dist/assets/todo-sfc-*.js`

## 2. Parser / Template / Compiler 测试

文件：`frontend/tests/widget-sfc.test.ts`

覆盖：

1. 正常解析 template/script/config/style/manifest；
2. 缺少 template / script、重复 template/config、非法 script、空文件、未知区块；
3. 文本插值、`v-if/v-else`、`v-for`、`:class`、`@click`、动态运行；
4. clock/todo 源文件编译无错误；
5. 生成代码与提交产物逐字一致（防手改生成文件）；
6. Vite 插件 `.widget` load 钩子。

## 3. Script / 运行时测试

Clock：

- `onWidgetCreate` 后定时器启动；
- 重复 `onWidgetActivate` 不重复创建定时器；
- `onWidgetDeactivate` 清理；
- 第二个实例不受影响；
- `onWidgetUnmount` / `onWidgetDestroy` 清理；
- Shadow DOM 样式存在，宿主 document 无组件样式，多实例样式互不污染。

Todo：

- state 响应式（输入 → 添加）；
- computed（`remaining` / `doneCount` / `visibleItems`）；
- methods（`add` / `toggle` / `remove` / `clearDone`）；
- `widget-update` 事件数据；
- data 重新注入后 state 同步；
- 复选框切换完成状态。

## 4. Host / Registry 集成测试

文件：`frontend/tests/widget-sfc-host.integration.test.ts`

使用与 P1 相同的方式：

- `@vue/compiler-sfc` 编译真实 `LitWidgetCell.vue`；
- Vue `createApp` 真实挂载；
- happy-dom 提供 DOM；
- 动态加载 SFC 编译产物。

覆盖：

1. `NavCard` 显式 `widgetId: 'also.clock-sfc'`；
2. Host 解析 `Registry` 并创建 `also-clock-sfc`；
3. Host 注入 Config/Data/Context；
4. Host 调用 Create/Mount/Activate，时钟运行；
5. Vue 卸载触发 Deactivate/Unmount/Destroy，定时器清理；
6. Todo 在真实 Host 中修改数据，`widget-update` 经 Host 来源校验和 patch 后回传 `update-data`。

## 5. Registry 测试

- `OFFICIAL_WIDGET_COUNT` 仍为 12；
- `validateWidgetRegistry()` 无错误；
- `resolveWidgetResult('clock-sfc', '1.0.0')` 命中 `also.clock-sfc` / `also-clock-sfc`；
- `loadWidget()` 能加载 SFC 编译产物并确认 Custom Element 已注册；
- `also.todo-sfc` 同样可解析。

## 6. 未覆盖/未验证

- 未在真实浏览器（Chrome/Edge）中做视觉回归；
- 未接入组件市场 UI；
- 未验证第三方不可信代码隔离（当前不具备）；
- 未实现完整 Runtime 状态机（P2）；
- 未做性能基准、source map 调试和生产监控。

## 7. 证据命令

```bash
cd frontend
npm run build:widgets
npm test
npm run typecheck
npm run build
```
