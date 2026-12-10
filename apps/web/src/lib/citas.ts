import { hoyISO } from './format'
import type { Cita } from './types'

/** Citas futuras activas, de la más cercana a la más lejana. */
export function proximas(citas: Cita[]): Cita[] {
  const hoy = hoyISO()
  return citas
    .filter((c) => (c.estado === 'Programada' || c.estado === 'Confirmada') && c.fecha >= hoy)
    .sort((a, b) => (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio))
}
