import { config } from './config'
import { guardarAvisoAcceso, guardarSesion, leerSesion } from './session'

/** Un error de validación: `etiqueta` es el nombre legible del campo («Indicaciones»). */
export interface DetalleError { campo: string; mensaje: string; etiqueta?: string }

/** Error uniforme de la API: { error: { code, message, details? } } (api-contract.md). */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: DetalleError[]

  constructor(status: number, code: string, message: string, details?: DetalleError[]) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

type Metodo = 'GET' | 'POST' | 'PATCH' | 'DELETE'

interface Opciones {
  body?: unknown
  signal?: AbortSignal
  /** Por defecto se envía el token de la sesión si existe. */
  anonimo?: boolean
}

/** Petición JSON a la API. Lanza ApiError ante respuestas no exitosas o fallos de red. */
export async function apiFetch<T>(metodo: Metodo, ruta: string, opts: Opciones = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  const sesion = opts.anonimo ? null : leerSesion()
  if (sesion) headers.Authorization = `Bearer ${sesion.token}`

  let res: Response
  try {
    res = await fetch(`${config.apiUrl}${ruta}`, {
      method: metodo,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, 'RED_NO_DISPONIBLE', 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.')
  }

  if (res.status === 204) return undefined as T
  const data: unknown = await res.json().catch(() => null)

  if (!res.ok) {
    // Token vencido o revocado: se cierra la sesión y la app vuelve a «Acceso».
    const e = (data as { error?: { code?: string; message?: string; details?: DetalleError[] } } | null)?.error
    if (res.status === 401 && sesion) {
      // Sesión revocada (cambió la contraseña, cuenta desactivada…): aviso neutro en «Acceso».
      if (e?.code === 'SESION_REVOCADA') guardarAvisoAcceso('Tu sesión terminó. Inicia sesión de nuevo para continuar.')
      guardarSesion(null)
    }
    throw new ApiError(res.status, e?.code ?? 'ERROR_DESCONOCIDO', e?.message ?? `Error ${res.status}`, e?.details)
  }
  return data as T
}

/** Mensaje para mostrar al usuario a partir de cualquier error. */
export function mensajeDeError(err: unknown): string {
  if (err instanceof ApiError) return err.message
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.'
}

/** Errores por campo de un VALIDATION_ERROR, indexados por nombre de campo. */
export function erroresPorCampo(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.details) return {}
  return Object.fromEntries(err.details.map((d) => [d.campo, d.mensaje]))
}
