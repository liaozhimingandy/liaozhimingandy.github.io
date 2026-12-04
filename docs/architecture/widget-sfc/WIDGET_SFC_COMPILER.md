# Widget SFC Compiler 设计

## 1. 处理流程

```text
.widget source
  ↓ parseWidgetSfc()             @vue/compiler-sfc.parse
  ↓ parseScriptBlock()           export default 对象提取 + new Function 语法校验
  ↓ parseJsonBlock(config)       JSON 解析 + default 提取
  ↓ compileTemplate()            @vue/compiler-core.baseParse → lit-html 代码
  ↓ parseJsonBlock(manifest)     JSON 解析
  ↓ buildWidgetManifest()        字段补全 + validateWidgetManifest
  ↓ 生成 JS 模块                  createWidgetComponent(script, meta)
  ↓ Vite / build:widgets         构建产物
```

不在浏览器运行时解析整份 `.widget`。

## 2. Parser

`parser.ts` 使用 `@vue/compiler-sfc` 的 `parse()`：

- 复用成熟解析器识别顶层区块，不自写正则切块；
- `template` / `script` 必填；
- `script` 只接受 `js`；`style` 只接受 `css`；
- `config` / `manifest` 进入 `customBlocks`；
- 未知区块、重复区块、空文件返回结构化 `WidgetSfcIssue`。

## 3. Script

`script.ts` 只提取：

```js
export default { ... }
```

校验点：

- 必须有 `export default`；
- `default` 必须是对象字面量；
- 用 `new Function('return (' + expression + ')')` 做语法预检，**不执行**用户代码。

第一版不支持 `export default defineComponent(...)`、TS 类型、import/export 其他成员。

## 4. Template

`template.ts` 把 `@vue/compiler-core` 的 AST 转成 lit-html 模板字符串：

- 静态 HTML 保留；
- 文本节点做 HTML 转义；
- `{{ }}` → `${__interp(...)}`；
- `v-if` / `v-else-if` / `v-else` → 条件表达式，未命中返回 `nothing`；
- `v-for` → `.map()` 嵌套 `__html` 模板；
- `@event` → 事件监听函数，内部用 `$event` 作为事件别名；
- `:class` → `__class()`；
- `:style` → `__style()`；
- `:attr` → 普通属性；`.prop` → Lit 属性绑定；
- 不支持的指令 throw `TemplateError`，编译器汇总为错误。

生成结果示例：

```js
with (__ctx) {
  return __html`<div class="clock ${__class(({ compact }))}">
    <span>${__interp(time)}</span>
  </div>`;
}
```

`compileWidgetSfc` 还会用 `new Function` 对生成的模板代码做一次语法校验，避免把模板错误留到运行时。

## 5. Config

`config.ts`：

- `JSON.parse` config；
- 提取每个配置项的 `default` 生成 `configDefaults`；
- 原对象写入 Manifest 的 `configSchema`；
- 配置项 `type` / `label` 第一版不做强校验。

## 6. Manifest

`manifest.ts`：

- 自动补 `tag` / `id` / `version` / `sdkVersion` / `publisherId` / `entry`；
- `<manifest>` 覆盖自动值；
- 调用 `validateWidgetManifest()`；
- 不修改 `WidgetManifest` 类型和现有 Contract。

## 7. 生成产物

生成模块结构：

```js
import { createWidgetComponent } from "../runtime/component.ts"

const __script = ({ ... })
const __template = "..."
const __style = "..."
const __configDefaults = { ... }
const __configSchema = { ... }
const __manifest = { ... }

const __Widget = createWidgetComponent(__script, {
  tag: "also-clock-sfc",
  manifest: __manifest,
  template: __template,
  style: __style,
  configDefaults: __configDefaults,
  configSchema: __configSchema,
  sourceFile: "clock.widget",
})

export default __Widget
```

生成文件顶部有 `@ts-nocheck`：它是构建产物，类型正确性由编译器源码和运行时测试保证，避免把 `.widget` 的 JS 对象方法按普通对象字面量做 TypeScript 推断。

## 8. 错误处理

所有错误是结构化 `WidgetSfcIssue`：

```ts
interface WidgetSfcIssue {
  message: string
  block: 'file' | 'template' | 'script' | 'style' | 'config' | 'manifest'
  line?: number
  column?: number
}
```

- Parser 错误带区块和行列；
- Template 不支持语法直接报错，不静默忽略；
- Script / JSON 错误带区块；
- Vite 插件把 issues 拼成可读消息并 `this.error()`；
- CLI `build:widgets` 打印区块和行列，非零退出。

## 9. 构建集成

### Vite 插件

`vite-plugin.ts`：

```ts
{
  name: 'also-widget-sfc',
  enforce: 'pre',
  async load(id) {
    if (!id.endsWith('.widget')) return null
    // 读源文件 → compileWidgetSfc → 返回 JS
  }
}
```

- 开发/构建阶段使用；
- 浏览器只执行生成代码；
- 生成代码的 `runtimeImport` 按 `.widget` 所在目录计算相对路径。

### 生成脚本

```bash
cd frontend
npm run build:widgets
```

`scripts/build-widget-sfc.mjs` 编译两个示例，输出 `*-sfc.ts`。测试逐字比对源文件编译结果与提交产物，防止不同步。

## 10. 已知限制

- 没有 source map；
- 没有完整 Vue 模板语法；
- 没有 TypeScript script；
- 没有 Sass/Less；
- 模板表达式通过 `with` + `new Function`，不是安全沙箱；
- 编译器不做依赖分析、代码分割或第三方包管理。
