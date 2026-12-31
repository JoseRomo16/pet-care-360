import { z } from 'zod';
import { ahoraNegocio } from '../../utils/tiempo.js';
import { EDAD_MAXIMA_ANOS, pesoKg } from '../../utils/limitesSalud.js';

/** No futura ni de hace más de 40 años, según el día de Bogotá. Solo valida lo que se envía: no toca lo ya guardado. */
const fechaNacimiento = z.string().date().superRefine((v, ctx) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return; // el formato ya lo rechaza .date()
  const hoy = ahoraNegocio().fecha;
  const minima = `${Number(hoy.slice(0, 4)) - EDAD_MAXIMA_ANOS}${hoy.slice(4)}`;
  if (v > hoy) ctx.addIssue({ code: 'custom', message: 'La fecha de nacimiento no puede ser futura' });
  else if (v < minima) ctx.addIssue({ code: 'custom', message: `La fecha de nacimiento no puede ser de hace más de ${EDAD_MAXIMA_ANOS} años` });
});

export const crearMascotaSchema = z.object({
  nombre: z.string().trim().min(1).max(40),
  especie: z.enum(['Canino', 'Felino', 'Otro']),
  raza: z.string().max(40).optional(),
  sexo: z.enum(['M', 'H']),
  fecha_nacimiento: fechaNacimiento.optional(),
  peso_kg: pesoKg.optional(),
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
