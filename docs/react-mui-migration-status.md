# React + MUI 9 迁移状态

日期：2026-12-09  
分支：`main`  
迁移方式：独立 `frontend-react` 工程承接全量页面；Vue `frontend` 已于 2026-12-10 移除，不再参与构建与部署。

## 总体状态

| 项目 | 状态 |
|---|---|
| React 19 + Vite 8 基础工程 | COMPLETE |
| MUI 9 免费核心组件接入 | COMPLETE |
| M3 Design Tokens 与 Light/Dark Theme | COMPLETE |
| 门户 API、Logto、启动流程共享逻辑 | COMPLETE |
| 导航首页（画布、卡片、Dock、设置、备份） | COMPLETE || 应用中心、应用详情、应用欢迎页 | COMPLETE |
| 应用后台（应用/分类/首页推荐） | COMPLETE |
| 工具集、锦囊 SafeKeep | COMPLETE |
| AI 文章工作台、文章预览 | COMPLETE |
| Widget Studio（列表/编辑/版本/发布已有产物） | PARTIAL |
| 官网产品、Superset、WeDesk、在吗、隐私、条款、简历、登录、测试、404 | COMPLETE |
| 全量路由接入与按页拆包 | COMPLETE |
| ESLint 与自动化测试 | NOT_STARTED |

## 导航首页一比一功能对齐（2026-12-09）

以 Vue `frontend/src/navigation` 为源码基线重写，已恢复并对齐以下能力：

- 左侧分类栏：分类切换、30 图标新建分类、长按/右键编辑与删除、设置入口。
- 画布：居中时钟与日期/农历、四引擎搜索、天气 2x2、品牌色图标兜底、每页「添加标签」加号格。
- 桌面分页：按画布真实高度装入 `packGridPages`，超出自动分页，底部翻页条可切换。
- 卡片菜单：右键/长按编辑、复制、加入 Dock、删除；空白处菜单可新建文件夹、打开市场、换壁纸、切换编辑。
- 文件夹：点击打开弹层、拖入收纳、从弹层拖出回画布。
- 编辑态：右下角拖拽缩放卡片跨列/跨行。
- 组件市场：在线添加 / 手动添加 / 添加组件三页签，分类筛选、搜索、添加按钮。
- 设置：壁纸、主题、布局、时间日期、图标与 Dock、数据备份六个页签；Bing 每日自动壁纸与立即刷新。
- 移动端：分类切换条、底部 Dock、加号入口。

验证：`npm run typecheck`、`npm run build` 通过；`/v1/bing` 与 `localhost:5175` 均返回 200。

## 技术栈

- React `19.3.1`、React DOM `19.3.1`
- MUI `@mui/material` / `@mui/icons-material` `9.6.0`
- Emotion `11.14.0` / `11.14.1`
- React Router `7.18.7`
- Vite `8.3.8`、TypeScript `5.9.3`

未安装 MUI X Pro/Premium，也未混用其他完整 UI 库。

## 目录

```text
frontend-react/src/
  theme/
    tokens/        # color / typography / shape / spacing / motion / cssVars
    theme.ts       # MUI Theme、组件 overrides
    ThemeProvider.tsx
  components/      # AppShell、AppCard、WebsiteLayout、EmptyState、Skeleton、Feedback
  core/
    services/auth/logto.ts
    services/portal/{api,store,adminApi,articleApi,launchIntent,sourceTag}.ts
    services/safekeep/{types,crypto,storage,vault}.ts
    services/widgets.ts
  navigation/      # 画布/卡片/Dock 默认数据、存储、状态钩子
  pages/           # 门户、导航、后台、工具、文章、组件工作室
  pages/website/   # 官网与法务页面
  styles/global.css
```

## 页面清单

| 路由 | 页面 | 状态 |
|---|---|---|
| `/` | 导航首页 NavHome | COMPLETE |
| `/apps/` | 应用中心 | COMPLETE |
| `/apps-home/` | 应用欢迎页 | COMPLETE |
| `/apps/:code/` | 应用详情 | COMPLETE |
| `/admin/apps/` | 应用后台 | COMPLETE |
| `/tools-home/` | 工具集入口 | COMPLETE |
| `/safekeep/` | 锦囊本地密码库 | COMPLETE |
| `/article/studio/` | AI 文章工作台 | COMPLETE |
| `/article/preview/` | 文章预览 | COMPLETE |
| `/widget-studio/` | 组件工作室 | PARTIAL |
| `/products/` | 产品与工具 | COMPLETE |
| `/products/superset/` | Superset 介绍 | COMPLETE |
| `/wedesk/` | WeDesk 营销页 | COMPLETE |
| `/zaima/` | 在吗营销页 | COMPLETE |
| `/privacy/`、`/terms/` | 隐私政策、服务条款 | COMPLETE |
| `/resumes/:userId/` | 简历页 | COMPLETE |
| `/login/`、`/test/` | 登录演示、组件测试 | COMPLETE |
| `*` | 404 | COMPLETE |

