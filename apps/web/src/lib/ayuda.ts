import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiFetch } from './api'
import { inicioDeRol, useAuth } from './auth-context'
import { fechaCorta, horaDeInstante, hoyISO } from './format'
import { CONTACTO } from '../landing/contacto'

// «Necesito ayuda»: solicitudes de clientes y profesionales y su bandeja del administrador (api-contract.md, «/ayuda»).

export type CategoriaAyuda = 'cita' | 'pagos' | 'cuenta' | 'datos' | 'app' | 'otro'
export type EstadoAyuda = 'Abierta' | 'Respondida' | 'Cerrada'
export type TipoDatos = 'consulta' | 'reclamo'
export type NivelPlazo = 'en_plazo' | 'por_vencer' | 'vencida' | 'respondida' | 'cerrada'
export type VistaAyuda = 'por_atender' | 'respondidas' | 'cerradas' | 'todas'

/** Las categorías que ve la persona, en este orden. El texto de ayuda es lo que se muestra bajo el selector al elegirla. */
export const CATEGORIAS_AYUDA: { valor: CategoriaAyuda; texto: string; ayuda: string }[] = [
  { valor: 'cita', texto: 'Mi cita o visita', ayuda: 'Una visita que agendaste o que tienes que atender.' },
  { valor: 'pagos', texto: 'Pagos', ayuda: 'Un cobro, un plan o una devolución.' },
  { valor: 'cuenta', texto: 'Mi cuenta', ayuda: 'Tu acceso, tu perfil o tu contraseña.' },
  { valor: 'datos', texto: 'Mis datos personales', ayuda: 'Consultar, corregir o pedir que eliminemos tus datos (Política de datos).' },
  { valor: 'app', texto: 'Problema con la app', ayuda: 'Algo no se ve, no carga o no funciona como esperabas.' },
  { valor: 'otro', texto: 'Otro', ayuda: 'Cualquier otra cosa.' },
]
export const nombreCategoria = (c: CategoriaAyuda) => CATEGORIAS_AYUDA.find((x) => x.valor === c)?.texto ?? c

/** Consulta y reclamo de datos personales: los plazos son los de la Política (días hábiles). */
export const TIPOS_DATOS_AYUDA: { valor: TipoDatos; texto: string; dias: number; ayuda: string }[] = [
  { valor: 'consulta', texto: 'Consulta', dias: 10, ayuda: 'Quiero saber qué datos míos tienen o cómo se usan. Respondemos en 10 días hábiles.' },
  { valor: 'reclamo', texto: 'Reclamo', dias: 15, ayuda: 'Quiero corregir, actualizar o eliminar mis datos, o revocar la autorización que di. Respondemos en 15 días hábiles.' },
]

export const MAX_ASUNTO = 120
export const MAX_MENSAJE = 2000
export const MIN_ASUNTO = 3
export const MIN_MENSAJE = 10

export interface PlazoAyuda {
  tipo: TipoDatos
  dias_plazo: number
  fecha_limite: string
  dias_habiles: number | null
  nivel: NivelPlazo
  /** Cuándo el equipo respondió por primera vez (solo si `nivel` es «respondida»): desde entonces el plazo ya no corre. */
  respondida_en?: string
}

export interface PersonaAyuda { nombre: string; rol: 'Cliente' | 'Personal'; correo: string; telefono?: string | null; /** Null si escribió un profesional. */ id_cliente: number | null }

export interface SolicitudAyuda {
  id_solicitud: number
  categoria: CategoriaAyuda
  categoria_nombre: string
  tipo_datos: TipoDatos | null
  asunto: string
  estado: EstadoAyuda
  id_cita: number | null
  creada_en: string
  actualizada_en: string
  sin_responder_desde: string | null
  /** Primera respuesta del equipo (null = aún nadie respondió; el administrador no puede cerrar una de datos personales así). */
  primera_respuesta_en: string | null
  cerrada_en: string | null
  cerrada_por: 'persona' | 'equipo' | 'sistema' | null
  plazo: PlazoAyuda | null
  extracto?: string
  /** Solo para la persona. */
  respuesta_nueva?: boolean
  /** Solo para el administrador. */
  persona?: PersonaAyuda
}

export interface MensajeAyuda { id_mensaje: number; autor: 'persona' | 'equipo'; texto: string; creado_en: string }

export interface CitaDeSolicitud { id_cita: number; fecha: string; hora: string; estado: string; servicio: string; mascota: string }

