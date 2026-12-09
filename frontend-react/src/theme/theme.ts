import { createTheme, type Theme } from '@mui/material/styles'
import { lightColors, darkColors, type ColorRoles } from './tokens/color'
import { typography, fontMono } from './tokens/typography'
import { shape } from './tokens/shape'
import { spacing } from './tokens/spacing'
import { motion } from './tokens/motion'

const elevation = [
  'none',
  '0 1px 2px rgba(15,23,42,.10), 0 1px 3px rgba(15,23,42,.06)',
  '0 3px 8px rgba(15,23,42,.12), 0 1px 3px rgba(15,23,42,.08)',
  '0 12px 32px rgba(15,23,42,.18), 0 2px 6px rgba(15,23,42,.08)',
  '0 16px 40px rgba(15,23,42,.20), 0 3px 8px rgba(15,23,42,.08)',
]

function shadows(): string[] {
  const out = Array.from({ length: 25 }, (_, i) =>
    i === 0 ? 'none' : i <= 4 ? elevation[i]! : elevation[4]!,
  )
  return out
}

function paletteFrom(c: ColorRoles) {
  return {
    primary: { main: c.primary, contrastText: c.onPrimary, light: c.primaryContainer },
    secondary: { main: c.secondary, contrastText: c.onSecondary },
    error: { main: c.error, contrastText: c.onError },
    success: { main: c.success, contrastText: c.onSuccess },
    warning: { main: c.warning, contrastText: c.onWarning },
    info: { main: c.secondary },
    background: { default: c.surface, paper: c.surfaceContainerLowest },
    text: { primary: c.onSurface, secondary: c.onSurfaceVariant },
    divider: c.outlineVariant,
    action: {
      hover: c.primaryContainer,
      selected: c.primaryContainer,
      disabled: c.onSurfaceVariant,
      disabledBackground: c.surfaceContainer,
      focus: c.primaryContainer,
    },
  }
}

