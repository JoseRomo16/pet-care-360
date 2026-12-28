import { z } from 'zod';

export const crearMascotaSchema = z.object({
  nombre: z.string().trim().min(1).max(40),
  especie: z.enum(['Canino', 'Felino', 'Otro']),
  raza: z.string().max(40).optional(),
  sexo: z.enum(['M', 'H']),
  fecha_nacimiento: z.string().date().optional(),
  peso_kg: z.number().positive().max(999).optional(),
  color: z.string().max(30).optional(),
  esterilizado: z.boolean().optional().default(false),
  condiciones_medicas: z.string().max(1000).optional(),
}).strict();

// Para PATCH: todos opcionales, al menos uno.
export const actualizarMascotaSchema = crearMascotaSchema.partial().refine(
  (obj) => Object.keys(obj).length > 0,
  { message: 'Debe enviar al menos un campo para actualizar' },
);

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive().max(2147483647),
});

// Búsqueda del administrador (mínimo 2 letras: no se vuelca la lista completa de clientes).
export const buscarQuerySchema = z.object({
  q: z.string().trim().min(2, 'Escribe al menos 2 letras').max(60),
}).strict();
