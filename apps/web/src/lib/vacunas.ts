import type { Especie } from './types'

/** La API guarda el «tipo de tratamiento» en 40 caracteres como máximo. */
export const MAX_TIPO_TRATAMIENTO = 40
/** Valor de la opción «Otra» en la lista de vacunas. */
export const OTRA_VACUNA = '__otra'
/** Largo máximo del nombre escrito a mano: el prefijo «Vacuna » (7) también cuenta. */
export const MAX_OTRA_VACUNA = MAX_TIPO_TRATAMIENTO - 'Vacuna '.length

/**
 * Vacunas que se ofrecen cuando la mascota aún no las tiene registradas (QA P2-9). Lista inicial de nombres comunes, por especie:
 * la revisa el equipo veterinario y se cambia aquí, en un solo sitio. Siempre empiezan por «Vacuna» (así el historial las reconoce).
 */
const COMUNES: Record<Especie, string[]> = {
  Canino: ['Vacuna antirrábica', 'Vacuna múltiple', 'Vacuna contra la tos de las perreras'],
  Felino: ['Vacuna antirrábica', 'Vacuna triple felina', 'Vacuna contra la leucemia felina'],
  Otro: ['Vacuna antirrábica'],
}

const clave = (t: string) => t.trim().toLowerCase()

/** Las ya aplicadas a la mascota (con el mismo texto que ya tienen, para que cuenten como la misma) y, aparte, las comunes que aún no. */
export function opcionesDeVacuna(especie: Especie, aplicadas: string[]) {
  const ya: string[] = []
  for (const n of aplicadas) if (n.length <= MAX_TIPO_TRATAMIENTO && !ya.some((x) => clave(x) === clave(n))) ya.push(n)
  const otras = (COMUNES[especie] ?? COMUNES.Otro).filter((n) => !ya.some((x) => clave(x) === clave(n)))
  return { ya, otras }
}

/** Nombre que se guarda: el elegido de la lista o, con «Otra», el escrito (con «Vacuna » delante si no lo trae). `undefined` si falta. */
export function nombreDeVacuna(elegida: string, otra: string): string | undefined {
  if (!elegida) return undefined
  if (elegida !== OTRA_VACUNA) return elegida
  const t = otra.trim().replace(/\s+/g, ' ')
  if (!t) return undefined
  return (/vacun/i.test(t) ? t : `Vacuna ${t}`).slice(0, MAX_TIPO_TRATAMIENTO)
}
