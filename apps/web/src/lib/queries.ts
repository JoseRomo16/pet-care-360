import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import type {
  Cita, CitaDetalle, Devolucion, Disponibilidad, EstadoCita, Mascota, MascotaEncontrada, MotivoNoAtendida, Politicas,
  HistorialMascota, HistorialProfesional, Personal, Plan, ProfesionalOpcion, Servicio, Suscripcion, Usuario, VacunaPendiente,
} from './types'
import { hoyISO } from './format'

// Claves de caché centralizadas: las mutaciones invalidan exactamente lo que cambian.
export const claves = {
  yo: ['yo'] as const,
  mascotas: ['mascotas'] as const,
  mascota: (id: number) => ['mascotas', id] as const,
  historial: (id: number) => ['historial', id] as const,
  salud: (id: number) => ['salud', id] as const,
  citas: (f: Record<string, string | number | undefined> = {}) => ['citas', f] as const,
  cita: (id: number) => ['cita', id] as const,
  planes: (todos = false) => ['planes', todos] as const,
  plan: (id: number) => ['plan', id] as const,
  servicios: (todos = false) => ['servicios', todos] as const,
  suscripciones: ['suscripciones'] as const,
  disponibilidad: (idServicio: number, fecha: string, excluirCita = 0) => ['disponibilidad', idServicio, fecha, excluirCita] as const,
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

/** Historial de salud: tratamientos, curva de peso y estado de vacunas. */
export const useHistorialMascota = (id: number, enabled = true) =>
  useQuery({
    queryKey: claves.historial(id),
    queryFn: ({ signal }) => apiFetch<HistorialMascota>('GET', `/mascotas/${id}/historial`, { signal }),
    enabled: enabled && id > 0,
  })

/** Vacunas vencidas de todas las mascotas del cliente (tarjeta del Inicio). */
export const useVacunasPendientes = () =>
  useQuery({
    queryKey: ['vacunas-pendientes'] as const,
    queryFn: ({ signal }) => apiFetch<VacunaPendiente[]>('GET', '/mascotas/vacunas-pendientes', { signal }),
  })

/** Historial del profesional: sus visitas atendidas con la calificación de cada una. */
export const useHistorialProfesional = (page: number) =>
  useQuery({
    queryKey: ['historial-profesional', page] as const,
    queryFn: ({ signal }) => apiFetch<HistorialProfesional>('GET', `/citas/historial${qs({ page, limit: 20 })}`, { signal }),
    placeholderData: keepPreviousData,
  })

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
export interface FiltrosCitas {
  estado?: EstadoCita; fecha?: string; id_mascota?: number; id_personal?: number
  /** Rango de fechas inclusivo (agenda del profesional). */
  desde?: string; hasta?: string
}

/** Políticas de tiempo (cancelar, reprogramar, espera de «No atendida»): vienen de la API. */
export const usePoliticas = () =>
  useQuery({
    queryKey: ['politicas'] as const,
    queryFn: ({ signal }) => apiFetch<Politicas>('GET', '/citas/politicas', { signal }),
    staleTime: 10 * 60_000,
  })

export const useCitas = (f: FiltrosCitas = {}) =>
  useQuery({
    queryKey: claves.citas({ ...f }),
    queryFn: ({ signal }) => apiFetch<Cita[]>('GET', `/citas${qs({ ...f })}`, { signal }),
  })

/** Una cita confirmada de hoy puede cambiar sola (el profesional avisa que va en camino). */
export const citaEnVivo = (c?: Pick<Cita, 'estado' | 'fecha'>) => !!c && c.estado === 'Confirmada' && c.fecha === hoyISO()

/** `vivo`: con la cita confirmada y de hoy, se vuelve a pedir cada minuto (aviso «en camino»). */
export const useCita = (id: number, { vivo = false }: { vivo?: boolean } = {}) =>
  useQuery({
    queryKey: claves.cita(id),
    queryFn: ({ signal }) => apiFetch<CitaDetalle>('GET', `/citas/${id}`, { signal }),
    refetchInterval: vivo ? (q) => (citaEnVivo(q.state.data) ? 60_000 : false) : undefined,
  })

/** `excluirCita`: al reprogramar, esa cita no cuenta como ocupada. */
export const useDisponibilidad = (idServicio?: number, fecha?: string, excluirCita?: number) =>
  useQuery({
    queryKey: claves.disponibilidad(idServicio ?? 0, fecha ?? '', excluirCita ?? 0),
    queryFn: ({ signal }) => apiFetch<Disponibilidad>('GET', `/citas/disponibilidad${qs({ id_servicio: idServicio, fecha, excluir_cita: excluirCita })}`, { signal }),
    enabled: !!idServicio && !!fecha,
    staleTime: 0,
    // Mientras llega el día nuevo se conservan las horas anteriores (sin poder tocarlas) y la página no salta.
    placeholderData: keepPreviousData,
  })

export interface NuevaCita {
  id_mascota: number
  id_servicio: number
  id_personal: number
  fecha: string
  hora_inicio: string
  id_suscripcion?: number
  direccion_atencion?: string
  /** Ciudad de la visita (debe estar en la lista de cobertura que entrega la API). */
  ciudad_atencion?: string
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

/** Programar con el plan (id_suscripcion). Sin plan, el cliente paga con `useIniciarPagoCita`. */
export function useProgramarCita() {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: (body: NuevaCita) => apiFetch<Cita>('POST', '/citas', { body }),
    onSuccess: () => invalidar(),
  })
}

