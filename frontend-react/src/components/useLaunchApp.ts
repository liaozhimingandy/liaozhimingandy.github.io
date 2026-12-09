import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { checkLaunch, PortalApiError, recordVisit, type PortalApp } from '@/core/services/portal/api'
import { isAuthenticated, signIn } from '@/core/services/auth/logto'
import { markLaunchIntent } from '@/core/services/portal/launchIntent'
import { withSourceTag } from '@/core/services/portal/sourceTag'
import { touchRecent } from '@/core/services/portal/store'
import { useToast } from '@/components/FeedbackProvider'

/** 统一启动流程：服务端校验 → 记录最近访问 → 按 open_mode 打开。 */
export function useLaunchApp(): (app: PortalApp) => Promise<void> {
  const navigate = useNavigate()
  const toast = useToast()

  return useCallback(
    async (app: PortalApp) => {
      let result
      try {
        result = await checkLaunch(app.code)
      } catch (e) {
        toast.show(e instanceof PortalApiError ? e.message : '启动检查失败，请稍后重试', 'error')
        return
      }

      if (!result.allowed) {
        if (result.reason === 'LOGIN_REQUIRED' && !(await isAuthenticated().catch(() => false))) {
          markLaunchIntent(app.code)
          try {
            await signIn()
          } catch {
            toast.show('登录跳转失败，请重试', 'warning')
          }
          return
        }
        toast.show(result.message || '当前无法访问该应用', 'warning')
        return
      }

      try {
        await recordVisit(result.app.id)
      } catch {
        /* 访问记录不影响打开 */
      }
      touchRecent(result.app)

      const url = result.url
      if (!url) {
        toast.show('该应用尚未开放访问', 'warning')
        return
      }
      const internal = url.startsWith('/')
      const target = internal ? url : withSourceTag(url)
      if (result.open_mode === 'same_tab') {
        if (internal) navigate(target)
        else window.location.assign(target)
      } else {
        window.open(target, '_blank', 'noopener,noreferrer')
      }
    },
    [navigate, toast],
  )
}
