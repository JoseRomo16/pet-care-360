import { ApiError } from '../../lib/api'
import { CONTRASENA_MAX, CONTRASENA_MIN } from '../../lib/contrasena'
import { errorDeCelular, errorDeDocumento } from '../../lib/contacto'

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

/** Celular colombiano (formato oficial en lib/contacto.ts, espejo del de la API). */
export const celular: Regla = (v) => errorDeCelular(v)

/** Documento según el tipo elegido en el mismo formulario (CC 6 a 10 dígitos; CE y pasaporte, 5 a 20 letras o números). */
export const documento: Regla = (v, form) => errorDeDocumento(String(form.get('tipo_documento') ?? 'CC'), v)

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
