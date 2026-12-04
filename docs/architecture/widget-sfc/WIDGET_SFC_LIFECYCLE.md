# Widget SFC 生命周期适配

## 1. 两套生命周期不能混为一谈

### Widget Contract 生命周期（Host 管理）

```ts
onWidgetCreate()
onWidgetMount()
onWidgetActivate()
onWidgetUpdate(changes)
onWidgetDeactivate()
onWidgetUnmount()
onWidgetDestroy()
```

负责：实例创建、页面挂载、激活、配置/数据/布局更新、停用、卸载、销毁。

### Lit 原生生命周期（Lit 管理）

```text
constructor
connectedCallback
属性更新（context/config）
render
updateComplete
disconnectedCallback
```

负责：DOM 连接、属性变化、渲染调度。SFC runtime **不把 Lit 的 connectedCallback 当作 Widget 生命周期**，避免组件重新连接 DOM 时重复执行初始化。

## 2. Host 当前真实调用顺序

对 `LitWidgetCell.vue` 的审计结论：

```text
1. Vue 挂载 Host
2. reload() 解析 Registry 并动态加载 Custom Element
3. ready = true
4. afterReady():
   onWidgetCreate
   onWidgetMount
   onWidgetActivate

5. data / config / layout / editing 变化：
   onWidgetUpdate({ reason, config })

6. reload / 页面卸载：
   onWidgetDeactivate
   onWidgetUnmount
   onWidgetDestroy
```

注意：

- `onWidgetCreate` 实际发生在元素已经挂载 DOM 之后；
- Host 用 `mountedLifecycleInstance` 防止同一实例重复执行 Create/Mount/Activate；
- `widget-update` 来源校验失败只警告，不触发更新；
- Host 捕获同步异常，并对返回 Promise 的钩子挂 `catch`；
- 没有完整状态机、重试、超时、资源管理器（P2）。

## 3. SFC runtime 的映射

`createWidgetComponent()` 返回的 `LitElement` 子类直接实现七个方法：

```ts
onWidgetCreate()  → script.onWidgetCreate()
onWidgetMount()   → script.onWidgetMount()
onWidgetActivate()→ script.onWidgetActivate()
onWidgetUpdate(changes) → script.onWidgetUpdate(changes)
onWidgetDeactivate()    → script.onWidgetDeactivate()
onWidgetUnmount()       → script.onWidgetUnmount()
onWidgetDestroy()       → script.onWidgetDestroy()
```

同步返回值和 Promise 原样返回给 Host，由 Host 统一捕获错误。

`render()` 是 Lit 渲染，不是 Widget 生命周期：

- state Proxy 变化 / context/config 属性变化触发；
- 每次重新求值 computed；
- 不调用任何 `onWidget*`。

`onWidgetDestroy()` 额外设置 `__destroyed = true`，之后 `render()` 返回 `nothing`。

## 4. 定时器与事件监听规则

SFC 作者需要自己管理资源；runtime 不自动推断。

推荐模式（`clock.widget` 实际采用）：

```js
state() {
  return { timer: null }
},
methods: {
  startTimer() {
    if (this.state.timer !== null) return
    this.state.timer = setInterval(() => this.tick(), 1000)
  },
  stopTimer() {
    if (this.state.timer === null) return
    clearInterval(this.state.timer)
    this.state.timer = null
  },
},
onWidgetCreate() { this.startTimer() },
onWidgetActivate() { this.startTimer() },
onWidgetDeactivate() { this.stopTimer() },
onWidgetUnmount() { this.stopTimer() },
onWidgetDestroy() { this.stopTimer() },
```

规则：

1. 每次启动前检查已有 timer，避免重复创建；
2. `DEACTIVATE` 暂停定时器/订阅；
3. `ACTIVATE` 恢复；
4. `UNMOUNT` / `DESTROY` 必须释放；
5. 事件监听在 `onWidgetDestroy` 中移除；
6. 异步钩子返回 Promise，Host 会 catch。

## 5. 示例验证

`tests/widget-sfc.test.ts` 的 Clock 用例验证：

- `onWidgetCreate` 后 timer 非空；
- 重复 `onWidgetActivate` 不新建 timer；
- `onWidgetDeactivate` 后 timer 为 null；
- 第二个实例的 timer 不受第一个影响；
- `onWidgetUnmount` / `onWidgetDestroy` 清理；
- 多实例 Shadow DOM 样式互不污染。

## 6. 尚未完成

- 完整 Runtime 状态机（P2）；
- 生命周期超时/重试/错误恢复；
- 资源管理器；
- 组件重新连接 DOM 的自动恢复策略；
- 权限执行与 Capability Broker（P3）。