export function useReprogramarCita(id: number) {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: (body: { fecha: string; hora: string }) => apiFetch<Cita>('PATCH', `/citas/${id}/reprogramar`, { body }),
    onSuccess: () => invalidar(id),
  })
}

/** El profesional avisa a la administración que no podrá atender esta visita (no cambia su estado). */
export function useNoPuedoAtender(id: number) {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: (motivo: string) => apiFetch<CitaDetalle>('POST', `/citas/${id}/no-puedo`, { body: { motivo } }),
    onSuccess: () => invalidar(id),
  })
}

/**
 * Retira el aviso «no puedo atenderla»: «Sí puedo atenderla» (el profesional asignado) o «Retirar aviso» (administración). No cambia el
 * estado de la visita ni avisa al cliente. Con la visita ya empezada la API responde 422 (CITA_YA_INICIADA).
 */
export function useRetirarAviso(id: number) {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: () => apiFetch<CitaDetalle>('POST', `/citas/${id}/retirar-aviso`),
    onSuccess: () => invalidar(id),
    // Un 409 (otra persona ya lo retiró) también deja la pantalla desactualizada: se vuelve a leer.
    onError: () => invalidar(id),
  })
}

/** Administrador: profesionales que podrían tomar la visita (asignables, del cargo que exige y libres a esa hora). */
export const useProfesionalesParaCambio = (id: number, habilitado = true) =>
  useQuery({
    queryKey: ['citas', 'profesionales', id] as const,
    queryFn: ({ signal }) => apiFetch<ProfesionalOpcion[]>('GET', `/citas/${id}/profesionales`, { signal }),
    enabled: habilitado,
    staleTime: 0,
  })

export function useCambiarProfesional(id: number) {
  const invalidar = useInvalidarCitas()
  return useMutation({
    mutationFn: (idPersonal: number) => apiFetch<Cita>('PATCH', `/citas/${id}/profesional`, { body: { id_personal: idPersonal } }),
    onSuccess: () => invalidar(id),
  })
}

/** Administrador: busca la mascota de un cliente (mínimo 2 letras) para agendarle una cita. */
export const useBuscarMascotas = (texto: string) =>
  useQuery({
    queryKey: ['mascotas', 'buscar', texto] as const,
    queryFn: ({ signal }) => apiFetch<MascotaEncontrada[]>('GET', `/mascotas/buscar${qs({ q: texto })}`, { signal }),
    enabled: texto.trim().length >= 2,
  })

type EstadoNuevo = Exclude<EstadoCita, 'Programada' | 'Pendiente de pago'>

export function useCambiarEstadoCita(id: number) {
  const invalidar = useInvalidarCitas()
  const qc = useQueryClient()
  return useMutation({
    // `nota` (obligatoria al marcar «No atendida» y cuando el administrador cancela) y `motivo` (solo «No atendida»).
    mutationFn: (cambio: EstadoNuevo | { estado: EstadoNuevo; nota?: string; motivo?: MotivoNoAtendida }) =>
      apiFetch<Cita & { devolucion: Devolucion | null; plan_uso_devuelto: boolean; plan_uso_descontado?: boolean; plan_requiere_extension?: boolean }>(
        'PATCH', `/citas/${id}/estado`, { body: typeof cambio === 'string' ? { estado: cambio } : cambio }),
    onSuccess: () => {
      invalidar(id)
      void qc.invalidateQueries({ queryKey: claves.suscripciones })
      void qc.invalidateQueries({ queryKey: ['pagos'] })
    },
  })
}

