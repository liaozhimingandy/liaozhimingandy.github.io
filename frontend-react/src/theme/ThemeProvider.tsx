import { createContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CssBaseline, ThemeProvider } from '@mui/material'
import { createAppTheme } from './theme'
import { darkColors, lightColors } from './tokens/color'
import { colorCssVars } from './tokens/cssVars'

export type ColorMode = 'light' | 'dark'

interface ColorModeContextValue {
  mode: ColorMode
  setMode: (mode: ColorMode) => void
  toggle: () => void
}

export const ColorModeContext = createContext<ColorModeContextValue | null>(null)

const STORAGE_KEY = 'ap-react-color-mode'

function initialMode(): ColorMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* 隐私模式忽略 */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ColorMode>(initialMode)

  const setMode = (next: ColorMode) => {
    setModeState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* 忽略存储失败 */
    }
  }

  const theme = useMemo(() => createAppTheme(mode), [mode])

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = mode
    root.style.colorScheme = mode
    const vars = colorCssVars(mode === 'light' ? lightColors : darkColors)
    for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value)
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content',
      mode === 'light' ? '#f8fafd' : '#101418',
    )
  }, [mode])

  const value = useMemo<ColorModeContextValue>(
    () => ({ mode, setMode, toggle: () => setMode(mode === 'light' ? 'dark' : 'light') }),
    [mode],
  )

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline enableColorScheme />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  )
}
