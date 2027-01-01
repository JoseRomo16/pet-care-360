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
  /** Hay al menos un profesional disponible que pueda atenderlo (el API lo calcula). */
  atendible?: boolean
  /** Cargo que exige para asignarlo (el API aplica la misma regla al agendar): `null` = cualquier profesional. */
  cargo_requerido?: 'Médico veterinario' | 'Estilista' | null
}

export interface ServicioDePlan {
  id_servicio: number
  nombre: string
  categoria: string
  cantidad_incluida: number
  /** Precio de lista del servicio (pesos). */
  precio_base: number
  valor_lista: number
  /** Lo que cuesta, en promedio, cada uso incluido (reparto proporcional del precio del plan; no es un precio aparte). */
  equivale_a: number
}

export interface Plan {
  id_plan: number
  nombre: string
  descripcion: string
  precio: string
  vigencia_dias: number
  estado: 'Activo' | 'Inactivo'
  /** 'Anual': pago único de 365 días (versión de 12 o 4 planes por periodo). Ausente en respuestas antiguas. */
  periodo?: 'Periodo' | 'Anual'
  id_plan_base?: number | null
  /** Cuántas veces cabe un plan por periodo en un año (30 días → 12, 100 → 3); 0 = no tiene versión anual. Siempre 0 en los anuales. */
  periodos_anuales?: number
  servicios: ServicioDePlan[]
  /** Suma de precio de lista × unidades incluidas. */
  valor_por_separado: number
  /** valor_por_separado − precio del plan (nunca negativo). */
  ahorro: number
  ahorro_pct: number
}

export type EstadoCita = 'Pendiente de pago' | 'Programada' | 'Confirmada' | 'Realizada' | 'Cancelada' | 'No atendida'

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
  /** Ciudad de la visita (la elige quien agenda; hoy solo hay cobertura en las ciudades de GET /configuracion). */
  ciudad_atencion: string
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
  /** Quién no estuvo cuando la visita quedó «No atendida»; null en las antiguas o en otros estados. */
  motivo_no_atendida?: MotivoNoAtendida | null
  /** Solo equipo: cuándo el profesional avisó que no podrá atender (null si no avisó). El cliente nunca lo recibe. */
  no_puede_en?: string | null
  /** Solo administrador: nombre del propietario. */
  cliente?: string
}

/** Mascota encontrada por el administrador para agendarle una cita (sin datos de contacto). */
export interface MascotaEncontrada {
  id_mascota: number
  nombre: string
  especie: Especie
  raza: string | null
  propietario: string
  ciudad: string | null
}

/** Profesional que podría tomar una visita (cambio de profesional). */
export interface ProfesionalOpcion {
  id_personal: number
  nombre: string
  cargo: string
}

export type MotivoNoAtendida = 'Cliente ausente' | 'Profesional no asistió'

/** Políticas de tiempo de la API (la web las muestra, nunca las repite como números fijos). */
export interface Politicas {
  cancelar_antelacion_min: number
  reprogramar_antelacion_min: number
  no_atendida_espera_min: number
  politica_no_atendida_activa: boolean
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
  motivo?: string | null
  /** NUMERIC: llega como texto. */
  temperatura_c?: string | number | null
  hallazgos?: string | null
  diagnostico?: string | null
}

export interface Calificacion {
  id_calificacion: number
  puntaje: number
  comentario: string | null
  fecha: string
}

