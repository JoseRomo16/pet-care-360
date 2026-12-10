import { z } from 'zod';

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const programarSchema = z.object({
  id_mascota: z.number().int().positive(),
  id_servicio: z.number().int().positive(),
  id_personal: z.number().int().positive(),
  id_suscripcion: z.number().int().positive().optional(),
  fecha: z.string().date(),
  hora_inicio: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  hora_fin: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM').optional(),
  direccion_atencion: z.string().max(150).optional(),
  observaciones: z.string().max(255).optional(),
}).strict();

export const cambiarEstadoSchema = z.object({
  estado: z.enum(['Confirmada', 'Realizada', 'Cancelada', 'No atendida']),
}).strict();

export const tratamientoSchema = z.object({
  tipo_tratamiento: z.string().min(1).max(40),
  descripcion: z.string().min(1),
  medicamentos: z.string().max(255).optional(),
  dosis: z.string().max(100).optional(),
  recomendaciones: z.string().max(2000).optional(),
  proximo_control: z.string().date().optional(),
}).strict();

export const calificacionSchema = z.object({
  puntaje: z.number().int().min(1).max(5),
  comentario: z.string().max(1000).optional(),
}).strict();

export const listarQuerySchema = z.object({
  estado: z.enum(['Programada', 'Confirmada', 'Realizada', 'Cancelada', 'No atendida']).optional(),
  fecha: z.string().date().optional(),
  id_personal: z.coerce.number().int().positive().optional(),
  id_mascota: z.coerce.number().int().positive().optional(),
}).strict();

export const disponibilidadQuerySchema = z.object({
  id_servicio: z.coerce.number().int().positive(),
  fecha: z.string().date(),
}).strict();
