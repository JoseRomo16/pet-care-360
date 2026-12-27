import { hoyISO } from './format'
import type { Cita } from './types'

/** Citas futuras activas, de la más cercana a la más lejana. */
export function proximas(citas: Cita[]): Cita[] {
  const hoy = hoyISO()
  return citas
    .filter((c) => (c.estado === 'Pendiente de pago' || c.estado === 'Programada' || c.estado === 'Confirmada') && c.fecha >= hoy)
    .sort((a, b) => (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio))
}

/** Estado que ve la persona: una visita confirmada con aviso «va en camino» se muestra «En camino». */
export type EstadoVisible = Cita['estado'] | 'En camino'

export function estadoVisible(c: Pick<Cita, 'estado' | 'en_camino_desde'>): EstadoVisible {
  return c.estado === 'Confirmada' && c.en_camino_desde ? 'En camino' : c.estado
}

/** Instante de inicio de la visita (fecha y hora locales de Bogotá, UTC−5 sin horario de verano). */
export function inicioDeVisita(fecha: string, horaInicio: string): number {
  return Date.parse(`${fecha}T${horaInicio.slice(0, 5)}:00-05:00`)
}