export interface CitaDetalle extends Omit<Cita, 'mascota' | 'especie' | 'personal' | 'cliente'> {
  /** Solo equipo: lo que escribió el profesional al avisar que no podrá atender. */
  no_puede_motivo?: string | null
  mascota: {
    nombre: string; especie: Especie; raza: string | null
    /** Solo para el profesional y el administrador: información de seguridad de la mascota. */
    condiciones_medicas?: string | null
    sexo?: 'M' | 'H'
    fecha_nacimiento?: string | null
    esterilizado?: boolean
    /** Alergias y enfermedades vigentes; `null` = no corresponde mostrarlas (no es «no tiene»). */
    condiciones?: Pick<CondicionMascota, 'tipo' | 'descripcion' | 'origen'>[] | null
  }
  duracion_min: number
  /** Categoría del servicio (p. ej. «Estética» para baño y peluquería). */
  categoria?: string
  personal: { nombre: string; cargo: string }
  tratamiento: Tratamiento | null
  calificacion: Calificacion | null
  /** Plan que cubre la cita (consume 1 uso); null si se pagó individualmente o la creó el equipo. */
  plan: {
    id_suscripcion: number; nombre: string
    /** 'incluido' cuenta, 'descontado' (el cliente no estuvo) o 'devuelto'. */
    uso: 'incluido' | 'descontado' | 'devuelto'
    /** Solo administrador: el uso volvió a un plan ya vencido y hay que ampliar su vigencia. */
    requiere_extension?: boolean
    /** El plan se pagó en el otro modo de pago (de prueba o real) y la cita no se puede reprogramar. */
    otro_modo?: true
    fecha_fin?: string
  } | null
  /** Pago individual aprobado; null si no hay. */
  cobro: {
    valor: string
    referencia: string
    medio_pago: MedioPago
    /** ¿Cancelar ahora devolvería el dinero? */
    devolucion_si_cancela: boolean
    /** 'pasarela' = anulación automática por tarjeta; 'manual' = la procesa el equipo. */
    devolucion_metodo: 'pasarela' | 'manual'
  } | null
  devolucion: Devolucion | null
  cliente?: { nombres: string; apellidos: string; telefono: string }
  /** Último instante (ISO con zona de Bogotá) en que el cliente puede cancelar / reprogramar; null si la cita está cerrada. */
  cancelable_hasta: string | null
  reprogramable_hasta: string | null
  /** Solo equipo: desde cuándo se habilita «Marcar realizada» y «No atendida» (la API decide la regla). */
  realizable_desde?: string | null
  no_atendida_desde?: string | null
  nota_no_atendida?: string | null
  excepcion_devolucion?: boolean
  excepcion_motivo?: string | null
  excepcion_en?: string | null
  /** Por qué se canceló: lo escribe el administrador al cancelar, o lo pone el sistema cuando el pago se rechazó o venció. */
  motivo_cancelacion?: string | null
  /** La reserva se canceló por el pago (rechazado, vencido o aprobado tarde): nunca llegó a «Programada». */
  cancelada_por_pago?: boolean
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
  /** Por qué el día no tiene horarios: festivo, hoy ya pasó o sin profesionales. */
  motivo_sin_horarios?: string | null
}

export type EstadoDevolucion = 'Solicitada' | 'Procesada' | 'Fallida' | 'Pendiente manual'

export interface Devolucion {
  id_devolucion: number
  id_pago: number
  id_cita: number | null
  monto: string
  estado: EstadoDevolucion
  metodo: 'pasarela' | 'manual'
  nota: string | null
  fecha_solicitud: string
  fecha_proceso: string | null
}

export type EstadoEfectivo = 'Vigente' | 'Agotado' | 'Vencido' | 'Pendiente' | 'Cancelada'

