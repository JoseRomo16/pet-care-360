import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import type {
  Cita, CitaDetalle, Contratacion, Disponibilidad, EstadoCita, Mascota, MedioPago,
  Personal, Plan, Servicio, Suscripcion, Usuario,
} from './types'

// Claves de caché centralizadas: las mutaciones invalidan exactamente lo que cambian.
export const claves = {
  yo: ['yo'] as const,
  mascotas: ['mascotas'] as const,
  mascota: (id: number) => ['mascotas', id] as const,
  citas: (f: Record<string, string | number | undefined> = {}) => ['citas', f] as const,
  cita: (id: number) => ['cita', id] as const,
  planes: (todos = false) => ['planes', todos] as const,
  plan: (id: number) => ['plan', id] as const,
  servicios: (todos = false) => ['servicios', todos] as const,
  suscripciones: ['suscripciones'] as const,
  disponibilidad: (idServicio: number, fecha: string) => ['disponibilidad', idServicio, fecha] as const,
  personal: ['personal'] as const,
}

const qs = (f: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams()
  Object.entries(f).forEach(([k, v]) => { if (v !== undefined && v !== '') p.set(k, String(v)) })
  const s = p.toString()
  return s ? `?${s}` : ''
}

// ── Perfil ──────────────────────────────────────────────────────────────
export const useYo = () => useQuery({ queryKey: claves.yo, queryFn: ({ signal }) => apiFetch<Usuario>('GET', '/auth/me', { signal }) })

export function useActualizarPerfil() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<Pick<Usuario, 'nombres' | 'apellidos' | 'telefono' | 'direccion' | 'ciudad'>>) =>
      apiFetch<Usuario>('PATCH', '/auth/me', { body }),
    onSuccess: (u) => qc.setQueryData(claves.yo, u),
  })
}

// ── Mascotas ────────────────────────────────────────────────────────────
/** Por defecto solo las mascotas activas (las dadas de baja no se agendan ni se listan). */
export const useMascotas = (soloActivas = true) =>
  useQuery({
    queryKey: claves.mascotas,
    queryFn: ({ signal }) => apiFetch<Mascota[]>('GET', '/mascotas', { signal }),
    select: (ms) => (soloActivas ? ms.filter((m) => m.estado === 'Activa') : ms),
  })

export const useMascota = (id: number) =>
  useQuery({ queryKey: claves.mascota(id), queryFn: ({ signal }) => apiFetch<Mascota>('GET', `/mascotas/${id}`, { signal }) })

export type MascotaEntrada = Partial<Omit<Mascota, 'id_mascota' | 'estado' | 'peso_kg'>> & { peso_kg?: number }

export function useGuardarMascota(id?: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: MascotaEntrada) =>
      id ? apiFetch<Mascota>('PATCH', `/mascotas/${id}`, { body }) : apiFetch<Mascota>('POST', '/mascotas', { body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: claves.mascotas }),
  })
}

