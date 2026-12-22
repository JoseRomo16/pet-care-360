import { z } from 'zod';

export const MAX_FOTO_BYTES = 60 * 1024;

// Base64 puro (sin prefijo data:). El tipo real se decide por los bytes, no por lo que diga el cliente.
export const fotoSchema = z.object({
  imagen: z.string().min(16).max(Math.ceil(MAX_FOTO_BYTES / 3) * 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Debe ser una imagen en base64'),
}).strict();

export const preferenciasSchema = z.object({
  correo_recordatorio_cita: z.boolean().optional(),
  correo_control_salud: z.boolean().optional(),
  correo_agenda: z.boolean().optional(),
  medio_pago_preferido: z.enum(['Tarjeta', 'PSE', 'Efectivo', 'Otro']).nullable().optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'Debe enviar al menos un campo' });

export const contrasenaSchema = z.object({
  actual: z.string().min(1).max(72),
  nueva: z.string().min(8).max(72)
    .regex(/[A-Za-z]/, 'Debe contener al menos una letra')
    .regex(/[0-9]/, 'Debe contener al menos un número'),
}).strict();