## 已完成能力

- M3 语义色角色：primary / secondary / tertiary / error / surface container / outline。
- Light/Dark 切换，持久化到 `localStorage`，深色通过同一套角色替换。
- MUI 组件统一默认样式：Button、Card、Dialog、TextField、Tabs、Snackbar、Tooltip 等。
- 悬浮玻璃顶栏、透明玻璃侧栏与移动 Dock，使用 `backdrop-filter` + 半透明表面。
- 导航首页：多画布、响应式卡片网格、小/中/大 span、链接、天气、时钟、下班倒计时、备忘录、待办、文件夹、名言、AI、热搜、大时钟；Dock 添加/打开/排序；编辑模式拖拽排序、重命名/复制/删除；壁纸、蒙层、模糊、透明度、圆角、列数、间距、留白、图标大小、时钟偏移、Dock/时钟开关、搜索引擎、备份/恢复/清空。
- 导航数据与 Vue 版共用 `ap-nav-home:v1` 存储键，支持用户作用域、导入导出、自动锁定与明暗模式。
- 应用中心：真实后端目录、分类 Chip、全部/收藏/最近 Tabs、后端搜索、分组、加载骨架、空态；收藏切换与登录/退出。
- 启动流程：服务端 launch 校验、最近访问记录、登录意图、站内/站外打开方式、UTM 来源标记。
- 收藏/最近数据接入 `/v1/portal/me/*`，未登录显示对应空态。
- 应用后台：应用、分类、首页推荐三个 Tab；应用编辑、发布/下架、删除确认；分类新增、启停、删除。
- 锦囊：创建/恢复码确认/锁定/解锁、条目 CRUD、收藏、回收站、密码生成、健康评分、加密备份、导入、偏好、清空。
- 文章工作台：话题加载、来源筛选、搜索、触发生成、2.5s 轮询、人工审核、失败重试、多平台改写 Tabs、复制、预览。
- Widget Studio：组件列表、新建、详情、源码编辑、manifest、草稿版本、下载、删除；已有预编译产物的版本可发布。

## 本地运行

```powershell
# 后端（项目根目录）
cd backend
$env:PYTHONPATH='src'
.\.venv\Scripts\python.exe dev_run.py

# React 前端
cd frontend-react
npm install
npm run dev        # http://localhost:5175
```

Vite 将 `/v1` 与 `/images` 代理到 `http://127.0.0.1:8003`。本地 `.env.development` 使用 `VITE_LOGTO_DISABLED=1`，避免未备案回调域名阻断联调。开发服务只监听 `localhost`，请使用 `http://localhost:5175/`，`127.0.0.1:5175` 会连接失败。

## 验证结果

- `npm run typecheck`：通过。
- `npm run build`：通过，1168 个模块；主包 296.12 kB / gzip 93.05 kB，导航首页 68.39 kB / gzip 21.86 kB，锦囊 27.51 kB，其余页面 1.9–19.7 kB。
- 全路由浏览器巡检：15 个入口均可渲染，无 `Uncaught Error`；首页空白问题已修复（侧栏误用 `MenuItem` 导致 `MenuListContext is missing`）。
- 后端 `GET /v1/portal/categories` 返回 200。

## 已知风险与后续

- Widget Studio 新草稿的 SFC 预编译仍依赖 Vue `@vue/compiler-sfc` 工具链，React 端只能管理/发布已有 `has_compiled` 版本。
- 导航首页是可用精简复刻，尚未完整对齐 Vue 版社区组件动态加载、Lit 组件宿主、云端同步、图标库与拖拽缩放。
- 应用后台分类编辑仅支持启停/删除；文章预览没有独立历史列表；简历页目前只映射 `liaozhiming`。
- 尚未补 ESLint、Vitest/Playwright 与视觉回归。
- 迁移期双栈共存，React 站点替换 `frontend` 部署入口的时机待确认。
- Logto 生产回调白名单仍需按 React 站点路径配置后再验证完整登录链路。
