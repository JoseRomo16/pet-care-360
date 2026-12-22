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
  fecha_pago: string
  fecha_actualizacion: string
  expira_en: string
  plan: string
  mascota: string
  id_plan: number
  id_mascota: number
  estado_suscripcion: 'Pendiente' | 'Activa' | 'Vencida' | 'Cancelada'
  fecha_inicio: string
  fecha_fin: string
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

export function useIniciarPago() {
  return useMutation({
    mutationFn: (body: { id_mascota: number; id_plan: number; medio_pago: MedioPago }) =>
      apiFetch<{ pago: Pago; checkout: Checkout }>('POST', '/pagos/checkout', { body }),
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
