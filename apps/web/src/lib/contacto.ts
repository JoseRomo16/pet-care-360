// Formato del celular y del documento (informe QA P2-6). Espejo de apps/api/src/utils/datosContacto.js (la API manda):
// apps/api/tests/contacto.test.js importa este archivo y comprueba que ambos aceptan, rechazan y normalizan lo mismo.
//
//  · Celular: colombiano de 10 dígitos que empieza por 3, con o sin +57; se guarda como los 10 dígitos.
//  · Documento: CC de 6 a 10 dígitos; CE y pasaporte, alfanuméricos de 5 a 20 (en mayúsculas). Sin tarjeta de identidad.
// Solo se valida el campo que la persona CAMBIA: las cuentas con datos anteriores siguen entrando y editando lo demás.

export type TipoDocumento = 'CC' | 'CE' | 'PAS'

export const MENSAJE_CELULAR = 'Escribe un celular colombiano de 10 dígitos que empiece por 3 (con o sin +57), por ejemplo 300 123 4567.'
export const MENSAJES_DOCUMENTO: Record<TipoDocumento, string> = {
  CC: 'La cédula de ciudadanía tiene entre 6 y 10 dígitos, sin letras.',
  CE: 'La cédula de extranjería tiene entre 5 y 20 letras o números, sin símbolos.',
  PAS: 'El pasaporte tiene entre 5 y 20 letras o números, sin símbolos.',
}

/** «+57 300-123 4567» → «3001234567»; null si no es un celular colombiano válido. */
export function normalizarCelular(valor: string): string | null {
  const limpio = String(valor ?? '').trim().replace(/[\s().-]/g, '')
  const m = /^(?:\+57|57)?(3\d{9})$/.exec(limpio)
  return m ? m[1] : null
}

/** Documento en su forma guardada (CC solo dígitos; CE y PAS en mayúsculas), o null si el formato no vale. */
export function normalizarDocumento(tipo: string, valor: string): string | null {
  const crudo = String(valor ?? '').trim()
  if (tipo === 'CC') {
    const digitos = crudo.replace(/[\s.]/g, '')
    return /^\d{6,10}$/.test(digitos) ? digitos : null
  }
  if (tipo === 'CE' || tipo === 'PAS') {
    const limpio = crudo.replace(/\s/g, '').toUpperCase()
    return /^[A-Z0-9]{5,20}$/.test(limpio) ? limpio : null
  }
  return null
}

/** Mensaje de error del celular escrito (o nada si vale). `guardado`: el valor que ya tenía la cuenta; si no cambió, no se valida. */
export function errorDeCelular(valor: string, guardado?: string | null): string | undefined {
  const t = valor.trim()
  if (!t) return 'Escribe tu celular.'
  if (guardado !== undefined && guardado !== null && t === guardado.trim()) return undefined
  return normalizarCelular(t) ? undefined : MENSAJE_CELULAR
}

/** Mensaje de error del documento escrito (o nada si vale). */
export function errorDeDocumento(tipo: string, valor: string): string | undefined {
  if (!valor.trim()) return 'Escribe tu número de documento.'
  return normalizarDocumento(tipo, valor) ? undefined : (MENSAJES_DOCUMENTO[tipo as TipoDocumento] ?? MENSAJES_DOCUMENTO.CC)
}