export interface DetalleSolicitud extends SolicitudAyuda {
  mensajes: MensajeAyuda[]
  cita: CitaDeSolicitud | null
}

export interface PaginaSolicitudes { total: number; pagina: number; limite: number; items: SolicitudAyuda[] }

export type ResumenPersona = { respuestas_nuevas: number; abiertas: number }
export type ResumenAdmin = {
  por_atender: number; respondidas: number
  /** Datos personales sin cerrar = sin responder (su plazo corre) + respondidas por cerrar. «Vencidas» y «por vencer» cuentan solo las sin responder. */
  datos_abiertas: number; datos_sin_responder: number; datos_respondidas: number; datos_por_vencer: number; datos_vencidas: number
}

export interface FiltrosAyuda { vista?: VistaAyuda; categoria?: CategoriaAyuda | ''; q?: string; pagina?: number; limite?: number }

export interface NuevaSolicitud {
  clave: string
  categoria: CategoriaAyuda
  tipo_datos?: TipoDatos
  asunto: string
  mensaje: string
  id_cita?: number
}

/** Raíz de «Necesito ayuda» según quién entró: `/cliente/ayuda`, `/personal/ayuda` o `/admin/ayuda`. */
export function useBaseAyuda(): string {
  const { usuario } = useAuth()
  return `${usuario ? inicioDeRol(usuario.rol) : '/cliente'}/ayuda`
}

// ── Claves y consultas ───────────────────────────────────────────────────
const raiz = ['ayuda'] as const
export const clavesAyuda = {
  todo: raiz,
  resumen: [...raiz, 'resumen'] as const,
  lista: (f: FiltrosAyuda) => [...raiz, 'lista', f] as const,
  detalle: (id: number) => [...raiz, 'detalle', id] as const,
}

const qs = (f: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams()
  Object.entries(f).forEach(([k, v]) => { if (v !== undefined && v !== '') p.set(k, String(v)) })
  const s = p.toString()
  return s ? `?${s}` : ''
}

/** Cuántas respuestas nuevas tiene la persona (punto del menú) o cuántas solicitudes esperan al equipo (administrador). */
export const useResumenAyuda = <T extends ResumenPersona | ResumenAdmin>(opciones: { activo?: boolean } = {}) =>
  useQuery({
    queryKey: clavesAyuda.resumen,
    queryFn: ({ signal }) => apiFetch<T>('GET', '/ayuda/resumen', { signal }),
    enabled: opciones.activo ?? true,
    staleTime: 60_000,
    // Un fallo del aviso nunca debe estorbar: sin cifra, simplemente no hay punto.
    retry: false,
  })

export const useSolicitudes = (f: FiltrosAyuda) =>
  useQuery({
    queryKey: clavesAyuda.lista(f),
    queryFn: ({ signal }) => apiFetch<PaginaSolicitudes>('GET', `/ayuda/solicitudes${qs({ ...f })}`, { signal }),
    placeholderData: keepPreviousData,
  })

export const useSolicitud = (id: number) =>
  useQuery({
    queryKey: clavesAyuda.detalle(id),
    queryFn: ({ signal }) => apiFetch<DetalleSolicitud>('GET', `/ayuda/solicitudes/${id}`, { signal }),
    enabled: Number.isInteger(id) && id > 0,
  })

// ── Acciones ─────────────────────────────────────────────────────────────
function useRefrescar() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: clavesAyuda.todo })
}

export function useCrearSolicitud() {
  const refrescar = useRefrescar()
  return useMutation({
    mutationFn: (body: NuevaSolicitud) => apiFetch<DetalleSolicitud>('POST', '/ayuda/solicitudes', { body }),
    onSuccess: refrescar,
  })
}

export function useResponderSolicitud(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { texto: string; clave: string }) => apiFetch<DetalleSolicitud>('POST', `/ayuda/solicitudes/${id}/mensajes`, { body }),
    onSuccess: (d) => {
      qc.setQueryData(clavesAyuda.detalle(id), d)
      void qc.invalidateQueries({ queryKey: clavesAyuda.todo })
    },
  })
}

function useCambio(id: number, accion: 'cerrar' | 'reabrir') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<DetalleSolicitud>('POST', `/ayuda/solicitudes/${id}/${accion}`),
    onSuccess: (d) => {
      qc.setQueryData(clavesAyuda.detalle(id), d)
      void qc.invalidateQueries({ queryKey: clavesAyuda.todo })
    },
  })
}
export const useCerrarSolicitud = (id: number) => useCambio(id, 'cerrar')
export const useReabrirSolicitud = (id: number) => useCambio(id, 'reabrir')

