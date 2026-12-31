import { z } from 'zod';

// Texto de una línea: sin espacios de sobra. Los opcionales aceptan null o vacío para poder borrarlos al corregir.
const texto = (max, min = 2) => z.string().transform((s) => s.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(min, min > 1 ? `Escribe al menos ${min} letras` : undefined).max(max));
const opcional = (max) => z.string().transform((s) => s.trim().replace(/\s+/g, ' ')).pipe(z.string().max(max))
  .transform((s) => s || null).nullable().optional();
const fecha = z.string().date();
const version = z.number().int().positive().max(2147483647);
const id = z.coerce.number().int().positive().max(2147483647);

export const mascotaParamSchema = z.object({ id });
export const registroParamSchema = z.object({ id, idRegistro: id });

const vacuna = {
  nombre: texto(40),
  // Con precisión 'mes' basta 'YYYY-MM'.
  fecha: z.union([fecha, z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)], { error: 'Fecha no válida' }).nullable().optional(),
  fecha_precision: z.enum(['exacta', 'mes', 'desconocida']),
  proximo_refuerzo: fecha.nullable().optional(),
  veterinaria: opcional(80),
};
const medicamento = {
  nombre: texto(80),
  para_que: opcional(120),
  dosis: opcional(120),
  frecuencia: opcional(120),
  desde: fecha.nullable().optional(),
  hasta: fecha.nullable().optional(), // null = aún lo toma
  indicado_por: opcional(80),
};
const condicion = { tipo: z.enum(['alergia', 'enfermedad']), descripcion: texto(160) };

/** Al corregir: todo opcional, `version` obligatoria (la que la persona vio) y al menos un campo. */
const alCorregir = (campos) => z.object(campos).partial().extend({ version }).strict()
  .refine((o) => Object.keys(o).length > 1, { message: 'Debe enviar al menos un campo para actualizar' });

export const crear = {
  vacunas: z.object(vacuna).strict(),
  medicamentos: z.object(medicamento).strict(),
  condiciones: z.object(condicion).strict(),
};
export const corregir = {
  vacunas: alCorregir(vacuna),
  medicamentos: alCorregir(medicamento),
  condiciones: alCorregir(condicion),
};
export const verificarSchema = z.object({ version }).strict();
