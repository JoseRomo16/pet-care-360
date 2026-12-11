import { z } from 'zod';

// Contraseña: mínimo 8, con al menos una letra y un dígito. Máximo 72 (límite de bcrypt).
const contrasena = z.string().min(8).max(72)
  .regex(/[A-Za-z]/, 'Debe contener al menos una letra')
  .regex(/[0-9]/, 'Debe contener al menos un número');

export const registerSchema = z.object({
  tipo_documento: z.enum(['CC', 'CE', 'TI', 'PAS']),
  numero_documento: z.string().min(5).max(20),
  nombres: z.string().min(1).max(60),
  apellidos: z.string().min(1).max(60),
  correo: z.string().email().max(100),
  telefono: z.string().min(7).max(15),
  direccion: z.string().min(1).max(150),
  ciudad: z.string().min(1).max(60),
  contrasena,
  autoriza_datos: z.boolean(),
}).strict();

export const loginSchema = z.object({
  correo: z.string().email(),
  contrasena: z.string().min(1).max(72),
}).strict();

export const forgotPasswordSchema = z.object({
  correo: z.string().email(),
}).strict();

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  contrasena,
}).strict();

// Perfil propio (spec 07 §5): solo datos de contacto; correo, documento y rol no se editan.
export const actualizarPerfilSchema = z.object({
  nombres: z.string().min(1).max(60).optional(),
  apellidos: z.string().min(1).max(60).optional(),
  telefono: z.string().min(7).max(15).optional(),
  direccion: z.string().min(1).max(150).optional(),
  ciudad: z.string().min(1).max(60).optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'Debe enviar al menos un campo' });
