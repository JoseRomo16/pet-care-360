import { config } from './config'
import { borrarBorradores } from './borrador'
import { guardarAvisoAcceso, guardarSesion, leerSesion } from './session'

/** Un error de validación: `etiqueta` es el nombre legible del campo («Indicaciones»). */
export interface DetalleError { campo: string; mensaje: string; etiqueta?: string }

/** Error uniforme de la API: { error: { code, message, details? } } (api-contract.md). */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: DetalleError[]
  /** `details` cuando NO es una lista de campos (p. ej. `{ tipo, correo_soporte }` de un tope): se lee con `datos`, no se recorre. */
  readonly datos?: Record<string, unknown>

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    // `details` solo es lista en los errores de validación; otros errores traen un objeto y recorrerlo como lista rompería la pantalla.
    if (Array.isArray(details)) this.details = details as DetalleError[]
    else if (details && typeof details === 'object') this.datos = details as Record<string, unknown>
  }
}

type Metodo = 'GET' | 'POST' | 'PATCH' | 'DELETE'

interface Opciones {
  body?: unknown
  signal?: AbortSignal
  /** Por defecto se envía el token de la sesión si existe. */
  anonimo?: boolean
}

/** Envía la petición y devuelve la respuesta EXITOSA; ante fallos de red o respuestas no exitosas lanza ApiError (una sola implementación). */
async function enviar(metodo: Metodo, ruta: string, opts: Opciones, accept: string): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept }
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

  if (!res.ok) {
    const data: unknown = await res.json().catch(() => null)
    // Token vencido o revocado: se cierra la sesión y la app vuelve a «Acceso».
    const e = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error
    if (res.status === 401 && sesion) {
      // Sesión revocada (cambió la contraseña, cuenta desactivada…): aviso neutro en «Acceso».
      if (e?.code === 'SESION_REVOCADA') {
        guardarAvisoAcceso('Tu sesión terminó. Inicia sesión de nuevo para continuar.')
        borrarBorradores()
      }
      guardarSesion(null)
    }
    throw new ApiError(res.status, e?.code ?? 'ERROR_DESCONOCIDO', e?.message ?? `Error ${res.status}`, e?.details)
  }
  return res
}

/** Petición JSON a la API. Lanza ApiError ante respuestas no exitosas o fallos de red. */
export async function apiFetch<T>(metodo: Metodo, ruta: string, opts: Opciones = {}): Promise<T> {
  const res = await enviar(metodo, ruta, opts, 'application/json')
  if (res.status === 204) return undefined as T
  return (await res.json().catch(() => null)) as T
}

/** Descarga un archivo (p. ej. CSV) con la sesión actual y los mismos errores que `apiFetch`. */
export async function apiDescargar(ruta: string, opts: Pick<Opciones, 'signal'> = {}): Promise<Blob> {
  const res = await enviar('GET', ruta, opts, 'text/csv')
  return res.blob()
}

/** PDF con la sesión actual: una fórmula emitida (GET) o la vista previa (POST). */
export async function apiPdf(ruta: string, body?: unknown): Promise<Blob> {
  const res = await enviar(body === undefined ? 'GET' : 'POST', ruta, { body }, 'application/pdf')
  return res.blob()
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
