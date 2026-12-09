/** 动效令牌：常规过渡与强调过渡；减少动态偏好由全局 CSS 兜底。 */
export const motion = {
  standard: '220ms cubic-bezier(0.2, 0, 0, 1)',
  emphasized: '320ms cubic-bezier(0.05, 0.7, 0.1, 1)',
  emphasizedDecel: '420ms cubic-bezier(0.05, 0.7, 0.1, 1)',
  spring: '360ms cubic-bezier(0.34, 1.56, 0.64, 1)',
}
