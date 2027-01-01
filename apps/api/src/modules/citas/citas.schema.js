import { z } from 'zod';
import { pesoKg } from '../../utils/limitesSalud.js';

export const idParamSchema = z.object({ id: z.coerce.number().int().positive().max(2147483647) });

export const programarSchema = z.object({
  id_mascota: z.number().int().positive().max(2147483647),
  id_servicio: z.number().int().positive().max(2147483647),
  id_personal: z.number().int().positive().max(2147483647),
  id_suscripcion: z.number().int().positive().max(2147483647).optional(),
  fecha: z.string().date(),
  hora_inicio: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  hora_fin: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM').optional(),
  direccion_atencion: z.string().max(150).optional(),
  // Ciudad de la visita (debe estar en CIUDADES_COBERTURA). Sin ella vale la ciudad del perfil del propietario.
  ciudad_atencion: z.string().trim().min(1).max(60).optional(),
  observaciones: z.string().max(255).optional(),
}).strict();

export const reprogramarSchema = z.object({
  fecha: z.string().date(),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Formato HH:MM'),
}).strict();

export const MOTIVOS_NO_ATENDIDA = ['Cliente ausente', 'Profesional no asistió'];

// `nota`: lo ocurrido (obligatoria al marcar «No atendida» y cuando el administrador cancela: la regla se valida en
// el servicio, que conoce el rol). `motivo` solo aplica a «No atendida»; el profesional siempre es «Cliente ausente».
export const cambiarEstadoSchema = z.object({
  estado: z.enum(['Confirmada', 'Realizada', 'Cancelada', 'No atendida']),
  nota: z.string().trim().min(1).max(500).optional(),
  motivo: z.enum(MOTIVOS_NO_ATENDIDA).optional(),
}).strict();

// Solo el administrador: corregir el motivo de una cita ya «No atendida» o autorizar una excepción (devuelve el dinero
// o el uso). `razon` queda registrada con quién y cuándo.
export const corregirNoAtendidaSchema = z.object({
  motivo: z.enum(MOTIVOS_NO_ATENDIDA).optional(),
  excepcion: z.literal(true).optional(),
  razon: z.string().trim().min(3).max(255),
}).strict().refine((d) => d.motivo !== undefined || d.excepcion === true,
  { message: 'Indica el nuevo motivo o la excepción', path: ['motivo'] });

// Solo el administrador: ampliar la vigencia del plan de una cita cuando hay que devolver un uso y el plan ya venció.
export const extenderPlanSchema = z.object({
  fecha_fin: z.string().date(),
  razon: z.string().trim().min(3).max(255),
}).strict();

export const tratamientoSchema = z.object({
  tipo_tratamiento: z.string().min(1).max(40),
  descripcion: z.string().min(1),
  medicamentos: z.string().max(255).optional(),
  dosis: z.string().max(100).optional(),
  recomendaciones: z.string().max(2000).optional(),
  proximo_control: z.string().date().optional(),
  // Valoración: queda en la historia; no se imprime en la fórmula.
  motivo: z.string().max(500).optional(),
  temperatura_c: z.number().min(30, 'La temperatura mínima es 30 °C').max(45, 'La temperatura máxima es 45 °C')
    .refine((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9, 'Máximo 1 decimal').optional(),
  hallazgos: z.string().max(2000).optional(),
  diagnostico: z.string().max(1000).optional(),
  // Exámenes pedidos sin fórmula (con fórmula, van en ella).
  examenes: z.array(z.object({ nombre: z.string().trim().min(1).max(120), nota: z.string().trim().max(200).optional() }).strict()).max(15).optional(),
  // Peso medido en la atención; también actualiza mascota.peso_kg.
  peso_kg: pesoKg
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-9, 'Máximo 2 decimales')
    .optional(),
}).strict();

// El profesional declara que va en camino y en cuántos minutos estima llegar.
export const enCaminoSchema = z.object({
  minutos: z.number().int().min(5).max(120),
}).strict();

export const calificacionSchema = z.object({
  puntaje: z.number().int().min(1).max(5),
  comentario: z.string().max(1000).optional(),
}).strict();

export const listarQuerySchema = z.object({
  estado: z.enum(['Pendiente de pago', 'Programada', 'Confirmada', 'Realizada', 'Cancelada', 'No atendida']).optional(),
  fecha: z.string().date().optional(),
  // Rango de fechas (ambos inclusivos): la agenda del profesional pide sus próximas visitas.
  desde: z.string().date().optional(),
  hasta: z.string().date().optional(),
  id_personal: z.coerce.number().int().positive().max(2147483647).optional(),
  id_mascota: z.coerce.number().int().positive().max(2147483647).optional(),
}).strict();

export const historialQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export const disponibilidadQuerySchema = z.object({
  id_servicio: z.coerce.number().int().positive().max(2147483647),
  fecha: z.string().date(),
  // Al reprogramar, la propia cita no ocupa horario (permite moverla a un tramo contiguo).
  excluir_cita: z.coerce.number().int().positive().max(2147483647).optional(),
}).strict();

// El profesional avisa que no podrá atender una visita: el motivo es obligatorio (lo lee la administración).
export const noPuedoSchema = z.object({
  motivo: z.string().trim().min(5, 'Cuenta brevemente el motivo (mínimo 5 caracteres)').max(500),
}).strict();

// Solo el administrador: pasar la visita a otro profesional, en la misma fecha y hora.
export const cambiarProfesionalSchema = z.object({
  id_personal: z.number().int().positive().max(2147483647),
}).strict();