export function useDarDeBajaMascota() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>('DELETE', `/mascotas/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: claves.mascotas }),
  })
}

// ── Citas ───────────────────────────────────────────────────────────────
export interface FiltrosCitas { estado?: EstadoCita; fecha?: string; id_mascota?: number; id_personal?: number }

export const useCitas = (f: FiltrosCitas = {}) =>
  useQuery({
    queryKey: claves.citas({ ...f }),
    queryFn: ({ signal }) => apiFetch<Cita[]>('GET', `/citas${qs({ ...f })}`, { signal }),
  })

export const useCita = (id: number) =>
  useQuery({ queryKey: claves.cita(id), queryFn: ({ signal }) => apiFetch<CitaDetalle>('GET', `/citas/${id}`, { signal }) })

export const useDisponibilidad = (idServicio?: number, fecha?: string) =>
  useQuery({
    queryKey: claves.disponibilidad(idServicio ?? 0, fecha ?? ''),
    queryFn: ({ signal }) => apiFetch<Disponibilidad>('GET', `/citas/disponibilidad${qs({ id_servicio: idServicio, fecha })}`, { signal }),
    enabled: !!idServicio && !!fecha,
    staleTime: 0,
  })

export interface NuevaCita {
  id_mascota: number
  id_servicio: number
  id_personal: number
  fecha: string
  hora_inicio: string
  direccion_atencion?: string
  observaciones?: string
}

function useInvalidarCitas() {
  const qc = useQueryClient()
  return (id?: number) => {
    void qc.invalidateQueries({ queryKey: ['citas'] })
    void qc.invalidateQueries({ queryKey: ['disponibilidad'] })
    if (id) void qc.invalidateQueries({ queryKey: claves.cita(id) })
  }
}

export function useProgramarCita() {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: (body: NuevaCita) => apiFetch<Cita>('POST', '/citas', { body }),
    onSuccess: () => invalidar(),
  })
}

export function useCambiarEstadoCita(id: number) {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: (estado: Exclude<EstadoCita, 'Programada'>) => apiFetch<Cita>('PATCH', `/citas/${id}/estado`, { body: { estado } }),
    onSuccess: () => invalidar(id),
  })
}

export interface NuevoTratamiento {
  tipo_tratamiento: string
  descripcion: string
  medicamentos?: string
  dosis?: string
  recomendaciones?: string
  proximo_control?: string
}

export function useRegistrarTratamiento(id: number) {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: (body: NuevoTratamiento) => apiFetch('POST', `/citas/${id}/tratamiento`, { body }),
    onSuccess: () => invalidar(id),
  })
}

export function useCalificar(id: number) {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: (body: { puntaje: number; comentario?: string }) => apiFetch('POST', `/citas/${id}/calificacion`, { body }),
    onSuccess: () => invalidar(id),
  })
}

// ── Catálogo ────────────────────────────────────────────────────────────
export const usePlanes = (todos = false) =>
  useQuery({ queryKey: claves.planes(todos), queryFn: ({ signal }) => apiFetch<Plan[]>('GET', `/planes${todos ? '?todos=true' : ''}`, { signal }) })

export const usePlan = (id: number) =>
  useQuery({ queryKey: claves.plan(id), queryFn: ({ signal }) => apiFetch<Plan>('GET', `/planes/${id}`, { signal }) })

export const useServicios = (todos = false) =>
  useQuery({ queryKey: claves.servicios(todos), queryFn: ({ signal }) => apiFetch<Servicio[]>('GET', `/servicios${todos ? '?todos=true' : ''}`, { signal }) })

export type PlanEntrada = Partial<Omit<Plan, 'id_plan' | 'precio' | 'servicios'>> & {
  precio?: number
  servicios?: { id_servicio: number; cantidad_incluida: number }[]
}

export function useGuardarPlan(id?: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: PlanEntrada) =>
      id ? apiFetch<Plan>('PATCH', `/planes/${id}`, { body }) : apiFetch<Plan>('POST', '/planes', { body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planes'] }),
  })
}

export type ServicioEntrada = Partial<Omit<Servicio, 'id_servicio' | 'precio_base'>> & { precio_base?: number }

export function useGuardarServicio(id?: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: ServicioEntrada) =>
      id ? apiFetch<Servicio>('PATCH', `/servicios/${id}`, { body }) : apiFetch<Servicio>('POST', '/servicios', { body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['servicios'] }),
  })
}

// ── Suscripciones ───────────────────────────────────────────────────────
export const useSuscripciones = () =>
  useQuery({ queryKey: claves.suscripciones, queryFn: ({ signal }) => apiFetch<Suscripcion[]>('GET', '/suscripciones', { signal }) })

export function useContratarPlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { id_mascota: number; id_plan: number; medio_pago: MedioPago }) =>
      apiFetch<Contratacion>('POST', '/suscripciones', { body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: claves.suscripciones }),
  })
}

// ── Personal (Administrador) ────────────────────────────────────────────
export const usePersonal = () =>
  useQuery({ queryKey: claves.personal, queryFn: ({ signal }) => apiFetch<Personal[]>('GET', '/personal', { signal }) })

export type PersonalEntrada = Partial<Omit<Personal, 'id_personal' | 'tiene_cuenta'>> & {
  cuenta?: { contrasena: string; direccion: string; ciudad: string; autoriza_datos: boolean }
}

export function useGuardarPersonal(id?: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: PersonalEntrada) =>
      id ? apiFetch<Personal>('PATCH', `/personal/${id}`, { body }) : apiFetch<Personal>('POST', '/personal', { body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: claves.personal }),
  })
}
