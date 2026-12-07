# 仓库审计与重构记录（2026-12）

> 范围：`frontend/`、`backend/`、`.github/workflows/`、根级 npm 清单。
> 目标：先修“会真实坏掉”的问题，再处理可维护性与存储风险；不做大规模目录搬迁。

## 1. 当前基线

| 指标 | 数值 |
| --- | --- |
| 前端 + 后端源码 | 227 个文件 / 39,405 行（不含测试与脚本） |
| 前端单测 | 293 / 293 通过 |
| 前端类型检查 | `vue-tsc --noEmit` 通过 |
| 前端生产构建 | 通过；最大 chunk `WidgetStudioView` 675.6 KB（gzip 213.6 KB） |
| 后端单测 | 248 个，247 通过 / 1 跳过；**0 失败** |

最大文件仍是后续拆分候选：

- `frontend/src/views/ArticleStudioView.vue`：1,636 行
- `frontend/src/navigation/views/NavHomeView.vue`：1,289 行
- `frontend/src/views/WidgetStudioView.vue`：1,001 行
- `frontend/src/navigation/components/MarketPanel.vue`：907 行
- `backend/src/app/article/service.py`：878 行

## 2. 本轮已修复

### 2.1 删除已下线的“数据变动记录”，消除 localStorage 配额炸弹

设置界面早已移除“数据变动记录”，但 `useNavigation` 仍在每次落盘时：

- `JSON.stringify` 整个状态；
- 保留 20 份完整快照到 `nav_change_history`；
- 快照包含 `settings.customWallpaper`（上传壁纸经压缩后仍可能数百 KB）。

20 份全量快照叠加自定义壁纸，足以占满 5 MB 级 localStorage，最终反过来导致主状态保存失败。该功能没有 UI 消费方，属于死代码。

处理：删除 `HistoryEntry`、`HISTORY_KEY`、`changeHistory`、`restoreHistory`、`pushHistory` 及对应导出；测试改为守护“历史快照代码不再出现”。

文件：`frontend/src/navigation/useNavigation.ts`、`frontend/tests/nav-layout.test.ts`

### 2.2 统一 Aegra 容器布局，修复后端既有失败测试

实际部署布局已改为：

```
/app/agent/article/...
/app/aegra.json   dependencies: ["./agent"]
```

但 Dockerfile 的 `PYTHONPATH`、注释、README、图入口 docstring 和测试仍指向旧 `/app/graph`。这是后端 248 个测试中唯一失败项的根因。

处理：全部同步到 `agent` 布局，并给测试增加 `PYTHONPATH=/app/agent`、禁止 `/app/graph` 残留的守卫断言。

文件：`backend/langgraph/Dockerfile.aegra`、`README.md`、`article_graph.py`、`backend/tests/test_decoupling.py`

### 2.3 重写失效的 tag 发布工作流

旧 `publish-release.yaml` 在仓库根执行 `npm ci` / `npm run build`，但根 `package.json` 没有 `build` 脚本；Node 20 也低于前端 `engines >=22.12.0`，且使用已废弃的 `actions/create-release@v1`、`upload-release-asset@v1` 和 `::set-output`。

处理：改为 `frontend` 工作目录、Node 22、官方 `softprops/action-gh-release@v2`，并保留 `404.html` 与构建产物归档。

文件：`.github/workflows/publish-release.yaml`

### 2.4 删除根级冗余 npm 清单

根级 `package.json` / `package-lock.json` 只声明 `markdown-it`，没有任何脚本，代码库中也没有消费方；删除后仓库只保留 `frontend/` 一套 npm 清单，避免“根目录 `npm ci` 成功、构建失败”的误导。

文件：`package.json`、`package-lock.json`（已删除）

### 2.5 增加 CI 质量门禁

新增 `CI` 工作流，仅在 `frontend/**`、`backend/**` 或工作流自身变更时触发：

- 前端：`npm ci` → `npm test` → `npm run typecheck` → `npm run build`
- 后端：Python 3.14 + `uv sync --frozen` → `unittest discover`

文件：`.github/workflows/ci.yml`

## 3. 已验证

在本地执行了与 CI 等价的关键命令：

```powershell
cd frontend
npm test          # 293 pass
npm run typecheck # pass
npm run build     # pass

cd ..\backend
$env:PYTHONPATH=(Resolve-Path 'src').Path
.\.venv\Scripts\python.exe -m unittest discover -s tests -q
# Ran 248 tests, OK (skipped=1)
```

发布工作流与 CI 的 YAML 尚未在 GitHub 上实跑；首次推 tag / 开 PR 时需要看一次 Actions 结果。

## 4. 仍建议后续处理

### P1：`WidgetStudioView` 仍超出 500 KB 警告线

`WidgetStudioView` chunk 为 675.6 KB，主要因为：

- `import { compileWidgetSfc } from '@/widget-sfc/compiler.ts'` 是静态导入；
- 页面 `onMounted` 会立即 `runPreview()`，所以即使把编译器改成动态 `import()`，首次进入 Studio 仍会马上拉取。

可选方案：把“首次自动预览”改为用户点击后再编译，或把编译器/预览拆成 Studio 内的独立异步 chunk。这样编辑器和组件列表先出来，编译器后到。属于产品交互取舍，本轮未改。

### P1：大文件拆分

优先拆 `ArticleStudioView`（1,636 行）与 `NavHomeView`（1,289 行），按“状态编排 / 列表渲染 / 弹窗与工具条”拆成 composable + 子组件。拆分前先补行为测试，避免继续用源码字符串断言锁实现。

### P2：前端测试偏“源码正则”

293 个测试里有大量 `read(...)` + `assert.match`，能防回归，但不能证明运行时行为。建议：

- 新功能优先用真实挂载测试（现有 Widget Host / Lit 测试已具备基础）；
- 增量引入 ESLint + Prettier（先只覆盖 `frontend/src/navigation`、`widget-sfc`，不要一次性全仓格式化）；
- 把纯展示组件与状态逻辑分离，降低后续测试成本。

### P2：安全与依赖

本轮未发现硬编码密钥、私钥或已提交的 `.env`；`backend/src/app/favicon.py` 已有域名校验、DNS 私网拦截、禁重定向、图片魔数、体积上限和并发锁，可作为 SSRF 防护基线。后续建议加依赖漏洞扫描（前端 `npm audit`、后端 `pip-audit`/`uv` 等价检查），并定期复核 `langgraph` / `aegra` 版本锁定。

## 5. 结论

本轮没有做“为了好看”的目录大搬迁，而是修了三个会真实造成故障的点：localStorage 被历史快照撑爆、Aegra 部署路径漂移、tag 发布链路必然失败；同时补上了 CI 门禁。当前前后端测试与构建均通过，可以作为继续拆分大文件的安全基线。
