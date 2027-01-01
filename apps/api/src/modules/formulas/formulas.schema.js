// «Contenido de la fórmula»: copia de los datos impresos. Todo es JSON (la firma va en base64), para guardarlo tal cual al emitir y
// poder reimprimirlo aunque después cambien la cuenta, la mascota o el profesional. Spec: features/14-formula-medica.md.
import { z } from 'zod';
import { limpiarTexto, noImprimibles } from './formulas.texto.js';
import { MAX_DIAS_ETAPA, diaEnColombia, esFecha, problemasDeEtapas } from './formulas.etapas.js';
import { FIRMA, FirmaInvalida, revisarFirma } from './formulas.firma.js';

export const LIMITES = Object.freeze({ medicamentos: 20, etapas: 6, alergias: 40, examenes: 15, ficha: 4000 });

// El largo se mide después de limpiar, pero se corta antes un texto descomunal para no gastar memoria en él.
const base = (max, opciones) => z.string().max(max * 4, `Máximo ${max} caracteres`)
  .transform((t) => limpiarTexto(t, opciones))
  .pipe(z.string().min(1, 'Escribe este dato').max(max, `Máximo ${max} caracteres`));
const texto = (max) => base(max);
const parrafo = (max) => base(max, { multilinea: true });

// En un medicamento no se acepta un carácter que saldría como «□»: podría cambiar lo que se entiende. En los demás datos (el nombre
// de una mascota con un emoji, por ejemplo) sí, para no impedir la emisión por algo que el profesional no escribió.
const estricto = (esquema) => esquema.superRefine((t, ctx) => {
  const raros = noImprimibles(t);
  if (raros.length) ctx.addIssue({ code: 'custom', message: `No se puede imprimir: ${raros.slice(0, 5).join(' ')}. Escríbelo de otra forma.` });
});
// Opcional: ausente, null o en blanco significan lo mismo y no se imprimen.
const opcional = (esquema) => z.preprocess((v) => (v === null || (typeof v === 'string' && !limpiarTexto(v.slice(0, 20000))) ? undefined : v), esquema.optional());

const fecha = z.string().refine(esFecha, 'Fecha no válida (AAAA-MM-DD)');
const instante = z.iso.datetime({ offset: true, message: 'Fecha y hora no válidas' });

const duracion = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('dias'), dias: z.number().int().min(1).max(MAX_DIAS_ETAPA) }).strict(),
  z.object({ tipo: z.literal('hasta_control') }).strict(),
  z.object({ tipo: z.literal('indefinida') }).strict(),
]);

const medicamento = z.object({
  nombre: estricto(texto(120)),                    // nombre genérico
  nombre_comercial: opcional(estricto(texto(120))),
  forma: estricto(texto(60)),                      // «Tableta»
  concentracion: opcional(estricto(texto(60))),    // «5 mg», «2 %»
  via: estricto(texto(60)),                        // «Vía oral»
  cantidad: z.object({
    valor: z.number().positive().max(9999).refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Máximo dos decimales'),
    unidad: estricto(texto(80)).refine((t) => /\p{L}/u.test(t), 'Escribe la unidad: «caja de 20 tabletas», «frasco»'),
  }).strict(),
  inicio: fecha,
  etapas: z.array(z.object({ dosis: estricto(texto(120)), frecuencia: estricto(texto(120)), duracion }).strict()).min(1).max(LIMITES.etapas),
  indicaciones: opcional(estricto(parrafo(800))),
  reemplazo: opcional(estricto(texto(300))),
}).strict();

const firma = z.string().max(Math.ceil(FIRMA.maxBytes / 3) * 4, `La imagen de la firma pesa demasiado: máximo ${FIRMA.maxBytes / 1024} KB.`)
  .superRefine((b64, ctx) => {
    const bytes = Buffer.from(b64, 'base64');
    if (bytes.toString('base64') !== b64) { ctx.addIssue({ code: 'custom', message: 'La firma no llegó completa. Vuelve a subirla.' }); return; }
    try { revisarFirma(bytes); } catch (e) {
      if (!(e instanceof FirmaInvalida)) throw e;
      ctx.addIssue({ code: 'custom', message: e.message });
    }
  });

