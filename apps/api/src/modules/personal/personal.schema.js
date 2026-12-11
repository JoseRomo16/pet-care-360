import { z } from 'zod';

const CARGOS = ['Médico veterinario', 'Auxiliar', 'Estilista', 'Entrenador', 'Cuidador'];

// Misma política de contraseña que el registro (auth.schema.js).
const contrasena = z.string().min(8).max(72)
  .regex(/[A-Za-z]/, 'Debe contener al menos una letra')
  .regex(/[0-9]/, 'Debe contener al menos un número');

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const crearPersonalSchema = z.object({
  numero_documento: z.string().min(5).max(20),
  nombres: z.string().min(1).max(60),
  apellidos: z.string().min(1).max(60),
  cargo: z.enum(CARGOS),
  tarjeta_profesional: z.string().min(1).max(20).optional(),
  telefono: z.string().min(7).max(15),
  correo: z.string().email().max(100),
  zona_cobertura: z.string().max(60).optional(),
  id_empresa: z.number().int().positive().optional(),
  cuenta: z.object({
    contrasena,
    direccion: z.string().min(1).max(150),
    ciudad: z.string().min(1).max(60),
    autoriza_datos: z.boolean(),
  }).strict().optional(),
}).strict().refine(
  (d) => d.cargo !== 'Médico veterinario' || !!d.tarjeta_profesional,
  { message: 'La tarjeta profesional es obligatoria para médicos veterinarios', path: ['tarjeta_profesional'] },
);

export const actualizarPersonalSchema = z.object({
  telefono: z.string().min(7).max(15).optional(),
  zona_cobertura: z.string().max(60).optional(),
  cargo: z.enum(CARGOS).optional(),
  tarjeta_profesional: z.string().min(1).max(20).optional(),
  estado: z.enum(['Disponible', 'Inactivo']).optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'Nada que actualizar' });
