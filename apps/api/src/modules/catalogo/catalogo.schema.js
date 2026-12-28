import { z } from 'zod';
import { VIGENCIA_ANUAL } from '../../utils/planesAnuales.js';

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
  // 'Periodo' (por defecto): plan de `vigencia_dias` con sus propios servicios.
  // 'Anual': pago único de 365 días, versión de `id_plan_base`: sus servicios los pone la API (los del base × periodos).
  periodo: z.enum(['Periodo', 'Anual']).optional().default('Periodo'),
  id_plan_base: z.number().int().positive().max(2147483647).optional(),
  vigencia_dias: z.number().int().positive().max(3650).optional(),
  servicios: z.array(servicioDelPlan).max(100).optional().default([]),
}).strict().superRefine((d, ctx) => {
  const falta = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (d.periodo === 'Anual') {
    if (d.id_plan_base === undefined) falta('id_plan_base', 'Elige el plan del que es la versión anual');
    if (d.vigencia_dias !== undefined && d.vigencia_dias !== VIGENCIA_ANUAL) falta('vigencia_dias', `Un plan anual dura siempre ${VIGENCIA_ANUAL} días`);
    if (d.servicios.length > 0) falta('servicios', 'Un plan anual toma los servicios de su plan base multiplicados por sus periodos; no se envían');
  } else {
    if (d.vigencia_dias === undefined) falta('vigencia_dias', 'Obligatorio');
    if (d.id_plan_base !== undefined) falta('id_plan_base', 'Solo los planes anuales tienen plan base');
  }
});

export const actualizarPlanSchema = z.object({
  nombre: z.string().min(1).max(60).optional(),
  descripcion: z.string().min(1).max(2000).optional(),
  precio: z.number().nonnegative().max(1e9).optional(),
  vigencia_dias: z.number().int().positive().max(3650).optional(),
  estado: z.enum(['Activo', 'Inactivo']).optional(),
  servicios: z.array(servicioDelPlan).max(100).optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'Nada que actualizar' });
