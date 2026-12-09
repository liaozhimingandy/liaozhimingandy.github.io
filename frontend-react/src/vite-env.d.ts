/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_LOGTO_ENDPOINT?: string
  readonly VITE_LOGTO_APP_ID?: string
  readonly VITE_LOGTO_REDIRECT_URI?: string
  readonly VITE_LOGTO_POST_LOGOUT_REDIRECT_URI?: string
  readonly VITE_LOGTO_RESOURCE?: string
  readonly VITE_LOGTO_SCOPES?: string
  readonly VITE_LOGTO_DISABLED?: string
  readonly VITE_DEV_USER_SUB?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
