import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import { dinero, diaDelMes, diaSemanaCorto, fechaDeCalendario, hoyISO, mesCorto, sumarDias } from './format'

// Finanzas del administrador (API: /finanzas). Todo es de lectura. Los montos llegan como números (pesos).

export type TipoPeriodo = 'hoy' | 'semana' | 'mes' | 'rango'
export interface Rango { desde: string; hasta: string }

export const MAX_DIAS_PERIODO = 366
const FECHA = /^\d{4}-\d{2}-\d{2}$/

/** Días de calendario entre dos 'YYYY-MM-DD' (hasta − desde). */
const diasEntre = (desde: string, hasta: string) => Math.round((fechaDeCalendario(hasta).getTime() - fechaDeCalendario(desde).getTime()) / 86400000)

/** Rango de un periodo predefinido (hoy, esta semana desde el lunes, este mes) o el personalizado. */
export function rangoDe(tipo: TipoPeriodo, desde = '', hasta = ''): Rango {
  const hoy = hoyISO()
  if (tipo === 'hoy') return { desde: hoy, hasta: hoy }
  if (tipo === 'semana') return { desde: sumarDias(hoy, -((fechaDeCalendario(hoy).getUTCDay() + 6) % 7)), hasta: hoy }
  if (tipo === 'mes') return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy }
  return { desde, hasta }
}

/** Mensaje si un rango personalizado no se puede consultar; `null` si es válido. */
export function errorDeRango({ desde, hasta }: Rango): string | null {
  if (!FECHA.test(desde) || !FECHA.test(hasta)) return 'Elige la fecha de inicio y la de fin.'
  if (desde > hasta) return 'La fecha de inicio no puede ser posterior a la de fin.'
  if (diasEntre(desde, hasta) + 1 > MAX_DIAS_PERIODO) return `El periodo no puede pasar de ${MAX_DIAS_PERIODO} días.`
  return null
}

export interface Totales { bruto: number; devoluciones: number; neto: number; cantidad_pagos: number; por_devolver: number }
export interface PuntoSerie { fecha: string; bruto: number; devoluciones: number; neto: number }
export interface ResumenFinanzas {
  desde: string
  hasta: string
  modo_prueba: boolean
  totales: Totales
  desglose: { por_origen: { plan: number; cita: number }; por_medio: { medio_pago: string; bruto: number }[] }
  anterior: Totales & Rango
  granularidad: 'dia' | 'mes'
  serie: PuntoSerie[]
  /** Valor de las visitas hechas en el periodo (por fecha de la visita). */
  producido: number
  /** Hoy: lo pagado por planes vigentes menos lo ya producido de cada uno. */
  por_prestar: number
}

export interface Movimiento {
  fecha: string
  tipo: 'pago' | 'devolucion'
  origen: 'plan' | 'cita'
  concepto: string
  cliente: string
  mascota: string
  medio_pago: string
  estado: string
  referencia: string
  /** Con signo: las devoluciones son negativas. */
  monto: number
  id_pago: number
}
export interface Pagina { page: number; limit: number; total: number }
export interface MovimientosFinanzas { desde: string; hasta: string; modo_prueba: boolean; data: Movimiento[]; meta: Pagina }

export interface FiltrosMovimientos { tipo?: string; origen?: string; medio_pago?: string; estado?: string }

export interface PlanVendido {
  id_suscripcion: number
  id_plan: number
  plan: string
  cliente: string
  mascota: string
  valor_pagado: number
  fecha_pago: string
  fecha_inicio: string
  fecha_fin: string
  estado_efectivo: string
  vigencia_restante_dias: number
  usos_incluidos: number
  usos_usados: number
  usos_restantes: number
}
export interface PlanesVendidosRespuesta {
  modo_prueba: boolean
  data: PlanVendido[]
  meta: Pagina
  por_plan: { id_plan: number; plan: string; cantidad: number; ingresos: number }[]
}
export interface FiltrosPlanes { estado?: string; id_plan?: string; vence_en_dias?: string }

