import { programarSchema } from '../citas/citas.schema.js';
import { z } from 'zod';

export const checkoutSchema = z.object({
  id_mascota: z.number().int().positive(),
  id_plan: z.number().int().positive(),
  medio_pago: z.enum(['Tarjeta', 'PSE', 'Efectivo', 'Otro']),
}).strict();

// Compra individual de una atención: los mismos datos de la reserva (sin id_suscripcion) y el medio de pago.
export const checkoutCitaSchema = programarSchema.omit({ id_suscripcion: true }).extend({
  medio_pago: z.enum(['Tarjeta', 'PSE', 'Efectivo', 'Otro']),
}).strict();

export const simularSchema = z.object({
  resultado: z.enum(['aprobado', 'rechazado', 'pendiente']),
}).strict();

export const referenciaSchema = z.string().regex(/^PC-[A-Z0-9]{8,32}$/);
