import { z } from 'zod';
import { contrasenaNueva } from '../../utils/politicaContrasena.js';

// Contraseña nueva: la regla vive en utils/politicaContrasena.js (una sola definición).
const contrasena = contrasenaNueva;

const datosPropietario = {
  tipo_documento: z.enum(['CC', 'CE', 'PAS']),
  // El formato de documento y celular lo valida y normaliza el servicio (utils/datosContacto.js): aquí solo se acota el
  // largo de lo que se escribe (con puntos, espacios o +57 pasa de 15 caracteres).
  numero_documento: z.string().min(5).max(30),
  nombres: z.string().min(1).max(60),
  apellidos: z.string().min(1).max(60),
  telefono: z.string().min(7).max(30),
  direccion: z.string().min(1).max(150),
  ciudad: z.string().min(1).max(60),
  autoriza_datos: z.boolean(),
  acepta_terminos: z.boolean(),
  // Solo mayores de edad: la declaración es obligatoria y debe ser exactamente `true` (si falta o es false, 400).
  declara_mayor_edad: z.literal(true, { message: 'Debes declarar que eres mayor de 18 años para crear la cuenta' }),
};

export const registerSchema = z.object({
  ...datosPropietario,
  correo: z.string().email().max(100),
  contrasena,
}).strict();

// ID token de Google (JWT). El correo sale del token, nunca del cuerpo.
const credential = z.string().min(20).max(4096);

export const googleSchema = z.object({ credential }).strict();

export const googleRegistroSchema = z.object({ credential, ...datosPropietario }).strict();

// La contraseña del registro acompaña al token: un clic en el enlace no basta, así quien
// registró el correo de otra persona con una clave suya no puede activar la cuenta por ella.
// En cuentas creadas por el administrador (contrasena_pendiente) es la contraseña NUEVA que
// elige su dueño; la política se valida en el servicio, según el tipo de cuenta.
export const activarSchema = z.object({
  token: z.string().min(20).max(200),
  contrasena: z.string().min(1).max(72),
}).strict();

export const reenviarActivacionSchema = z.object({
  correo: z.string().email().max(100),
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
  telefono: z.string().min(7).max(30).optional(),
  direccion: z.string().min(1).max(150).optional(),
  ciudad: z.string().min(1).max(60).optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'Debe enviar al menos un campo' });
