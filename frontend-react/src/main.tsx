import { lazy, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Box, CircularProgress } from '@mui/material'
import { AppThemeProvider } from '@/theme/ThemeProvider'
import { FeedbackProvider } from '@/components/FeedbackProvider'
import { initAuth } from '@/core/services/auth/logto'
import '@/styles/global.css'

const NavHomePage = lazy(() => import('@/pages/NavHomePage').then((m) => ({ default: m.NavHomePage })))
const AppsHomePage = lazy(() => import('@/pages/AppsHomePage').then((m) => ({ default: m.AppsHomePage })))
const AppsCenterPage = lazy(() => import('@/pages/AppsCenterPage').then((m) => ({ default: m.AppsCenterPage })))
const AppDetailPage = lazy(() => import('@/pages/AppDetailPage').then((m) => ({ default: m.AppDetailPage })))
const AdminAppsPage = lazy(() => import('@/pages/AdminAppsPage').then((m) => ({ default: m.AdminAppsPage })))
const ToolsHomePage = lazy(() => import('@/pages/ToolsHomePage').then((m) => ({ default: m.ToolsHomePage })))
const SafeKeepPage = lazy(() => import('@/pages/SafeKeepPage').then((m) => ({ default: m.SafeKeepPage })))
const ArticleStudioPage = lazy(() => import('@/pages/ArticleStudioPage').then((m) => ({ default: m.ArticleStudioPage })))
const ArticlePreviewPage = lazy(() => import('@/pages/ArticlePreviewPage').then((m) => ({ default: m.ArticlePreviewPage })))
const WidgetStudioPage = lazy(() => import('@/pages/WidgetStudioPage').then((m) => ({ default: m.WidgetStudioPage })))
const ProductPage = lazy(() => import('@/pages/website/ProductPage').then((m) => ({ default: m.ProductPage })))
const SupersetPage = lazy(() => import('@/pages/website/SupersetPage').then((m) => ({ default: m.SupersetPage })))
const WedeskPage = lazy(() => import('@/pages/website/WedeskPage').then((m) => ({ default: m.WedeskPage })))
const ZaimaPage = lazy(() => import('@/pages/website/ZaimaPage').then((m) => ({ default: m.ZaimaPage })))
const PrivacyPage = lazy(() => import('@/pages/website/LegalPages').then((m) => ({ default: m.PrivacyPage })))
const TermsPage = lazy(() => import('@/pages/website/LegalPages').then((m) => ({ default: m.TermsPage })))
const ResumePage = lazy(() => import('@/pages/website/MiscPages').then((m) => ({ default: m.ResumePage })))
const LoginPage = lazy(() => import('@/pages/website/MiscPages').then((m) => ({ default: m.LoginPage })))
const TestPage = lazy(() => import('@/pages/website/MiscPages').then((m) => ({ default: m.TestPage })))
const NotFoundPage = lazy(() => import('@/pages/website/MiscPages').then((m) => ({ default: m.NotFoundPage })))

const TITLES: Array<[RegExp, string]> = [
  [/^\/$/, '我的导航 · alsoapp'],
  [/^\/apps-home/, '应用中心 · alsoapp'],
  [/^\/apps\/[^/]+/, '应用详情 · alsoapp'],
  [/^\/apps/, '应用中心 · alsoapp'],
  [/^\/admin\/apps/, '应用后台 · alsoapp'],
  [/^\/tools-home/, '工具集 · alsoapp'],
  [/^\/safekeep/, '锦囊 · alsoapp'],
  [/^\/article\/studio/, 'AI 文章工作台 · alsoapp'],
  [/^\/article\/preview/, '文章预览 · alsoapp'],
  [/^\/widget-studio/, 'Widget Studio · alsoapp'],
  [/^\/products\/superset/, '可视化 · Superset'],
  [/^\/wedesk/, 'WeDesk 远程桌面'],
  [/^\/zaima/, '在吗 · 定时签到'],
  [/^\/products/, '产品与工具 · alsoapp'],
  [/^\/resumes/, '简历 · alsoapp'],
  [/^\/privacy/, '隐私政策 · alsoapp'],
  [/^\/terms/, '服务条款 · alsoapp'],
]

function PageFallback() {
  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
      <CircularProgress />
    </Box>
  )
}

function App() {
  const location = useLocation()

  useEffect(() => {
    void initAuth().catch(() => null)
  }, [])

  useEffect(() => {
    const matched = TITLES.find(([re]) => re.test(location.pathname))
    document.title = matched?.[1] ?? '页面未找到 · alsoapp'
    if (!location.pathname.endsWith('/') && location.pathname !== '/' && !location.pathname.includes('.')) {
      window.history.replaceState(window.history.state, '', `${location.pathname}/${location.search}${location.hash}`)
    }
  }, [location])

  return (
    <FeedbackProvider>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<NavHomePage />} />
          <Route path="/home/" element={<Navigate to="/" replace />} />
          <Route path="/nav/" element={<Navigate to="/" replace />} />

          <Route path="/apps-home/" element={<AppsHomePage />} />
          <Route path="/apps/" element={<AppsCenterPage />} />
          <Route path="/apps/:code/" element={<AppDetailPage />} />
          <Route path="/admin/apps/" element={<AdminAppsPage />} />
          <Route path="/products/" element={<ProductPage />} />
          <Route path="/products/superset/" element={<SupersetPage />} />
          <Route path="/wedesk/" element={<WedeskPage />} />
          <Route path="/zaima/" element={<ZaimaPage />} />
          <Route path="/resumes/:userId/" element={<ResumePage />} />

          <Route path="/tools-home/" element={<ToolsHomePage />} />
          <Route path="/safekeep/" element={<SafeKeepPage />} />
          <Route path="/tools/safekeep/" element={<Navigate to="/safekeep/" replace />} />
          <Route path="/article/studio/" element={<ArticleStudioPage />} />
          <Route path="/article/preview/" element={<ArticlePreviewPage />} />
          <Route path="/widget-studio/" element={<WidgetStudioPage />} />

          <Route path="/privacy/" element={<PrivacyPage />} />
          <Route path="/terms/" element={<TermsPage />} />
          <Route path="/test/" element={<TestPage />} />
          <Route path="/login/" element={<LoginPage />} />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </FeedbackProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <AppThemeProvider>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </AppThemeProvider>,
)
