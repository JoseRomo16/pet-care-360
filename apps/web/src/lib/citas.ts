import { diaConNombre, horaDeInstante, hoyISO, sumarDias } from './format'
import type { Cita } from './types'

/** «Calle 18 #25-30, Pasto»: la dirección de la visita con su ciudad (citas anteriores a la 017 traen «Pasto»). */
export const lugarDeVisita = (c: Pick<Cita, 'direccion_atencion' | 'ciudad_atencion'>): string =>
  [c.direccion_atencion, c.ciudad_atencion].filter(Boolean).join(', ')

/** Búsqueda en Google Maps con la ciudad de la visita, acotada a Colombia (el departamento no se guarda: la ciudad basta). */
export const urlMapa = (c: Pick<Cita, 'direccion_atencion' | 'ciudad_atencion'>): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lugarDeVisita(c)}, Colombia`)}`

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

/**
 * Último momento para cancelar o reprogramar, ya redactado para el cliente (ver `textoInstante`).
 * `minutos` es la antelación que fija la API: aquí solo se muestra, no se decide nada.
 */
export function textoLimite(fecha: string, horaInicio: string, minutos: number, ahora = Date.now()): string {
  return textoInstante(new Date(inicioDeVisita(fecha, horaInicio) - minutos * 60_000).toISOString(), ahora)
}

const diaEnBogota = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(ms))

/**
 * Un instante que entrega la API (`cancelable_hasta`) como «las 9:00 a. m.» SOLO si es hoy (en Colombia). Otro día se dice
 * cuál: «mañana, 9:00 a. m.» o «el sábado 2 de enero, 9:00 a. m.». Da igual qué día sea la visita.
 */
export function textoInstante(iso: string, ahora = Date.now()): string {
  const dia = diaEnBogota(Date.parse(iso))
  const hoy = diaEnBogota(ahora)
  if (dia === hoy) return `las ${horaDeInstante(iso)}`
  if (dia === sumarDias(hoy, 1)) return `mañana, ${horaDeInstante(iso)}`
  return `el ${diaConNombre(dia)}, ${horaDeInstante(iso)}`
}

/**
 * ¿La ventana que fijó la API sigue abierta? La API trunca a minutos (a las 9:00:59 aún se puede), así que se da
 * un minuto de gracia sobre el instante `hasta`. Sin fecha (cita cerrada) no hay ventana.
 */
export const ventanaAbierta = (hasta: string | null | undefined, ahora: number): boolean =>
  !!hasta && ahora < Date.parse(hasta) + 60_000

/** Instante de inicio de la visita (fecha y hora locales de Bogotá, UTC−5 sin horario de verano). */
export function inicioDeVisita(fecha: string, horaInicio: string): number {
  return Date.parse(`${fecha}T${horaInicio.slice(0, 5)}:00-05:00`)
}

/**
 * ¿La visita ya empezó? (su hora de inicio llegó o pasó). Con la visita en marcha la API ya no deja declinarla ni cambiarle
 * el profesional (`CITA_YA_INICIADA`): la web oculta esas acciones con la misma regla.
 */
export const visitaYaEmpezo = (fecha: string, horaInicio: string, ahora: number): boolean =>
  ahora >= inicioDeVisita(fecha, horaInicio)
