import { z } from 'zod';

export const contratarSchema = z.object({
  id_mascota: z.number().int().positive(),
  id_plan: z.number().int().positive(),
  medio_pago: z.enum(['Tarjeta', 'PSE', 'Efectivo', 'Otro']),
}).strict();
