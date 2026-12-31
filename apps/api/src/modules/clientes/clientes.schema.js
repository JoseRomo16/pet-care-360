import { z } from 'zod';
import { limpiarTexto } from '../ayuda/ayuda.schema.js';

const entero = (max) => z.coerce.number().int().min(1).max(max);

export const idSchema = z.object({ id: entero(2147483647) });

export const listarSchema = z.object({
  q: z.string().transform((v) => limpiarTexto(v)).pipe(z.string().max(80)).optional(),
  cuenta: z.enum(['activa', 'por_activar', 'inactiva']).optional(),
  plan: z.enum(['vigente']).optional(),
  page: entero(100000).default(1),
  limit: entero(100).default(20),
}).strict();
