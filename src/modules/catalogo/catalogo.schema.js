import { z } from 'zod';

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const crearServicioSchema = z.object({
  nombre: z.string().min(1).max(60),
  categoria: z.string().min(1).max(30),
  descripcion: z.string().optional(),
  duracion_min: z.number().int().positive(),
  precio_base: z.number().nonnegative(),
  requiere_veterinario: z.boolean().optional().default(false),
});

export const actualizarServicioSchema = crearServicioSchema
  .extend({ estado: z.enum(['Activo', 'Inactivo']) })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: 'Nada que actualizar' });

const servicioDelPlan = z.object({
  id_servicio: z.number().int().positive(),
  cantidad_incluida: z.number().int().positive(),
});

export const crearPlanSchema = z.object({
  nombre: z.string().min(1).max(60),
  descripcion: z.string().min(1),
  precio: z.number().nonnegative(),
  vigencia_dias: z.number().int().positive(),
  servicios: z.array(servicioDelPlan).optional().default([]),
});

export const actualizarPlanSchema = z.object({
  nombre: z.string().min(1).max(60).optional(),
  descripcion: z.string().min(1).optional(),
  precio: z.number().nonnegative().optional(),
  vigencia_dias: z.number().int().positive().optional(),
  estado: z.enum(['Activo', 'Inactivo']).optional(),
  servicios: z.array(servicioDelPlan).optional(),
}).refine((o) => Object.keys(o).length > 0, { message: 'Nada que actualizar' });
