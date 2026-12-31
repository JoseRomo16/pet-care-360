// Fechas de las etapas de un medicamento. La app calcula FECHAS, nunca dosis: aquí no entran ni la dosis ni la frecuencia.
import { AppError } from '../../utils/AppError.js';
import { fechaCorta } from './formulas.texto.js';
import { ahoraNegocio, diasEntre } from '../../utils/tiempo.js';

export const MAX_DIAS_ETAPA = 730;
const DIA_MS = 86400000;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** ¿Es una fecha de calendario real ('2027-02-30' no lo es)? */
export function esFecha(ymd) {
  if (typeof ymd !== 'string' || !FECHA.test(ymd)) return false;
  const ms = Date.parse(`${ymd}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === ymd;
}

// Una fecha de calendario no tiene zona: se suma en UTC para que la del servidor no cambie el día.
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);

/** El día en Colombia de un instante (a las 8 p. m. en Pasto ya es el día siguiente en UTC). */
export const diaEnColombia = (instante) => ahoraNegocio(new Date(instante)).fecha;

/**
 * Problemas de una lista de etapas, como `[{ indice, mensaje }]`; vacía si todo está bien. El esquema y `calcularEtapas` usan
 * esta misma revisión.
 */
export function problemasDeEtapas(inicio, etapas, fechaControl = null) {
  if (!esFecha(inicio)) return [{ indice: null, mensaje: 'La fecha de inicio no es válida' }];
  if (fechaControl !== null && !esFecha(fechaControl)) return [{ indice: null, mensaje: 'La fecha del próximo control no es válida' }];
  if (!etapas.length) return [{ indice: null, mensaje: 'Agrega al menos una etapa' }];
  const problemas = [];
  let dia = inicio;
  for (const [i, { duracion }] of etapas.entries()) {
    const ultima = i === etapas.length - 1;
    if (duracion?.tipo === 'dias') {
      if (!Number.isInteger(duracion.dias) || duracion.dias < 1 || duracion.dias > MAX_DIAS_ETAPA) {
        problemas.push({ indice: i, mensaje: `La duración debe ser de 1 a ${MAX_DIAS_ETAPA} días completos` });
        break;
      }
      dia = sumarDias(dia, duracion.dias);
    } else if (duracion?.tipo === 'hasta_control') {
      if (!fechaControl) problemas.push({ indice: i, mensaje: '«Hasta el control» necesita la fecha del próximo control' });
      else if (fechaControl <= dia) problemas.push({ indice: i, mensaje: `La etapa empezaría el ${fechaCorta(dia, true)}, cuando el control ya es el ${fechaCorta(fechaControl, true)}` });
      if (!ultima) problemas.push({ indice: i + 1, mensaje: 'No puede haber otra etapa después de «Hasta el control»' });
      break;
    } else if (duracion?.tipo === 'indefinida') {
      if (!ultima) problemas.push({ indice: i + 1, mensaje: 'No puede haber otra etapa después de una por tiempo indefinido' });
      break;
    } else {
      problemas.push({ indice: i, mensaje: 'La duración debe ser un número de días, «Hasta el control» o «Tiempo indefinido»' });
      break;
    }
  }
  return problemas;
}

/**
 * Fechas de cada etapa a partir del día de inicio ('YYYY-MM-DD', que cuenta como día 1). Cada etapa empieza al día siguiente de
 * terminar la anterior. Devuelve `[{ tipo, dias, inicio, fin }]`: `fin` es el último día, incluido; la fecha del control en
 * «hasta_control», y null en «indefinida». Lanza 400 VALIDATION_ERROR si las etapas no se pueden ordenar en el tiempo.
 */
export function calcularEtapas(inicio, etapas, fechaControl = null) {
  const problemas = problemasDeEtapas(inicio, etapas, fechaControl);
  if (problemas.length) {
    throw AppError.validation(problemas[0].mensaje, problemas.map(({ indice, mensaje }) => ({ campo: indice === null ? 'etapas' : `etapas.${indice}`, mensaje })));
  }
  let dia = inicio;
  return etapas.map(({ duracion: { tipo, dias = null } }) => {
    const desde = dia;
    if (tipo === 'dias') dia = sumarDias(dia, dias);
    const fin = tipo === 'dias' ? sumarDias(desde, dias - 1) : tipo === 'hasta_control' ? fechaControl : null;
    return { tipo, dias: tipo === 'dias' ? dias : null, inicio: desde, fin };
  });
}

/**
 * «2 días (30 y 31 dic)», «Hasta el control del 13 ene», «Tiempo indefinido, desde el 5 ene». `referencia` es la fecha de la
 * atención: si la etapa cae a más de 180 días de ella, las fechas llevan el año para que no se confundan.
 */
export function textoDuracion({ tipo, dias, inicio, fin }, referencia) {
  const conAnio = diasEntre(referencia, fin ?? inicio) > 180;
  const f = (ymd) => fechaCorta(ymd, conAnio);
  if (tipo === 'indefinida') return `Tiempo indefinido, desde el ${f(inicio)}`;
  if (tipo === 'hasta_control') return `Hasta el control del ${f(fin)}`;
  if (dias === 1) return `1 día (${f(inicio)})`;
  const mismoMes = inicio.slice(0, 7) === fin.slice(0, 7);
  const desde = mismoMes ? Number(inicio.slice(8)) : f(inicio);
  return `${dias} días (${desde} ${dias === 2 ? 'y' : 'al'} ${f(fin)})`;
}

/** Nombre de la fila en la tabla, como en la muestra aprobada. */
export function nombreEtapa(indice, total) {
  if (total === 1) return 'Única';
  return ['Primera', 'Después', 'Luego'][indice] ?? `Etapa ${indice + 1}`;
}
