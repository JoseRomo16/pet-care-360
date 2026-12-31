import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiFetch } from './api'
import type { SolicitudAyuda } from './ayuda'
import type { Pagina } from './finanzas'
import type { Especie, EstadoCita, EstadoDevolucion, MedioPago, Suscripcion } from './types'

// «Clientes» del administrador (API: /clientes, spec 13-clientes-admin.md). Todo es de lectura.

export type SituacionCuenta = 'activa' | 'por_activar' | 'inactiva'

export interface ClienteFila {
  id_cliente: number
  nombre: string
  correo: string
  telefono: string
  tipo_documento: string
  /** Enmascarado («••••1234»): completo solo en la ficha. */
  documento: string
  ciudad: string
  cuenta: SituacionCuenta
  mascotas: string[]
  plan_vigente: boolean
  proxima_cita: { id_cita: number; fecha: string; hora_inicio: string; estado: EstadoCita } | null
}

export interface CitaDeCliente { id_cita: number; fecha: string; hora_inicio: string; estado: EstadoCita; servicio: string; mascota: string; profesional: string }
export interface MascotaDeCliente { id_mascota: number; nombre: string; especie: Especie; raza: string | null; edad_meses: number | null; estado: 'Activa' | 'Inactiva' | 'Fallecida' }
export interface PagoDeCliente {
  id_pago: number; fecha: string; origen: 'plan' | 'cita'; concepto: string; mascota: string; id_cita: number | null
  valor: number; medio_pago: MedioPago; referencia: string | null; estado: 'Aprobado' | 'Rechazado' | 'Pendiente' | 'Reembolsado'
  /** Se quedó sin terminar y su plazo ya pasó. */
  vencido: boolean
}
export interface DevolucionDeCliente {
  id_devolucion: number; id_pago: number; id_cita: number | null; concepto: string; mascota: string; monto: number
  estado: EstadoDevolucion; fecha_solicitud: string; fecha_proceso: string | null
}
/** Los más recientes y cuántos hay en total. */
export interface Bloque<T> { total: number; items: T[] }

export interface FichaCliente {
  modo_prueba: boolean
  cliente: {
    id_cliente: number; nombres: string; apellidos: string; tipo_documento: string; numero_documento: string; correo: string
    telefono: string; direccion: string; ciudad: string; fecha_registro: string; cuenta: SituacionCuenta; correo_verificado: boolean
  }
  mascotas: MascotaDeCliente[]
  planes: Suscripcion[]
  citas: { proximas: Bloque<CitaDeCliente>; ultimas: Bloque<CitaDeCliente> }
  pagos: Bloque<PagoDeCliente>
  devoluciones: Bloque<DevolucionDeCliente> & { pendientes: number }
  ayuda: Bloque<SolicitudAyuda>
}

export interface FiltrosClientes { q: string; cuenta: string; plan: string; page: number }

export const useClientes = (f: FiltrosClientes) =>
  useQuery({
    queryKey: ['clientes', 'lista', f] as const,
    queryFn: ({ signal }) => {
      const p = new URLSearchParams({ page: String(f.page) })
      for (const k of ['q', 'cuenta', 'plan'] as const) if (f[k]) p.set(k, f[k])
      return apiFetch<{ data: ClienteFila[]; meta: Pagina }>('GET', `/clientes?${p}`, { signal })
    },
    placeholderData: keepPreviousData,
  })

/** La API registra cada apertura de la ficha: se pide al entrar (siempre al día), no cada vez que la ventana recupera el foco. */
export const useCliente = (id: number) =>
  useQuery({
    queryKey: ['clientes', 'ficha', id] as const,
    queryFn: ({ signal }) => apiFetch<FichaCliente>('GET', `/clientes/${id}`, { signal }),
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

/** 14 → «1 año», 5 → «5 meses», 0 → «menos de un mes». */
export function textoEdad(meses: number | null): string | null {
  if (meses === null) return null
  if (meses < 1) return 'menos de un mes'
  if (meses < 12) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`
  const anios = Math.floor(meses / 12)
  return `${anios} ${anios === 1 ? 'año' : 'años'}`
}
