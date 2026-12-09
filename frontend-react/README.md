# frontend-react

React 19 + MUI 9 + Material Design 3 版本的 alsoapp 前端。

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

## 结构

- `src/theme`：M3 tokens、MUI Theme、Light/Dark Provider。
- `src/components`：跨页面公共组件。
- `src/core/services`：门户、后台、文章、组件、锦囊接口。
- `src/navigation`：导航画布/卡片/Dock 数据层。
- `src/pages`：业务页面；官网页面在 `src/pages/website`。

迁移进度与已知限制见 `../docs/react-mui-migration-status.md`。
