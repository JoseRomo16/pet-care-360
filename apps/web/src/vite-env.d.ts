/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base de la API, incluido el prefijo /api/v1. */
  readonly VITE_API_URL: string
  /** ID de cliente OAuth de Google; sin él se oculta «Continuar con Google». */
  readonly VITE_GOOGLE_CLIENT_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
