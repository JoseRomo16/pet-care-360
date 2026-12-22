import { z } from 'zod';
import { TIPOS, RETIRABLES } from './versiones.js';

export const otorgarSchema = z.object({
  tipos: z.array(z.enum(TIPOS)).min(1).max(TIPOS.length),
  origen: z.enum(['reaceptacion', 'mascota', 'perfil']).default('perfil'),
}).strict();

export const tipoParamSchema = z.object({ tipo: z.enum(RETIRABLES) });
