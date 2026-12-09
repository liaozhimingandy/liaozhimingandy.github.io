import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { Alert, Snackbar, type AlertColor } from '@mui/material'

interface Toast {
  id: number
  message: string
  severity: AlertColor
}

interface FeedbackContextValue {
  show: (message: string, severity?: AlertColor) => void
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null)

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)

  const show = useCallback((message: string, severity: AlertColor = 'info') => {
    // 单通道 Snackbar：后一条替换前一条，避免通知叠加遮挡页面。
    setToast({ id: Date.now(), message, severity })
  }, [])

  const value = useMemo(() => ({ show }), [show])

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <Snackbar
        key={toast?.id}
        open={Boolean(toast)}
        autoHideDuration={4200}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 88, sm: 96 } }}
      >
        <Alert
          severity={toast?.severity ?? 'info'}
          variant="filled"
          onClose={() => setToast(null)}
          sx={{ minWidth: 260, borderRadius: 999, boxShadow: 6 }}
        >
          {toast?.message}
        </Alert>
      </Snackbar>
    </FeedbackContext.Provider>
  )
}

export function useToast(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext)
  if (!ctx) throw new Error('useToast 必须在 FeedbackProvider 内使用')
  return ctx
}
