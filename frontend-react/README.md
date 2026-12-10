# frontend-react

React 19 + MUI 9 + Material Design 3 版本的 alsoapp 前端，也是当前唯一的 Web 前端工程。

## 启动

```powershell
# 后端
cd ..\backend
$env:PYTHONPATH='src'
.\.venv\Scripts\python.exe dev_run.py

# React 前端
cd ..\frontend-react
npm install
npm run dev
```

打开 `http://localhost:5175/`。Vite 只监听 `localhost`，用 `127.0.0.1:5175` 会连接失败。

`/v1` 与 `/images` 代理到 `AP_DEV_API`，默认 `http://127.0.0.1:8003`。

## 脚本

| 命令 | 说明 |
|---|---|
| `npm run dev` | 开发服务器 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run build` | 类型检查 + 生产构建 |
| `npm run preview` | 预览生产构建 |

## 部署

GitHub Pages 与 Cloudflare Pages 都由 GitHub Actions 构建本目录：

- `deploy-github-pages.yml`、`deploy-cloudflare-pages.yml` 监听 `frontend-react/**`；
- 生产配置唯一来源是 `.env.production`，工作流不注入 `VITE_*`；
- 构建产物 `dist/` 会包含 `public/` 中的 `CNAME`、`favicon.svg` 与 `/static/**` 资源；
- 构建后复制 `dist/index.html` 为 `dist/404.html`，用于 BrowserRouter 深路径回退。

本地让 FastAPI 托管构建产物时，在 `frontend-react` 执行：

```powershell
npm run build
```

后端从 `frontend-react/dist` 读取 SPA 入口（`backend/src/app/core/config.py` 的 `DIST_DIR`）。

## 结构

- `src/theme`：M3 tokens、MUI Theme、Light/Dark Provider。
- `src/components`：跨页面公共组件。
- `src/core/services`：门户、后台、文章、组件、锦囊接口。
- `src/navigation`：导航画布/卡片/Dock 数据层。
- `src/pages`：业务页面；官网页面在 `src/pages/website`。
- `src/widget-sfc`：`.widget` 编译器与非 Vue 的 Lit 运行时。

迁移审计记录保留在 `../docs/`；Vue 原工程已移除，不再参与构建与部署。
