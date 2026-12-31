import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import { dinero } from './format'
import type { CitaDetalle, EstadoDevolucion } from './types'

/** Fila de la cola de devoluciones del administrador. */
export interface DevolucionAdmin {
  id_devolucion: number
  id_pago: number
  id_cita: number | null
  monto: string
  estado: EstadoDevolucion
  metodo: 'pasarela' | 'manual'
  motivo: string | null
  nota: string | null
  fecha_solicitud: string
  fecha_proceso: string | null
  referencia: string
  medio_pago: string
  proveedor: string
  cliente: string | null
  id_cliente: number | null
  cliente_correo: string | null
  servicio: string | null
  mascota: string | null
  fecha_cita: string | null
  hora_cita: string | null
  /** Advertencia de la API tras «Marcar como devuelta» o «Reintentar» (p. ej. «Wompi ya había devuelto este dinero…»). */
  aviso?: string
}

export const clavesDevoluciones = {
  lista: (estado?: string) => ['devoluciones', estado ?? ''] as const,
  resumen: ['devoluciones', 'resumen'] as const,
}

export const useDevoluciones = (estado?: EstadoDevolucion) =>
  useQuery({
    queryKey: clavesDevoluciones.lista(estado),
    queryFn: ({ signal }) => apiFetch<DevolucionAdmin[]>('GET', `/devoluciones${estado ? `?estado=${encodeURIComponent(estado)}` : ''}`, { signal }),
  })

export const useResumenDevoluciones = () =>
  useQuery({
    queryKey: clavesDevoluciones.resumen,
    queryFn: ({ signal }) => apiFetch<{ pendientes: number; monto_pendiente: number; procesadas: number }>('GET', '/devoluciones/resumen', { signal }),
  })

function useRefrescar() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['devoluciones'] })
}

export function useMarcarDevuelta() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({ id, nota }: { id: number; nota: string }) => apiFetch<DevolucionAdmin>('PATCH', `/devoluciones/${id}/devuelta`, { body: { nota } }),
    onSuccess: refrescar,
  })
}

/** Cierre de una «Fallida» que Wompi no puede confirmar: la API vuelve a consultarlo y exige la confirmación. */
export function useCierreVerificado() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: ({ id, nota }: { id: number; nota: string }) =>
      apiFetch<DevolucionAdmin>('PATCH', `/devoluciones/${id}/cierre-verificado`, { body: { confirmo: true, nota } }),
    onSuccess: refrescar,
  })
}

export function useReintentarDevolucion() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: (id: number) => apiFetch<DevolucionAdmin>('POST', `/devoluciones/${id}/reintentar`),
    onSuccess: refrescar,
  })
}

/** Lo que se promete (y solo eso) cuando se devuelve el dinero de una cita pagada. */
export const textoDevolucion = (monto: string | number, metodo: 'pasarela' | 'manual') =>
  metodo === 'pasarela'
    ? `Te devolveremos ${dinero(monto)} por el mismo medio de pago; el banco puede tardar unos días.`
    : `Procesaremos tu devolución de ${dinero(monto)} y te avisaremos por correo cuando esté lista.`

/** Qué pasa con el plan o el pago al cancelar la cita (para confirmarlo antes de cancelar). */
export function efectoDeCancelar(c: CitaDetalle, quien: 'cliente' | 'equipo' = 'cliente'): string | null {
  if (c.plan) return quien === 'cliente' ? `Se te devolverá 1 uso de tu ${c.plan.nombre}.` : `Se devolverá 1 uso del ${c.plan.nombre} del cliente.`
  if (c.cobro) {
    if (quien === 'equipo') return `La cita está pagada: se registrará la devolución de ${dinero(c.cobro.valor)} al cliente.`
    return c.cobro.devolucion_si_cancela
      ? textoDevolucion(c.cobro.valor, c.cobro.devolucion_metodo)
      : 'Según nuestras condiciones, esta cancelación no genera devolución del pago.'
  }
  return null
}