/** La persona abrió la conversación: se apaga «Respuesta nueva». Es un aviso de cortesía: si falla no se dice nada. */
export function useMarcarVista() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<{ ok: true }>('POST', `/ayuda/solicitudes/${id}/visto`),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: clavesAyuda.resumen }); void qc.invalidateQueries({ queryKey: [...raiz, 'lista'] }) },
  })
}

// ── Utilidades ───────────────────────────────────────────────────────────
/** UUID v4 para la clave de envío (la API la usa para no duplicar un reintento). `randomUUID` no existe fuera de HTTPS: se arma con `getRandomValues`. */
export function nuevaClave(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0'))
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h.slice(8, 10).join('')}-${h.slice(10).join('')}`
}

/** «hoy · 9:15 a. m.» o «15 oct 2026 · 9:15 a. m.» (hora de Bogotá). */
export function instante(iso: string): string {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(iso))
  return `${dia === hoyISO() ? 'hoy' : fechaCorta(dia)} · ${horaDeInstante(iso)}`
}

/** El día (hora de Bogotá) de un instante, como «5 ene 2027». */
export const diaDe = (iso: string) => fechaCorta(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(iso)))

/** El plazo de una solicitud de datos, en una frase: «Vence el 13 ene 2027 · quedan 3 días hábiles». */
export function textoPlazo(p: PlazoAyuda): string {
  const fecha = fechaCorta(p.fecha_limite)
  if (p.nivel === 'cerrada') return `Plazo: ${fecha}`
  if (p.nivel === 'respondida') return p.respondida_en ? `Respondida el ${diaDe(p.respondida_en)}` : 'Respondida'
  if (p.nivel === 'vencida') return `Venció el ${fecha}`
  const n = p.dias_habiles ?? 0
  if (n === 0) return `Vence hoy (${fecha})`
  return `Vence el ${fecha} · ${n === 1 ? 'queda 1 día hábil' : `quedan ${n} días hábiles`}`
}

/** El mensaje de un tope (o del límite por IP): la API ya dice qué pasó; aquí solo se saca el correo que ofrece como salida. */
export function correoDeSoporteDelError(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null
  const c = err.datos?.correo_soporte
  return typeof c === 'string' && c ? c : (CONTACTO.correo || null)
}

/** ¿Fue un tope (de solicitudes, mensajes o por IP)? Con eso la pantalla conserva el texto y muestra el correo de soporte. */
export const esTope = (err: unknown) => err instanceof ApiError && err.status === 429

// ── Borrador local (por si se cierra la pestaña o se llega a un tope) ─────
/** Una llave por persona: en una pestaña compartida, quien entra después no ve lo que escribió la anterior. */
const llaveBorrador = (idUsuario: number) => `pc-ayuda-borrador-${idUsuario}`
export interface Borrador { categoria: CategoriaAyuda | ''; tipo_datos: TipoDatos | ''; asunto: string; mensaje: string; id_cita: string; clave: string }

/** Se guarda en la sesión de la pestaña (no en el disco): lo escrito sobrevive a un tope o a una recarga, no a cerrar la pestaña. */
export function leerBorrador(idUsuario: number): Borrador | null {
  try {
    const t = sessionStorage.getItem(llaveBorrador(idUsuario))
    if (!t) return null
    const b = JSON.parse(t) as Partial<Borrador>
    if (typeof b.clave !== 'string') return null
    return {
      categoria: (b.categoria as Borrador['categoria']) ?? '', tipo_datos: (b.tipo_datos as Borrador['tipo_datos']) ?? '',
      asunto: String(b.asunto ?? ''), mensaje: String(b.mensaje ?? ''), id_cita: String(b.id_cita ?? ''), clave: b.clave,
    }
  } catch { return null }
}
export function guardarBorrador(idUsuario: number, b: Borrador) {
  try { sessionStorage.setItem(llaveBorrador(idUsuario), JSON.stringify(b)) } catch { /* sin almacenamiento: no pasa nada */ }
}
export function borrarBorrador(idUsuario: number) {
  try { sessionStorage.removeItem(llaveBorrador(idUsuario)) } catch { /* idem */ }
}
