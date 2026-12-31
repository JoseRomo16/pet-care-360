import { dinero, elDia } from './format'
import type { Plan, Servicio, Suscripcion, UsoServicio } from './types'

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Plan de una mascota que sirve para un servicio (y fecha), o por qué no sirve. */
export interface PlanParaServicio {
  usable?: { sub: Suscripcion; uso: UsoServicio }
  /** Motivo en texto llano cuando hay un plan pero no se puede usar para este servicio/fecha. */
  motivo?: string
}

/**
 * Qué plan de la mascota se puede usar para `idServicio`. `fecha` (YYYY-MM-DD) opcional: la cita debe caer
 * dentro de la vigencia. Misma regla que la API (que es quien decide): Vigente + servicio incluido + usos restantes.
 */
export function planParaServicio(subs: Suscripcion[], idMascota: number, servicio: Pick<Servicio, 'id_servicio' | 'nombre'>, fecha?: string): PlanParaServicio {
  const delaMascota = subs.filter((s) => s.id_mascota === idMascota && s.estado_efectivo !== 'Pendiente' && s.estado_efectivo !== 'Cancelada')
  const usoDe = (s: Suscripcion) => s.usos_por_servicio.find((u) => u.id_servicio === servicio.id_servicio)
  const vigentes = delaMascota.filter((s) => s.estado_efectivo === 'Vigente')

  const servible = vigentes.find((s) => (usoDe(s)?.restantes ?? 0) > 0 && (!fecha || fecha <= s.fecha_fin))
  if (servible) return { usable: { sub: servible, uso: usoDe(servible)! } }

  const nombre = servicio.nombre.toLowerCase()
  const sinUsos = (s: Suscripcion, uso: UsoServicio) =>
    `Ya usaste ${uso.incluidos === 1 ? 'la atención' : `las ${uso.incluidos} atenciones`} de ${nombre} ${uso.incluidos === 1 ? 'incluida' : 'incluidas'} en tu ${s.plan}.`
  // Primero el plan que aún corre (explica por qué no sirve hoy); si no, el último que terminó.
  for (const s of vigentes) {
    const uso = usoDe(s)
    if (!uso) return { motivo: `Tu ${s.plan} no incluye ${nombre}.` }
    if (uso.restantes <= 0) return { motivo: sinUsos(s, uso) }
    return { motivo: `Tu ${s.plan} vence ${elDia(s.fecha_fin)}: elige un día hasta esa fecha para usarlo.` }
  }
  const ultimo = [...delaMascota].sort((a, b) => b.fecha_fin.localeCompare(a.fecha_fin))[0]
  if (!ultimo) return {}
  if (ultimo.estado_efectivo === 'Vencido') return { motivo: `Tu ${ultimo.plan} venció ${elDia(ultimo.fecha_fin)}.` }
  const uso = usoDe(ultimo)
  return { motivo: uso ? sinUsos(ultimo, uso) : `Tu ${ultimo.plan} no incluye ${nombre}.` }
}

/** El plan más barato que incluye el servicio, con lo que costaría cada uso (reparto del precio del plan). */
export function planMasConveniente(planes: Plan[], idServicio: number) {
  const incluyen = planes.filter((p) => p.estado === 'Activo' && p.servicios.some((s) => s.id_servicio === idServicio))
  if (incluyen.length === 0) return undefined
  const p = [...incluyen].sort((a, b) => Number(a.precio) - Number(b.precio))[0]
  const s = p.servicios.find((x) => x.id_servicio === idServicio)!
  return { plan: p, porUso: s.equivale_a, ahorro: p.ahorro }
}

export const textoAhorro = (ahorro: number) => `Ahorras ${dinero(ahorro)} frente a pagar cada servicio por separado`
export { mayus }
