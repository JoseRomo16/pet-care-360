import { z } from 'zod';

// Categorías de «Necesito ayuda». El código es lo que se guarda; el rótulo es lo que ve la persona y lo que va en los correos.
export const CATEGORIAS = Object.freeze({
  cita: 'Mi cita o visita',
  pagos: 'Pagos',
  cuenta: 'Mi cuenta',
  datos: 'Mis datos personales',
  app: 'Problema con la app',
  otro: 'Otro',
});
export const CODIGOS_CATEGORIA = Object.keys(CATEGORIAS);

// Mis datos personales: la persona elige, y de eso depende el plazo legal (Política de datos, Ley 1581 de 2012).
export const TIPOS_DATOS = Object.freeze({ consulta: 10, reclamo: 15 }); // días hábiles

export const MAX_ASUNTO = 120;
export const MAX_MENSAJE = 2000;

/**
 * Deja el texto como texto plano seguro de guardar y de mostrar: sin caracteres de control, sin marcas invisibles que
 * disfrazan el texto (cero ancho, cambios de dirección), con saltos de línea normalizados. NO toca `<`, `&` ni comillas:
 * el texto se guarda tal cual lo escribió la persona y se ESCAPA al mostrarlo (pantalla y correo).
 */
export function limpiarTexto(valor, { multilinea = false } = {}) {
  let t = String(valor ?? '').normalize('NFC').replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '');
  t = multilinea ? t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') : t.replace(/\s+/g, ' ');
  return t.trim();
}

const texto = (min, max, opciones) => z.string().transform((v) => limpiarTexto(v, opciones)).pipe(z.string().min(min).max(max));

const idCita = z.coerce.number().int().positive().max(2147483647);

export const crearSchema = z.object({
  clave: z.string().uuid(),
  categoria: z.enum(CODIGOS_CATEGORIA),
  tipo_datos: z.enum(Object.keys(TIPOS_DATOS)).optional(),
  asunto: texto(3, MAX_ASUNTO),
  mensaje: texto(10, MAX_MENSAJE, { multilinea: true }),
  id_cita: idCita.nullish(),
}).strict().superRefine((v, ctx) => {
  if (v.categoria === 'datos' && !v.tipo_datos) {
    ctx.addIssue({ code: 'custom', path: ['tipo_datos'], message: 'Elige si es una consulta o un reclamo' });
  }
  if (v.categoria !== 'datos' && v.tipo_datos) {
    ctx.addIssue({ code: 'custom', path: ['tipo_datos'], message: 'Solo aplica a «Mis datos personales»' });
  }
});

export const mensajeSchema = z.object({
  clave: z.string().uuid().optional(),
  texto: texto(2, MAX_MENSAJE, { multilinea: true }),
}).strict();

export const idSchema = z.object({ id: z.coerce.number().int().positive().max(2147483647) });

export const VISTAS = ['por_atender', 'respondidas', 'cerradas', 'todas'];
export const listarSchema = z.object({
  vista: z.enum(VISTAS).default('todas'),
  categoria: z.enum(CODIGOS_CATEGORIA).optional(),
  q: z.string().transform((v) => limpiarTexto(v)).pipe(z.string().max(80)).optional(),
  limite: z.coerce.number().int().min(1).max(100).default(30),
  pagina: z.coerce.number().int().min(1).max(10000).default(1),
}).strict();