export interface UsoServicio {
  id_servicio: number
  nombre: string
  incluidos: number
  usados: number
  restantes: number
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
  /** Estado derivado: Vigente (con usos y a tiempo), Agotado, Vencido, Pendiente de pago o Cancelada. */
  estado_efectivo: EstadoEfectivo
  usos_por_servicio: UsoServicio[]
  vigencia_restante_dias: number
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
  /** % del valor de cada visita que se le paga (solo lo ve la administración). `null` = sin definir. */
  porcentaje_pago: number | null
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

/** Quién lo dijo: PetCare la aplicó en una visita, la informó el propietario o la agregó un veterinario. */
export type OrigenSalud = 'cliente' | 'veterinario'
export type PrecisionFecha = 'exacta' | 'mes' | 'desconocida'

/** Última aplicación de una vacuna, de PetCare (`id_tratamiento`) o informada (`id_vacuna`). */
export interface VacunaHistorial {
  id_tratamiento: number | null
  id_vacuna: number | null
  nombre: string
  aplicada: string
  /** 'mes': solo se sabe el mes y el año (`aplicada` es el día 1). */
  aplicada_precision: 'exacta' | 'mes'
  proxima: string | null
  estado: EstadoVacuna
  origen: 'petcare' | OrigenSalud
  /** Quien la aplicó (PetCare) o la agregó (veterinario). */
  profesional: string | null
  veterinaria: string | null
  verificada_por: string | null
  verificada_en: string | null
}

/** Vacuna de la que nadie recuerda la fecha: nunca está «Al día». */
export type VacunaSinFecha = Omit<VacunaHistorial, 'aplicada' | 'aplicada_precision' | 'estado'> & {
  aplicada: null; aplicada_precision: 'desconocida'; estado: 'Vencida' | 'Por vencer' | 'Sin fecha'
}

/** Vacuna vencida de una mascota del cliente (Inicio). */
export interface VacunaPendiente {
  id_mascota: number
  mascota: string
  vacuna: string
  aplicada: string
  proxima: string | null
}

/** Una visita ya atendida en el historial del profesional, con la calificación que dejó el cliente (si la dejó). */
export interface VisitaHistorial {
  id_cita: number
  fecha: string
  hora_inicio: string
  estado: 'Realizada' | 'No atendida'
  motivo: string | null
  servicio: string
  mascota: string
  calificacion: { puntaje: number; comentario: string | null } | null
}

export interface HistorialProfesional {
  resumen: { realizadas: number; calificacion: { promedio: number | null; cantidad: number } }
  data: VisitaHistorial[]
  meta: { page: number; limit: number; total: number }
}

export interface HistorialMascota {
  /** Del más reciente al más antiguo. */
  tratamientos: TratamientoHistorial[]
  /** Ascendente por fecha; solo tratamientos con peso. */
  pesos: { fecha: string; peso_kg: number }[]
  /** Vencida, Por vencer, Al día, Sin refuerzo. */
  vacunas: VacunaHistorial[]
  vacunas_sin_fecha: VacunaSinFecha[]
}

// ── Datos de salud anteriores a PetCare (GET /mascotas/:id/salud) ────────
interface RegistroSalud {
  origen: OrigenSalud
  /** Nombre del veterinario que lo agregó. */
  registrada_por: string | null
  puede_editar: boolean
  /** Se envía al corregir o verificar: si el registro cambió, la API lo rechaza. */
  version: number
}

export interface VacunaRegistro extends RegistroSalud {
  id_vacuna: number
  nombre: string
  fecha: string | null
  fecha_precision: PrecisionFecha
  proximo_refuerzo: string | null
  veterinaria: string | null
  verificada_por: string | null
  verificada_en: string | null
  puede_verificar: boolean
}

export interface MedicamentoMascota extends RegistroSalud {
  id_medicamento: number
  nombre: string
  para_que: string | null
  dosis: string | null
  frecuencia: string | null
  desde: string | null
  /** `null` = aún lo toma. */
  hasta: string | null
  actual: boolean
  indicado_por: string | null
  /** Solo si viene de una fórmula emitida: no se edita (si está mal, se anula la fórmula). */
  formula?: { id_formula: number; consecutivo: string } | null
  etapas?: { dosis: string; frecuencia: string; duracion: string }[]
}

export interface CondicionMascota extends RegistroSalud {
  id_condicion: number
  tipo: 'alergia' | 'enfermedad'
  descripcion: string
}

export interface SaludMascota {
  /** 'cuidados' (personal que no es veterinario): solo alergias y enfermedades. */
  alcance: 'completo' | 'cuidados'
  condiciones: CondicionMascota[]
  medicamentos: MedicamentoMascota[]
  vacunas: VacunaRegistro[]
  /** Exámenes que pidió un veterinario y siguen pendientes. */
  examenes: { id_examen: number; nombre: string; nota: string | null; creado_en: string }[]
}
