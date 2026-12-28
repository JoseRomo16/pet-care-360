import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import { claves } from './queries'
import type { MedioPago } from './types'

export type EstadoPago = 'Pendiente' | 'Aprobado' | 'Rechazado' | 'Reembolsado'

export interface Pago {
  id_pago: number
  referencia: string
  proveedor: 'simulada' | 'wompi'
  valor: string
  medio_pago: MedioPago
  estado: EstadoPago
  estado_pasarela: string | null
  /** Transacción de la pasarela asociada (ya hay un pago en curso, p. ej. PSE esperando al banco); null si aún no se pagó. */
  id_transaccion: string | null
  /** La API dice que aún se puede abrir la pasarela con este pago (pendiente, vigente y sin transacción). */
  reanudable: boolean
  fecha_pago: string
  fecha_actualizacion: string
  expira_en: string
  /** 'plan' = compra de un plan; 'cita' = pago individual de una atención. */
  tipo: 'plan' | 'cita'
  plan: string | null
  mascota: string
  id_plan: number | null
  id_mascota: number
  estado_suscripcion: 'Pendiente' | 'Activa' | 'Vencida' | 'Cancelada' | null
  fecha_inicio: string | null
  fecha_fin: string | null
  id_cita: number | null
  servicio: string | null
  fecha_cita: string | null
  hora_cita: string | null
  estado_cita: string | null
  /** Quién atenderá la cita (solo en pagos de una atención). */
  profesional: string | null
  estado_devolucion: string | null
  monto_devolucion: string | null
}

export interface Checkout {
  proveedor: 'simulada' | 'wompi'
  url: string | null
  metodo: 'GET' | null
  params: Record<string, string>
}

export const clavesPagos = {
  todos: ['pagos'] as const,
  uno: (ref: string) => ['pagos', ref] as const,
}

export const usePagos = () =>
  useQuery({ queryKey: clavesPagos.todos, queryFn: ({ signal }) => apiFetch<Pago[]>('GET', '/pagos', { signal }) })

/** Estado del pago; mientras esté Pendiente se consulta cada 4 s (la confirmación llega por webhook). */
export const usePago = (referencia: string, idTransaccion?: string) =>
  useQuery({
    queryKey: clavesPagos.uno(referencia),
    queryFn: ({ signal }) =>
      apiFetch<Pago>('GET', `/pagos/${referencia}${idTransaccion ? `?id=${encodeURIComponent(idTransaccion)}` : ''}`, { signal }),
    refetchInterval: (q) => (q.state.data?.estado === 'Pendiente' ? 4000 : false),
  })

export interface NuevoPagoCita {
  id_mascota: number
  id_servicio: number
  id_personal: number
  fecha: string
  hora_inicio: string
  direccion_atencion?: string
  /** Ciudad de la visita: debe estar en la cobertura (si falta, la API usa la de tu perfil). */
  ciudad_atencion?: string
  observaciones?: string
  medio_pago: MedioPago
}

/** Compra individual de una atención: retiene el horario y abre el pago. */
export function useIniciarPagoCita() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: NuevoPagoCita) =>
      apiFetch<{ pago: Pago; checkout: Checkout; cita: { id_cita: number } | null }>('POST', '/pagos/checkout-cita', { body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['citas'] })
      void qc.invalidateQueries({ queryKey: ['disponibilidad'] })
      void qc.invalidateQueries({ queryKey: clavesPagos.todos })
    },
  })
}

export function useIniciarPago() {
  return useMutation({
    mutationFn: (body: { id_mascota: number; id_plan: number; medio_pago: MedioPago }) =>
      apiFetch<{ pago: Pago; checkout: Checkout }>('POST', '/pagos/checkout', { body }),
  })
}

/** Retoma una compra que quedó sin pagar: pide los datos para volver a abrir la pasarela con el MISMO pago (no crea otro). */
export function useContinuarPago(referencia: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<{ pago: Pago; checkout: Checkout }>('POST', `/pagos/${referencia}/checkout`),
    // Si ya no se podía (venció, se aprobó mientras tanto…), la pantalla vuelve a leer el estado real del pago.
    onError: () => { void qc.invalidateQueries({ queryKey: clavesPagos.uno(referencia) }) },
  })
}

/** Solo desarrollo (pasarela simulada). */
export function useSimularPago(referencia: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (resultado: 'aprobado' | 'rechazado' | 'pendiente') =>
      apiFetch<Pago>('POST', `/pagos/${referencia}/simular`, { body: { resultado } }),
    onSuccess: (p) => {
      qc.setQueryData(clavesPagos.uno(referencia), p)
      qc.invalidateQueries({ queryKey: claves.suscripciones })
      qc.invalidateQueries({ queryKey: clavesPagos.todos })
      qc.invalidateQueries({ queryKey: ['citas'] })
      qc.invalidateQueries({ queryKey: ['cita'] })
      qc.invalidateQueries({ queryKey: ['disponibilidad'] })
    },
  })
}

/** Abre el Web Checkout de Wompi (GET con los parámetros firmados por la API). */
export function irACheckout(c: Checkout) {
  if (!c.url) return false
  const u = new URL(c.url)
  if (u.protocol !== 'https:' || u.hostname !== 'checkout.wompi.co') throw new Error('Destino de pago no permitido')
  Object.entries(c.params).forEach(([k, v]) => u.searchParams.set(k, v))
  window.location.assign(u.toString())
  return true
}