/** Querystring solo con lo que tiene valor. */
export function consulta(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const useResumenFinanzas = (r: Rango, activo = true) =>
  useQuery({
    queryKey: ['finanzas', 'resumen', r.desde, r.hasta],
    queryFn: ({ signal }) => apiFetch<ResumenFinanzas>('GET', `/finanzas/resumen${consulta({ ...r })}`, { signal }),
    enabled: activo,
    placeholderData: keepPreviousData,
  })

export const rutaMovimientos = (r: Rango, f: FiltrosMovimientos, extra: Record<string, string | number | undefined> = {}) =>
  consulta({ ...r, tipo: f.tipo, origen: f.origen, medio_pago: f.medio_pago, estado: f.estado, ...extra })

export const useMovimientos = (r: Rango, f: FiltrosMovimientos, page: number, activo = true) =>
  useQuery({
    queryKey: ['finanzas', 'movimientos', r.desde, r.hasta, f, page],
    queryFn: ({ signal }) => apiFetch<MovimientosFinanzas>('GET', `/finanzas/movimientos${rutaMovimientos(r, f, { page, limit: 25 })}`, { signal }),
    enabled: activo,
    placeholderData: keepPreviousData,
  })

export const usePlanesVendidos = (f: FiltrosPlanes, page: number) =>
  useQuery({
    queryKey: ['finanzas', 'planes', f, page],
    queryFn: ({ signal }) => apiFetch<PlanesVendidosRespuesta>('GET', `/finanzas/planes${consulta({ ...f, page, limit: 25 })}`, { signal }),
    placeholderData: keepPreviousData,
  })

const FECHA_BOGOTA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' })
const HORA_BOGOTA = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Un instante (ISO con zona) → su día y hora en la zona del negocio: { dia: 'YYYY-MM-DD', hhmm: 'HH:MM' }. */
export function enBogota(iso: string): { dia: string; hhmm: string } {
  const d = new Date(iso)
  return { dia: FECHA_BOGOTA.format(d), hhmm: HORA_BOGOTA.format(d) }
}

/** «lun 8 jun» por día; «jun 2026» cuando la serie es mensual. */
export function etiquetaPunto(fecha: string, granularidad: 'dia' | 'mes'): string {
  return granularidad === 'mes' ? `${mesCorto(fecha)} ${fecha.slice(0, 4)}` : `${diaSemanaCorto(fecha)} ${diaDelMes(fecha)} ${mesCorto(fecha)}`
}

/** Compara el neto con el del periodo anterior de igual duración. Sin datos previos no se inventa un porcentaje. */
export function comparar(actual: Totales, anterior: Totales): string {
  if (anterior.bruto === 0 && anterior.devoluciones === 0) return 'Sin datos previos'
  const delta = actual.neto - anterior.neto
  if (delta === 0) return 'Igual que el periodo anterior'
  if (anterior.neto > 0) {
    const pct = Math.round((Math.abs(delta) / anterior.neto) * 100)
    return `${pct} % ${delta > 0 ? 'más' : 'menos'} que el periodo anterior`
  }
  return `${dinero(Math.abs(delta))} ${delta > 0 ? 'más' : 'menos'} que el periodo anterior`
}

// ── Profesionales: producción y pagos registrados ────────────────────────────────────────────────

export interface FilaProfesional {
  id_personal: number
  nombre: string
  cargo: string
  estado: string
  /** `null` = sin definir: no se calcula su pago. */
  porcentaje: number | null
  realizadas: number
  canceladas: number
  clientes_ausentes: number
  inasistencias_profesional: number
  producido: number
  visitas_sin_cobro: number
  /** `null` = todas sus visitas del periodo están sin monto (porcentaje sin definir). */
  ganado: number | null
  visitas_sin_monto: number
  calificacion: { promedio: number | null; cantidad: number }
  /** Saldo por pagar: NO depende del periodo. */
  saldo: { monto: number | null; visitas: number; sin_definir: number }
  /** Sus visitas del periodo que aún no se liquidaron: lo que «Registrar pago» pagaría para este periodo. */
  por_pagar_periodo: { monto: number | null; visitas: number; sin_definir: number }
}
export interface AlertasProfesionales {
  sin_porcentaje: { id_personal: number; nombre: string }[]
  sin_cobro: { total: number; visitas: { id_cita: number; fecha: string; tipo: string; profesional: string; servicio: string }[] }
}
export interface TablaProfesionales {
  desde: string
  hasta: string
  modo_prueba: boolean
  profesionales: FilaProfesional[]
  totales: { realizadas: number; producido: number; ganado: number; visitas_sin_monto: number; saldo: number }
  alertas: AlertasProfesionales
}
export interface VisitaProfesional {
  id_cita: number
  fecha: string
  hora_inicio: string
  estado: string
  motivo: string | null
  servicio: string
  mascota: string
  cliente: string
  tipo: 'realizada' | 'ausencia' | null
  origen: 'individual' | 'plan' | 'sin_cobro' | null
  valor_producido: number | null
  porcentaje: number | null
  /** `null` con `tipo` = sin definir. */
  monto: number | null
  liquidada: boolean
  id_liquidacion: number | null
}
export interface DetalleProfesional {
  desde: string
  hasta: string
  modo_prueba: boolean
  profesional: FilaProfesional
  data: VisitaProfesional[]
  meta: Pagina
}
export interface Liquidacion {
  id_liquidacion: number
  id_personal: number
  profesional: string
  desde: string
  hasta: string
  total: number
  medio_pago: string
  nota: string | null
  es_prueba: boolean
  fecha_registro: string
  registrada_por: string
  visitas: number
}
export interface LiquidacionesRespuesta { modo_prueba: boolean; data: Liquidacion[]; meta: Pagina }
export interface PagoRegistrado extends Rango { id_liquidacion: number; id_personal: number; total: number; visitas: number; medio_pago: string }
export interface EntradaPago { id_personal: number; desde: string; hasta: string; medio_pago: string; nota?: string; total_esperado: number }

export const useProfesionales = (r: Rango, activo = true) =>
  useQuery({
    queryKey: ['finanzas', 'profesionales', r.desde, r.hasta],
    queryFn: ({ signal }) => apiFetch<TablaProfesionales>('GET', `/finanzas/profesionales${consulta({ ...r })}`, { signal }),
    enabled: activo,
    placeholderData: keepPreviousData,
  })

export const useDetalleProfesional = (id: number, r: Rango, page: number, activo = true) =>
  useQuery({
    queryKey: ['finanzas', 'profesional', id, r.desde, r.hasta, page],
    queryFn: ({ signal }) => apiFetch<DetalleProfesional>('GET', `/finanzas/profesionales/${id}${consulta({ ...r, page, limit: 25 })}`, { signal }),
    enabled: activo,
    placeholderData: keepPreviousData,
  })

export const useLiquidaciones = (idPersonal: number, page: number) =>
  useQuery({
    queryKey: ['finanzas', 'liquidaciones', idPersonal, page],
    queryFn: ({ signal }) => apiFetch<LiquidacionesRespuesta>('GET', `/finanzas/liquidaciones${consulta({ id_personal: idPersonal, page, limit: 10 })}`, { signal }),
    placeholderData: keepPreviousData,
  })

/** Registra el pago a un profesional (solo lo anota: la app no mueve dinero). Refresca todo Finanzas al terminar. */
export function useRegistrarPago() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: EntradaPago) => apiFetch<PagoRegistrado>('POST', '/finanzas/liquidaciones', { body }),
    // También si falla (p. ej. «el total cambió»): lo que se ve se vuelve a pedir.
    onSettled: () => qc.invalidateQueries({ queryKey: ['finanzas'] }),
  })
}

/** «Sin definir» cuando el dato no se puede calcular (nunca $0). */
export const dineroODefinir = (v: number | null): string => (v === null ? 'Sin definir' : dinero(v))

export const textoPorcentaje = (p: number | null): string => (p === null ? 'Sin definir' : `${String(p).replace('.', ',')} %`)
const unaDecimal = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const textoCalificacion = (c: { promedio: number | null; cantidad: number }): string =>
  c.promedio === null ? 'Sin calificaciones' : `${unaDecimal(c.promedio)} (${c.cantidad})`
