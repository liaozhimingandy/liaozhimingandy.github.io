import type { ColorRoles } from './color'

/**
 * 把 M3 角色映射到 MUI 主题的 CSS 变量扩展。
 * 这样页面里的 sx 可以消费 var(--md-sys-color-*), 同时 MUI 组件仍走 palette。
 */
export function colorCssVars(c: ColorRoles): Record<string, string> {
  return {
    '--md-sys-color-primary': c.primary,
    '--md-sys-color-on-primary': c.onPrimary,
    '--md-sys-color-primary-container': c.primaryContainer,
    '--md-sys-color-on-primary-container': c.onPrimaryContainer,
    '--md-sys-color-secondary': c.secondary,
    '--md-sys-color-on-secondary': c.onSecondary,
    '--md-sys-color-secondary-container': c.secondaryContainer,
    '--md-sys-color-on-secondary-container': c.onSecondaryContainer,
    '--md-sys-color-tertiary': c.tertiary,
    '--md-sys-color-on-tertiary': c.onTertiary,
    '--md-sys-color-tertiary-container': c.tertiaryContainer,
    '--md-sys-color-on-tertiary-container': c.onTertiaryContainer,
    '--md-sys-color-error': c.error,
    '--md-sys-color-on-error': c.onError,
    '--md-sys-color-error-container': c.errorContainer,
    '--md-sys-color-on-error-container': c.onErrorContainer,
    '--md-sys-color-surface': c.surface,
    '--md-sys-color-on-surface': c.onSurface,
    '--md-sys-color-surface-variant': c.surfaceVariant,
    '--md-sys-color-on-surface-variant': c.onSurfaceVariant,
    '--md-sys-color-surface-container-lowest': c.surfaceContainerLowest,
    '--md-sys-color-surface-container-low': c.surfaceContainerLow,
    '--md-sys-color-surface-container': c.surfaceContainer,
    '--md-sys-color-surface-container-high': c.surfaceContainerHigh,
    '--md-sys-color-surface-container-highest': c.surfaceContainerHighest,
    '--md-sys-color-outline': c.outline,
    '--md-sys-color-outline-variant': c.outlineVariant,
    '--md-sys-color-inverse-surface': c.inverseSurface,
    '--md-sys-color-inverse-on-surface': c.inverseOnSurface,
    '--md-sys-color-success': c.success,
    '--md-sys-color-warning': c.warning,
  }
}
