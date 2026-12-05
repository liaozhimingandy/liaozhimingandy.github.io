/**
 * 导航宿主提供给小组件的登录态只读适配器。
 *
 * 只暴露展示信息（sub/name/email/picture），不暴露 access token、
 * 主密码或任何可用于身份伪造的凭据。组件必须先在 manifest 声明 `auth`。
 */
import { displayUser, isAuthenticated } from '../services/auth/logto.ts'
import type { WidgetAuth } from './widget-contract.ts'

export const hostWidgetAuth: WidgetAuth = {
  async isAuthenticated(): Promise<boolean> {
    return isAuthenticated()
  },
  async getUser() {
    const user = await displayUser()
    if (!user) return null
    return {
      sub: user.sub,
      name: user.name,
      email: user.email,
      picture: user.picture,
    }
  },
}
