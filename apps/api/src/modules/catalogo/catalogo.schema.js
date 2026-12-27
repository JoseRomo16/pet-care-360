import { z } from 'zod';

export const idParamSchema = z.object({ id: z.coerce.number().int().positive().max(2147483647) });

export const crearServicioSchema = z.object({
  nombre: z.string().min(1).max(60),
  categoria: z.string().min(1).max(30),
  descripcion: z.string().max(1000).optional(),
  duracion_min: z.number().int().positive().max(1440),
  precio_base: z.number().nonnegative().max(1e9),
  requiere_veterinario: z.boolean().optional().default(false),
}).strict();

export const actualizarServicioSchema = crearServicioSchema
  .extend({ estado: z.enum(['Activo', 'Inactivo']) })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: 'Nada que actualizar' });

const servicioDelPlan = z.object({
  id_servicio: z.number().int().positive(),
  cantidad_incluida: z.number().int().positive().max(1000),
}).strict();

export const crearPlanSchema = z.object({
  nombre: z.string().min(1).max(60),
  descripcion: z.string().min(1).max(2000),
  precio: z.number().nonnegative().max(1e9),
  vigencia_dias: z.number().int().positive().max(3650),
  servicios: z.array(servicioDelPlan).max(100).optional().default([]),
}).strict();

export const actualizarPlanSchema = z.object({
  nombre: z.string().min(1).max(60).optional(),
  descripcion: z.string().min(1).max(2000).optional(),
  precio: z.number().nonnegative().max(1e9).optional(),
  vigencia_dias: z.number().int().positive().max(3650).optional(),
  estado: z.enum(['Activo', 'Inactivo']).optional(),
  servicios: z.array(servicioDelPlan).max(100).optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'Nada que actualizar' });
