import { hoyISO } from './format'

const EDAD_MAXIMA_ANOS = 40

/** Por qué una fecha de nacimiento ('YYYY-MM-DD') no es posible, con el día de Bogotá y la misma regla que la API. */
export function errorNacimiento(fecha?: string): string | undefined {
  if (!fecha) return undefined
  const hoy = hoyISO()
  if (fecha > hoy) return 'La fecha de nacimiento no puede ser futura.'
  const minima = `${Number(hoy.slice(0, 4)) - EDAD_MAXIMA_ANOS}${hoy.slice(4)}`
  return fecha < minima ? `La fecha de nacimiento no puede ser de hace más de ${EDAD_MAXIMA_ANOS} años.` : undefined
}
