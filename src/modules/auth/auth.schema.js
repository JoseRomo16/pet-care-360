import { z } from 'zod';

export const registerSchema = z.object({
  tipo_documento: z.enum(['CC', 'CE', 'TI', 'PAS']),
  numero_documento: z.string().min(5).max(20),
  nombres: z.string().min(1).max(60),
  apellidos: z.string().min(1).max(60),
  correo: z.string().email().max(100),
  telefono: z.string().min(7).max(15),
  direccion: z.string().min(1).max(150),
  ciudad: z.string().min(1).max(60),
  contrasena: z.string().min(8).max(72),
  autoriza_datos: z.boolean(),
});

export const loginSchema = z.object({
  correo: z.string().email(),
  contrasena: z.string().min(1),
});