/** Administrador: corrige el motivo de una visita «No atendida» o autoriza una excepción (devuelve el dinero o el uso). */
export function useCorregirNoAtendida(id: number) {
  const invalidar = useInvalidarCitas()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { motivo?: MotivoNoAtendida; excepcion?: true; razon: string }) =>
      apiFetch<CitaDetalle>('PATCH', `/citas/${id}/no-atendida`, { body }),
    onSuccess: () => {
      invalidar(id)
      void qc.invalidateQueries({ queryKey: claves.suscripciones })
      void qc.invalidateQueries({ queryKey: ['pagos'] })
      void qc.invalidateQueries({ queryKey: ['devoluciones'] })
    },
  })
}

/** Administrador: amplía la vigencia del plan de la cita (cuando hay que devolver un uso y el plan ya venció). */
export function useExtenderPlan(id: number) {
  const invalidar = useInvalidarCitas()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { fecha_fin: string; razon: string }) => apiFetch<CitaDetalle>('PATCH', `/citas/${id}/extender-plan`, { body }),
    onSuccess: () => { invalidar(id); void qc.invalidateQueries({ queryKey: claves.suscripciones }) },
  })
}

/** El profesional avisa que va en camino con una llegada estimada (repetirlo la actualiza). */
export function useEnCamino(id: number) {
  const invalidar = useInvalidarCitas()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (minutos: number) => apiFetch<CitaDetalle>('POST', `/citas/${id}/en-camino`, { body: { minutos } }),
    onSuccess: (c) => {
      qc.setQueryData(claves.cita(id), (prev: CitaDetalle | undefined) => (prev ? { ...prev, ...c } : c))
      invalidar(id)
    },
  })
}

export interface NuevoTratamiento {
  tipo_tratamiento: string
  descripcion: string
  medicamentos?: string
  dosis?: string
  recomendaciones?: string
  proximo_control?: string
  /** >0, ≤200, hasta 2 decimales: actualiza también el peso de la mascota. */
  peso_kg?: number
  motivo?: string
  temperatura_c?: number
  hallazgos?: string
  diagnostico?: string
  /** Solo sin fórmula: con fórmula, los exámenes van en ella. */
  examenes?: { nombre: string; nota?: string }[]
}

export function useRegistrarTratamiento(id: number) {
  const invalidar = useInvalidarCitas()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: NuevoTratamiento) => apiFetch('POST', `/citas/${id}/tratamiento`, { body }),
    // También si falla: la respuesta pudo perderse con el registro ya hecho.
    onSettled: () => {
      invalidar(id)
      void qc.invalidateQueries({ queryKey: ['historial'] })
      void qc.invalidateQueries({ queryKey: ['atencion'] })
      void qc.invalidateQueries({ queryKey: claves.mascotas })
    },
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

// ── Personal (Administrador) ────────────────────────────────────────────
export const usePersonal = () =>
  useQuery({ queryKey: claves.personal, queryFn: ({ signal }) => apiFetch<Personal[]>('GET', '/personal', { signal }) })

export type PersonalEntrada = Partial<Omit<Personal, 'id_personal' | 'tiene_cuenta' | 'activacion_pendiente'>> & {
  /** Al crear: cédula de ciudadanía por defecto; también extranjería o pasaporte. */
  tipo_documento?: 'CC' | 'CE' | 'PAS'
  /** Sin contraseña: el profesional la elige al activar la cuenta con el enlace de su correo. */
  cuenta?: { direccion: string; ciudad: string; autoriza_datos: boolean }
}

/** Respuesta de crear con cuenta: la ficha más el resultado del envío de la invitación. */
export type PersonalGuardado = Personal & { correo_enviado?: boolean }

export function useGuardarPersonal(id?: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: PersonalEntrada) =>
      id ? apiFetch<PersonalGuardado>('PATCH', `/personal/${id}`, { body }) : apiFetch<PersonalGuardado>('POST', '/personal', { body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: claves.personal })
      qc.invalidateQueries({ queryKey: ['finanzas'] }) // definir el porcentaje completa los montos «sin definir»
    },
  })
}

/** Acceso de un profesional: reenviar la invitación (pendiente) o el enlace de restablecimiento (activo). */
export function useAccesoPersonal(id: number, accion: 'reenviar-activacion' | 'restablecer-contrasena') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<{ correo_enviado?: boolean }>('POST', `/personal/${id}/${accion}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: claves.personal }),
  })
}