export function createAppTheme(mode: 'light' | 'dark'): Theme {
  const c = mode === 'light' ? lightColors : darkColors
  return createTheme({
    palette: paletteFrom(c),
    shape: { borderRadius: shape.medium },
    spacing,
    shadows: shadows() as Theme['shadows'],
    typography: {
      ...typography,
      fontFamily: typography.fontFamily,
    },
    transitions: {
      easing: {
        easeInOut: 'cubic-bezier(0.2, 0, 0, 1)',
        easeOut: 'cubic-bezier(0, 0, 0, 1)',
        easeIn: 'cubic-bezier(0.3, 0, 1, 1)',
        sharp: 'cubic-bezier(0.4, 0, 0.6, 1)',
      },
      duration: { shortest: 120, shorter: 180, short: 220, standard: 260, complex: 320 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          ':root': {
            '--md-sys-motion-standard': motion.standard,
            '--md-sys-motion-emphasized': motion.emphasized,
            '--md-sys-shape-corner-extra-small': `${shape.extraSmall}px`,
            '--md-sys-shape-corner-small': `${shape.small}px`,
            '--md-sys-shape-corner-medium': `${shape.medium}px`,
            '--md-sys-shape-corner-large': `${shape.large}px`,
            '--md-sys-shape-corner-extra-large': `${shape.extraLarge}px`,
            '--md-sys-shape-corner-full': `${shape.full}px`,
            '--md-sys-elevation-1': elevation[1],
            '--md-sys-elevation-2': elevation[2],
            '--md-sys-elevation-3': elevation[3],
            // 颜色角色由 MUI cssVariables 输出；这里补齐未映射的 success/warning on 色。
            '--md-sys-color-on-success': c.onSuccess,
            '--md-sys-color-on-warning': c.onWarning,
          },
          'html, body, #root': { minHeight: '100%' },
          body: {
            margin: 0,
            WebkitFontSmoothing: 'antialiased',
            textRendering: 'optimizeLegibility',
          },
          '*': { boxSizing: 'border-box' },
          '::selection': { background: c.primaryContainer, color: c.onPrimaryContainer },
          code: { fontFamily: fontMono },
          '@media (prefers-reduced-motion: reduce)': {
            '*, *::before, *::after': {
              animationDuration: '1ms !important',
              animationIterationCount: '1 !important',
              transitionDuration: '1ms !important',
              scrollBehavior: 'auto !important',
            },
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            minHeight: 40,
            borderRadius: shape.full,
            paddingInline: 20,
            transition: `background-color ${motion.standard}, box-shadow ${motion.standard}, transform ${motion.standard}`,
            '&:active': { transform: 'scale(0.98)' },
          },
          sizeSmall: { minHeight: 36, paddingInline: 16 },
          sizeLarge: { minHeight: 48, paddingInline: 28 },
          outlined: { borderColor: c.outlineVariant },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: shape.medium,
            transition: `background-color ${motion.standard}, transform ${motion.standard}`,
            '&:active': { transform: 'scale(0.94)' },
          },
        },
      },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            borderRadius: shape.large + 4,
            backgroundImage: 'none',
            border: `1px solid ${c.outlineVariant}`,
            transition: `border-color ${motion.standard}, box-shadow ${motion.standard}, transform ${motion.standard}`,
          },
        },
      },
      MuiCardActionArea: {
        styleOverrides: {
          root: { borderRadius: 'inherit' },
          focusHighlight: { borderRadius: 'inherit' },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: 'none' },
          rounded: { borderRadius: shape.large },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { borderRadius: shape.extraLarge, padding: 4 },
        },
      },
      MuiDialogTitle: {
        styleOverrides: { root: { fontWeight: 650, paddingInline: 24, paddingTop: 24 } },
      },
      MuiDialogContent: {
        styleOverrides: { root: { paddingInline: 24 } },
      },
      MuiDialogActions: {
        styleOverrides: { root: { padding: 20, paddingTop: 12 } },
      },
      MuiTextField: {
        defaultProps: { size: 'small' },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: shape.medium,
            backgroundColor: c.surfaceContainerLow,
            transition: `background-color ${motion.standard}, box-shadow ${motion.standard}`,
            '& .MuiOutlinedInput-notchedOutline': { borderColor: c.outlineVariant },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: c.outline },
            '&.Mui-focused': {
              backgroundColor: c.surfaceContainerLowest,
              boxShadow: `0 0 0 3px ${c.primaryContainer}`,
            },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: c.primary },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: { root: { fontWeight: 500 } },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: shape.full,
            fontWeight: 500,
            transition: `background-color ${motion.standard}, border-color ${motion.standard}, color ${motion.standard}`,
          },
          outlined: { borderColor: c.outlineVariant },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: 44 },
          indicator: { height: 3, borderRadius: shape.full },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 500,
            minHeight: 44,
            borderRadius: shape.full,
            paddingInline: 18,
            transition: `color ${motion.standard}, background-color ${motion.standard}`,
            '&.Mui-selected': { fontWeight: 650 },
          },
        },
      },
      MuiAppBar: {
        defaultProps: { elevation: 0, color: 'transparent' },
      },
      MuiTooltip: {
        defaultProps: { arrow: true },
        styleOverrides: {
          tooltip: {
            borderRadius: shape.small,
            fontSize: 12,
            paddingBlock: 6,
            paddingInline: 10,
            backgroundColor: c.inverseSurface,
            color: c.inverseOnSurface,
          },
        },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { borderRadius: shape.medium, backgroundColor: c.surfaceContainerHigh },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: shape.medium, alignItems: 'center' },
        },
      },
      MuiSnackbarContent: {
        styleOverrides: {
          root: {
            borderRadius: shape.full,
            backgroundColor: c.inverseSurface,
            color: c.inverseOnSurface,
            boxShadow: elevation[3],
            paddingInline: 20,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: { root: { borderRadius: shape.small, marginInline: 6 } },
      },
      MuiListItemButton: {
        styleOverrides: { root: { borderRadius: shape.medium } },
      },
      MuiAvatar: {
        styleOverrides: { root: { fontWeight: 650 } },
      },
      MuiDivider: {
        styleOverrides: { root: { borderColor: c.outlineVariant } },
      },
    },
  })
}

export const lightTheme = createAppTheme('light')
export const darkTheme = createAppTheme('dark')
