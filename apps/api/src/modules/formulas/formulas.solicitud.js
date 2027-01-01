// Lo que ENVÍA el veterinario (la API arma con ello y con sus datos el contenido de la fórmula, que valida formulas.schema.js).
// Aquí solo va lo que ese contenido no revisa: el envío, las declaraciones y los límites de lo que además se guarda en la ficha.
import { z } from 'zod';
import { pesoKg } from '../../utils/limitesSalud.js';

const medicamento = z.looseObject({
  // 2 a 80: el nombre pasa también a «qué toma ahora».
  nombre: z.string().trim().min(2, 'Escribe el nombre').max(80, 'Máximo 80 caracteres'),
  inicio: z.iso.date().optional(), // por defecto, el día de la emisión
});

const campos = {
  alergias_revisadas: z.literal(true, { error: 'Confirma que revisaste las alergias' }),
  sin_control_especial: z.literal(true, { error: 'Declara que la fórmula no incluye medicamentos de control especial' }),
  peso_kg: pesoKg.optional(),
  motivo_sin_peso: z.string().trim().min(1).max(200).optional(),
  alergias_adicionales: z.array(z.string().trim().min(2).max(80)).max(10).default([]),
  medicamentos: z.array(medicamento).min(1, 'Agrega al menos un medicamento').max(20),
  // El resto lo valida el contenido completo (largos, caracteres que se pueden imprimir, fechas).
  diagnostico: z.unknown().optional(),
  antecedentes: z.unknown().optional(),
  pronostico: z.unknown().optional(),
  examenes_solicitados: z.unknown().optional(),
  recomendaciones: z.unknown().optional(),
  nota_compra: z.unknown().optional(),
  proximo_control: z.unknown().optional(),
};

const conPeso = (d, ctx) => {
  if (d.peso_kg == null && !d.motivo_sin_peso) {
    ctx.addIssue({ code: 'custom', path: ['peso_kg'], message: 'Escribe el peso o el motivo por el que no se pudo pesar' });
  }
};

export const vistaPreviaSchema = z.object({ clave: z.uuid().optional(), ...campos }).strict().superRefine(conPeso);
export const emitirSchema = z.object({ clave: z.uuid(), ...campos }).strict().superRefine(conPeso);
export const anularSchema = z.object({ motivo: z.string().trim().min(3, 'Escribe por qué la anulas').max(300) }).strict();
export const firmaSchema = z.object({ imagen: z.string().min(1).max(280_000) }).strict();
