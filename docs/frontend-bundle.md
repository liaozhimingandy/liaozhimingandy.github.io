# 前端体积与按需加载约定

> 目标：首屏只下载“打开导航真的会用到”的代码。功能仍在，但不能为了偶尔打开一次的页面把整包塞进 `index.js`。

## 当前基线

最近一次 `npm run build:test`（同一份代码，gzip 前 / gzip 后）：

| 资源 | 优化前 | 现在 | 说明 |
|---|---:|---:|---|
| `assets/index-*.js` | 601 KB / 162 KB | **108 KB / 38 KB** | 入口只留 Vue、Router、Logto、页面壳 |
| `assets/index-*.css` | 300 KB / 42 KB | **55.1 KB / 10.7 KB** | TDesign 组件样式按 SFC 引入 + 19KB 全局设计令牌 |
| `assets/compiler-*.js` | 首屏静态引入 | **并入 WidgetStudioView，仅 Studio 路由加载** | 导航运行时只执行发布时的预编译函数体 |
| `assets/ai-prompt-*.js` | 在 Studio 路由内 | **10.8 KB，按需** | 点“复制 AI 提示词”时才加载 |
| `assets/community-runtime-*.js` | 在 NavHomeView 内 | **2.51 KB，按需** | 社区组件运行时装载器 |

`index.html` 初始只预加载入口、Vue runtime、Router 和入口 CSS；`compiler`、`WidgetStudioView`、文章、保险箱、后台管理等都在路由/交互时再取。

## 硬规则

1. **禁止从 `tdesign-vue-next` 包根导入组件或插件。**
   - 模板里的 `<t-button>` 等由 `unplugin-vue-components` 的 `TDesignResolver` 自动按 SFC 导入；
   - JS 中需要插件时深导入：`tdesign-vue-next/es/message`、`tdesign-vue-next/es/dialog`；
   - 新增 TDesign 组件不需要改 `main.ts`，构建时会自动生成 `src/components.d.ts`；
   - **例外：`main.ts` 必须静态引入 `tdesign-vue-next/es/style/index.css`。** 按需解析器只带单组件 CSS，不会带 `--td-bg-color-container` / `--td-mask-active` 等全局设计令牌；缺了它弹窗、抽屉会变成透明贴层。

2. **低频大模块必须动态 `import()`。**
   - SFC 编译器：只在 Widget Studio 路由内加载，导航运行时永不加载；
   - 社区组件运行时：仅在卡片 `community` 存在时加载；
   - AI 提示词：仅在点击复制时加载；
   - 后续新增“打开一次就好”的编辑器、导入导出、图表、Markdown 渲染等，一律先路由拆分或交互时 `import()`。

3. **AI 提示词走服务端缓存。**
   - 正文唯一来源：`backend/src/app/widgets/prompt_template.md`；
   - 后端进程启动时读入内存并计算 SHA-256（`/v1/widgets/prompt/`），每次只拼接当前 slug/tag/source；
   - 前端优先 POST 该接口，后端不可用时才动态加载本地 `ai-prompt` chunk 兜底；
   - 修改提示词只改模板文件，前端 raw 导入与文档同步使用同一份，不会漂移。

4. **首屏不加载只用于非首页路由的库。**
   - 打开新页面后，用浏览器 Network 面板确认没有把 `compiler`、`WidgetStudioView`、`AdminAppsView` 等提前拉下来。

## 每日壁纸策略

- 设置新增 `wallpaperAutoDaily`（默认 `true`）与 `bingWallpaperDate`（最近一次自动检查日期）。
- `wallpaperAutoDaily=true`：启动、回到前台、每 30 分钟检查一次日期；同一天只请求一次，跨天换 Bing 当日图。
- 用户一旦选择内置渐变、指定某天的 Bing 图或上传自定义壁纸，立即写入 `wallpaperAutoDaily=false`，此后自动任务不会覆盖。
- “恢复默认”会重新启用每日 Bing；设置面板开关关闭只停止自动，不改变当前图片。
- Bing 图由后端 `/v1/bing` 代理并做内存缓存；前端失败保留当前壁纸，不白屏。

## 自查命令

```powershell
cd frontend
npm run typecheck
npm test
npm run build:test
Get-ChildItem dist/assets -File | Sort-Object Length -Descending |
  Select-Object -First 12 Name,Length
Get-Content dist/index.html
```

判断标准：`dist/index.html` 里不应出现 `compiler`、`WidgetStudioView`、`ai-prompt`、`community-runtime` 的 modulepreload。