export const contenidoFormulaSchema = z.object({
  version: z.literal(1),
  consecutivo: z.string().regex(/^F-\d{4}-\d{6}$/, 'Consecutivo no válido (F-AAAA-000000)'),
  historia_clinica: z.string().regex(/^HC-\d{6,9}$/, 'Número de historia clínica no válido (HC-000000)'),
  fecha_atencion: fecha,
  emitida_en: instante,
  empresa: z.object({
    // Razón social y NIT salen de la configuración: si faltan, esa línea no se imprime (no se inventan).
    nombre: texto(60), lema: opcional(texto(80)), razon_social: opcional(texto(120)), nit: opcional(texto(30)), telefono: opcional(texto(30)),
  }).strict(),
  propietario: z.object({
    nombre: texto(120), documento: texto(40), telefono: opcional(texto(30)), direccion: opcional(texto(200)),
  }).strict(),
  mascota: z.object({
    nombre: texto(60), especie: texto(30), raza: opcional(texto(60)), sexo: z.enum(['M', 'H']), edad: opcional(texto(60)),
    // Obligatorio al formular: el peso de esta visita o por qué no se pudo pesar.
    peso: z.union([
      z.object({ kg: z.number().positive().max(999) }).strict(),
      z.object({ motivo_sin_peso: texto(200) }).strict(),
    ], { error: 'Escribe el peso o el motivo por el que no se pudo pesar' }),
  }).strict(),
  // Lista vacía = «ninguna informada». El profesional siempre confirma que las revisó.
  // `ficha`: el texto libre de la ficha, tal cual. No se clasifica como alergia; más largo que esto se rechaza, nunca se corta.
  alergias: z.object({
    lista: z.array(texto(160)).max(LIMITES.alergias), ficha: opcional(parrafo(LIMITES.ficha)), revisadas: z.literal(true),
  }).strict(),
  medicamentos: z.array(medicamento).min(1, 'Agrega al menos un medicamento').max(LIMITES.medicamentos),
  diagnostico: opcional(parrafo(1000)),
  antecedentes: opcional(parrafo(1000)),
  pronostico: opcional(parrafo(500)),
  examenes_solicitados: z.array(z.object({ nombre: texto(120), nota: opcional(texto(200)) }).strict()).max(LIMITES.examenes).default([]),
  recomendaciones: opcional(parrafo(2000)),
  nota_compra: opcional(parrafo(500)),
  proximo_control: opcional(fecha),
  profesional: z.object({
    nombre: texto(120), titulo: texto(60), tarjeta: texto(30), firma: opcional(firma),
  }).strict(),
  anulacion: opcional(z.object({ anulada_en: instante, motivo: texto(300) }).strict()),
}).strict().superRefine((f, ctx) => {
  const error = (path, message) => ctx.addIssue({ code: 'custom', path, message });
  if (f.fecha_atencion > diaEnColombia(f.emitida_en)) error(['fecha_atencion'], 'La atención no puede ser posterior a la emisión');
  if (f.proximo_control && f.proximo_control < f.fecha_atencion) error(['proximo_control'], 'El control no puede ser anterior a la atención');
  if (f.anulacion && Date.parse(f.anulacion.anulada_en) < Date.parse(f.emitida_en)) error(['anulacion', 'anulada_en'], 'La anulación no puede ser anterior a la emisión');
  const diaEmision = diaEnColombia(f.emitida_en); // el día 1: un medicamento puede empezar después, nunca antes
  f.medicamentos.forEach((m, i) => {
    if (m.inicio < diaEmision) error(['medicamentos', i, 'inicio'], 'El tratamiento no puede empezar antes del día de la emisión');
    for (const { indice, mensaje } of problemasDeEtapas(m.inicio, m.etapas, f.proximo_control ?? null)) {
      error(['medicamentos', i, 'etapas', ...(indice === null ? [] : [indice, 'duracion'])], mensaje);
    }
  });
});
