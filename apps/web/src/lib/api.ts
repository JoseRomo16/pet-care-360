import { config } from './config'

/** Error uniforme de la API: { error: { code, message, details? } } (api-contract.md). */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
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
  token?: string
  signal?: AbortSignal
}

/** Petición JSON a la API. Lanza ApiError ante respuestas no exitosas o fallos de red. */
export async function apiFetch<T>(metodo: Metodo, ruta: string, opts: Opciones = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`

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
    throw new ApiError(0, 'RED_NO_DISPONIBLE', 'No se pudo conectar con el servidor')
  }

  if (res.status === 204) return undefined as T
  const data: unknown = await res.json().catch(() => null)

  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error
    throw new ApiError(res.status, e?.code ?? 'ERROR_DESCONOCIDO', e?.message ?? `Error ${res.status}`, e?.details)
  }
  return data as T
}

export interface Health {
  status: 'ok'
  service: string
}

export const getHealth = (signal?: AbortSignal) => apiFetch<Health>('GET', '/health', { signal })
