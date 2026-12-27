import { ApiError } from '../../lib/api'
import { CONTRASENA_MAX, CONTRASENA_MIN } from '../../lib/contrasena'

/** Regla de un campo: devuelve el mensaje de error o nada si el valor es válido. */
export type Regla = (valor: string, form: FormData) => string | undefined

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const requerido = (mensaje: string): Regla => (v) => (v.trim() ? undefined : mensaje)

export const correo: Regla = (v) => {
  if (!v.trim()) return 'Escribe tu correo electrónico.'
  return CORREO.test(v.trim()) ? undefined : 'Escribe un correo válido, como nombre@correo.com.'
}

export const contrasenaNueva: Regla = (v) => {
  if (!v) return 'Escribe una contraseña.'
  if (v.length < CONTRASENA_MIN) return `Usa al menos ${CONTRASENA_MIN} caracteres.`
  if (v.length > CONTRASENA_MAX) return `Usa máximo ${CONTRASENA_MAX} caracteres.`
  return /[A-Za-z]/.test(v) && /\d/.test(v) ? undefined : 'Incluye al menos una letra y un número.'
}

/** Largo entre `min` y `max` (mismo criterio que la API). */
export const longitud = (vacio: string, min: number, max: number, nombre: string): Regla => (v) => {
  const t = v.trim()
  if (!t) return vacio
  return t.length < min || t.length > max ? `El ${nombre} debe tener entre ${min} y ${max} caracteres.` : undefined
}

export const celular: Regla = (v) => {
  const t = v.trim()
  if (!t) return 'Escribe tu celular.'
  if (!/^\+?[\d\s-]+$/.test(t)) return 'El celular solo lleva números.'
  return t.length < 7 || t.length > 15 ? 'El celular debe tener entre 7 y 15 dígitos.' : undefined
}

/**
 * Valida en el cliente con el mismo formato que los errores de la API (details por campo),
 * así los mensajes en línea y la alerta enfocada funcionan igual para ambos orígenes.
 */
export function validar(form: HTMLFormElement, reglas: Record<string, Regla>, extra: Record<string, string | undefined> = {}): ApiError | null {
  const datos = new FormData(form)
  const details = [
    ...Object.entries(reglas).map(([campo, regla]) => ({ campo, mensaje: regla(String(datos.get(campo) ?? ''), datos) })),
    ...Object.entries(extra).map(([campo, mensaje]) => ({ campo, mensaje })),
  ].filter((d): d is { campo: string; mensaje: string } => !!d.mensaje)
  return details.length ? new ApiError(0, 'VALIDACION_LOCAL', 'Hay campos por completar o corregir; los verás marcados abajo.', details) : null
}
