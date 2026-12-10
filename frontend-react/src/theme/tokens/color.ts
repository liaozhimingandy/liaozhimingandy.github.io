/**
 * M3 语义颜色令牌。品牌主色固定为 #027aff，其余角色按 M3 层级配套。
 * 组件与页面只消费主题角色，不直接写十六进制色值。
 */
export interface ColorRoles {
  primary: string
  onPrimary: string
  primaryContainer: string
  onPrimaryContainer: string
  secondary: string
  onSecondary: string
  secondaryContainer: string
  onSecondaryContainer: string
  tertiary: string
  onTertiary: string
  tertiaryContainer: string
  onTertiaryContainer: string
  error: string
  onError: string
  errorContainer: string
  onErrorContainer: string
  surface: string
  onSurface: string
  surfaceVariant: string
  onSurfaceVariant: string
  surfaceContainerLowest: string
  surfaceContainerLow: string
  surfaceContainer: string
  surfaceContainerHigh: string
  surfaceContainerHighest: string
  outline: string
  outlineVariant: string
  inverseSurface: string
  inverseOnSurface: string
  success: string
  onSuccess: string
  warning: string
  onWarning: string
}

export const lightColors: ColorRoles = {
  primary: '#027aff',
  onPrimary: '#ffffff',
  primaryContainer: '#d9e9ff',
  onPrimaryContainer: '#001d36',
  secondary: '#50606e',
  onSecondary: '#ffffff',
  secondaryContainer: '#d9e9ff',
  onSecondaryContainer: '#001a3a',
  tertiary: '#63597c',
  onTertiary: '#ffffff',
  tertiaryContainer: '#e9ddff',
  onTertiaryContainer: '#1f1635',
  error: '#ba1a1a',
  onError: '#ffffff',
  errorContainer: '#ffdad6',
  onErrorContainer: '#410002',
  surface: '#f8fafd',
  onSurface: '#191c20',
  surfaceVariant: '#e0e3ea',
  onSurfaceVariant: '#42474e',
  surfaceContainerLowest: '#ffffff',
  surfaceContainerLow: '#f2f4f8',
  surfaceContainer: '#eceef4',
  surfaceContainerHigh: '#e6e9f0',
  surfaceContainerHighest: '#e0e3ea',
  outline: '#72777f',
  outlineVariant: '#c2c7cf',
  inverseSurface: '#2e3135',
  inverseOnSurface: '#eff0f4',
  success: '#006b57',
  onSuccess: '#ffffff',
  warning: '#8a5100',
  onWarning: '#ffffff',
}

export const darkColors: ColorRoles = {
  primary: '#027aff',
  onPrimary: '#ffffff',
  primaryContainer: '#003a66',
  onPrimaryContainer: '#d9e9ff',
  secondary: '#b7c9d9',
  onSecondary: '#22323f',
  secondaryContainer: '#003a66',
  onSecondaryContainer: '#d9e9ff',
  tertiary: '#cec0e8',
  onTertiary: '#342b49',
  tertiaryContainer: '#4b4162',
  onTertiaryContainer: '#e9ddff',
  error: '#ffb4ab',
  onError: '#690005',
  errorContainer: '#93000a',
  onErrorContainer: '#ffdad6',
  surface: '#101418',
  onSurface: '#e1e2e8',
  surfaceVariant: '#42474e',
  onSurfaceVariant: '#c2c7cf',
  surfaceContainerLowest: '#0b0e11',
  surfaceContainerLow: '#181c20',
  surfaceContainer: '#1c2024',
  surfaceContainerHigh: '#262a2f',
  surfaceContainerHighest: '#31353a',
  outline: '#8c9199',
  outlineVariant: '#42474e',
  inverseSurface: '#e1e2e8',
  inverseOnSurface: '#2e3135',
  success: '#7fdbc0',
  onSuccess: '#00382c',
  warning: '#ffb95c',
  onWarning: '#472a00',
}
