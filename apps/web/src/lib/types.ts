// Tipos del contrato de la API (apps/api/specs/api-contract.md).
// NUMERIC llega como string desde PostgreSQL; DATE como 'YYYY-MM-DD'; TIME como 'HH:MM:SS'.

export type Rol = 'Cliente' | 'Personal' | 'Administrador'

export interface Usuario {
  id_usuario: number
  tipo_documento: 'CC' | 'CE' | 'PAS'
  numero_documento: string
  nombres: string
  apellidos: string
  correo: string
  telefono: string
  direccion: string
  ciudad: string
  rol: Rol
  autoriza_datos: boolean
  fecha_registro: string
  estado: 'Activo' | 'Inactivo'
}

export type Especie = 'Canino' | 'Felino' | 'Otro'

export interface Mascota {
  id_mascota: number
  nombre: string
  especie: Especie
  raza: string | null
  sexo: 'M' | 'H'
  fecha_nacimiento: string | null
  peso_kg: string | null
  color: string | null
  esterilizado: boolean
  condiciones_medicas: string | null
  estado: 'Activa' | 'Inactiva' | 'Fallecida'
}

export interface Servicio {
  id_servicio: number
  nombre: string
  categoria: string
  descripcion: string | null
  duracion_min: number
  precio_base: string
  requiere_veterinario: boolean
  estado: 'Activo' | 'Inactivo'
}

export interface ServicioDePlan {
  id_servicio: number
  nombre: string
  categoria: string
  cantidad_incluida: number
}

export interface Plan {
  id_plan: number
  nombre: string
  descripcion: string
  precio: string
  vigencia_dias: number
  estado: 'Activo' | 'Inactivo'
  servicios: ServicioDePlan[]
}

export type EstadoCita = 'Programada' | 'Confirmada' | 'Realizada' | 'Cancelada' | 'No atendida'

export interface Cita {
  id_cita: number
  id_mascota: number
  id_servicio: number
  id_personal: number
  id_suscripcion: number | null
  fecha: string
  hora_inicio: string
  hora_fin: string
  direccion_atencion: string
  estado: EstadoCita
  observaciones: string | null
  mascota: string
  especie: Especie
  servicio: string
  personal: string
  /** Instante (ISO-8601) en que el profesional avisó que va en camino; null si no ha avisado. */
  en_camino_desde: string | null
  /** Llegada estimada (ISO-8601); se limpia al cerrar la cita. */
  llegada_estimada: string | null
}

export interface Tratamiento {
  id_tratamiento: number
  tipo_tratamiento: string
  descripcion: string
  medicamentos: string | null
  dosis: string | null
  recomendaciones: string | null
  proximo_control: string | null
  fecha_registro: string
}

export interface Calificacion {
  id_calificacion: number
  puntaje: number
  comentario: string | null
  fecha: string
}

export interface CitaDetalle extends Omit<Cita, 'mascota' | 'especie' | 'personal'> {
  mascota: { nombre: string; especie: Especie; raza: string | null }
  duracion_min: number
  /** Categoría del servicio (p. ej. «Estética» para baño y peluquería). */
  categoria?: string
  personal: { nombre: string; cargo: string }
  tratamiento: Tratamiento | null
  calificacion: Calificacion | null
  cliente?: { nombres: string; apellidos: string; telefono: string }
}

export interface Horario {
  hora_inicio: string
  hora_fin: string
  disponible: boolean
  id_personal?: number
  personal?: string
}

export interface Disponibilidad {
  fecha: string
  id_servicio: number
  duracion_min: number
  horarios: Horario[]
}

export interface Suscripcion {
  id_suscripcion: number
  id_mascota: number
  mascota: string
  id_plan: number
  plan: string
  fecha_inicio: string
  fecha_fin: string
  estado: 'Pendiente' | 'Activa' | 'Vencida' | 'Cancelada'
  usos_incluidos: number
  usos_restantes: number
}

export type MedioPago = 'Tarjeta' | 'PSE' | 'Efectivo' | 'Otro'

export type Cargo = 'Médico veterinario' | 'Auxiliar' | 'Estilista' | 'Entrenador' | 'Cuidador'

export interface Personal {
  id_personal: number
  numero_documento: string
  nombres: string
  apellidos: string
  cargo: Cargo
  tarjeta_profesional: string | null
  telefono: string
  correo: string
  zona_cobertura: string | null
  estado: 'Disponible' | 'Inactivo'
  tiene_cuenta: boolean
  /** Cuenta creada por la administración que aún no se activó (el profesional no ha elegido contraseña). */
  activacion_pendiente: boolean
}

// ── Historial de salud (GET /mascotas/:id/historial) ─────────────────────
export interface TratamientoHistorial {
  id_tratamiento: number
  id_cita: number
  fecha: string
  servicio: string
  categoria: string
  profesional: string
  tipo_tratamiento: string
  descripcion: string
  medicamentos: string | null
  dosis: string | null
  recomendaciones: string | null
  proximo_control: string | null
  peso_kg: number | null
}

export type EstadoVacuna = 'Vencida' | 'Por vencer' | 'Al día' | 'Sin refuerzo'

export interface VacunaHistorial {
  id_tratamiento: number
  nombre: string
  aplicada: string
  proxima: string | null
  estado: EstadoVacuna
}

export interface HistorialMascota {
  /** Del más reciente al más antiguo. */
  tratamientos: TratamientoHistorial[]
  /** Ascendente por fecha; solo tratamientos con peso. */
  pesos: { fecha: string; peso_kg: number }[]
  /** Vencida, Por vencer, Al día, Sin refuerzo. */
  vacunas: VacunaHistorial[]
}
