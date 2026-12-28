import { z } from 'zod';

const CARGOS = ['Médico veterinario', 'Auxiliar', 'Estilista', 'Entrenador', 'Cuidador'];

export const idParamSchema = z.object({ id: z.coerce.number().int().positive().max(2147483647) });

export const crearPersonalSchema = z.object({
  // Como en el registro: el formato lo valida y normaliza el servicio (utils/datosContacto.js). Sin tipo, CC.
  tipo_documento: z.enum(['CC', 'CE', 'PAS']).default('CC'),
  numero_documento: z.string().min(5).max(30),
  nombres: z.string().min(1).max(60),
  apellidos: z.string().min(1).max(60),
  cargo: z.enum(CARGOS),
  tarjeta_profesional: z.string().min(1).max(20).optional(),
  telefono: z.string().min(7).max(30),
  correo: z.string().email().max(100),
  zona_cobertura: z.string().max(60).optional(),
  id_empresa: z.number().int().positive().optional(),
  cuenta: z.object({
    direccion: z.string().min(1).max(150),
    ciudad: z.string().min(1).max(60),
    autoriza_datos: z.boolean(),
  }).strict().optional(),
}).strict().refine(
  (d) => d.cargo !== 'Médico veterinario' || !!d.tarjeta_profesional,
  { message: 'La tarjeta profesional es obligatoria para médicos veterinarios', path: ['tarjeta_profesional'] },
);

export const actualizarPersonalSchema = z.object({
  telefono: z.string().min(7).max(30).optional(),
  zona_cobertura: z.string().max(60).optional(),
  cargo: z.enum(CARGOS).optional(),
  tarjeta_profesional: z.string().min(1).max(20).optional(),
  estado: z.enum(['Disponible', 'Inactivo']).optional(),
  // % del valor de cada visita que se le paga (Finanzas). null = «sin definir». Hasta 2 decimales.
  porcentaje_pago: z.number().min(0).max(100).refine((v) => Math.round(v * 100) / 100 === v, 'Máximo 2 decimales').nullable().optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'Nada que actualizar' });
