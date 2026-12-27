// Festivos de Colombia (Ley 51 de 1983, «ley Emiliani»), calculados sin servicios externos.
// - Fijos: no se mueven (1 ene, 1 may, 20 jul, 7 ago, 8 dic, 25 dic).
// - Emiliani: si no caen en lunes, pasan al lunes siguiente (6 ene, 19 mar, 29 jun, 15 ago, 12 oct, 1 nov, 11 nov).
// - Según la Pascua: Jueves y Viernes Santo (fijos, relativos a la Pascua); Ascensión (+39 días), Corpus Christi (+60)
//   y Sagrado Corazón (+68) pasan al lunes siguiente (Pascua + 43, +64 y +71).
// Todo se calcula con fechas UTC para que la zona horaria del servidor no cambie el día.

import { AppError } from './AppError.js';

const MS_DIA = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const utc = (anio, mes, dia) => new Date(Date.UTC(anio, mes - 1, dia));
const masDias = (d, n) => new Date(d.getTime() + n * MS_DIA);

/** Domingo de Pascua (algoritmo gregoriano anónimo de Meeus/Jones/Butcher). */
export function domingoDePascua(anio) {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(anio, mes, dia);
}

/** Lunes siguiente o el mismo día si ya es lunes. */
function aLunes(d) {
  const dow = d.getUTCDay(); // 0 domingo … 1 lunes
  return dow === 1 ? d : masDias(d, (8 - dow) % 7);
}

const cache = new Map();

/** Mapa 'YYYY-MM-DD' → nombre del festivo, para un año. */
export function festivosDelAnio(anio) {
  if (cache.has(anio)) return cache.get(anio);
  const mapa = new Map();
  const poner = (d, nombre) => mapa.set(iso(d), mapa.has(iso(d)) ? `${mapa.get(iso(d))} y ${nombre}` : nombre); // pueden coincidir (2025-06-30)

  poner(utc(anio, 1, 1), 'Año Nuevo');
  poner(utc(anio, 5, 1), 'Día del Trabajo');
  poner(utc(anio, 7, 20), 'Día de la Independencia');
  poner(utc(anio, 8, 7), 'Batalla de Boyacá');
  poner(utc(anio, 12, 8), 'Inmaculada Concepción');
  poner(utc(anio, 12, 25), 'Navidad');

  poner(aLunes(utc(anio, 1, 6)), 'Reyes Magos');
  poner(aLunes(utc(anio, 3, 19)), 'San José');
  poner(aLunes(utc(anio, 6, 29)), 'San Pedro y San Pablo');
  poner(aLunes(utc(anio, 8, 15)), 'Asunción de la Virgen');
  poner(aLunes(utc(anio, 10, 12)), 'Día de la Raza');
  poner(aLunes(utc(anio, 11, 1)), 'Todos los Santos');
  poner(aLunes(utc(anio, 11, 11)), 'Independencia de Cartagena');

  const pascua = domingoDePascua(anio);
  poner(masDias(pascua, -3), 'Jueves Santo');
  poner(masDias(pascua, -2), 'Viernes Santo');
  poner(masDias(pascua, 43), 'Ascensión del Señor');
  poner(masDias(pascua, 64), 'Corpus Christi');
  poner(masDias(pascua, 71), 'Sagrado Corazón');

  cache.set(anio, mapa);
  return mapa;
}

/** Nombre del festivo de una fecha 'YYYY-MM-DD', o null si es un día hábil de calendario. */
export function nombreFestivo(fecha) {
  const anio = Number(String(fecha).slice(0, 4));
  if (!Number.isInteger(anio)) return null;
  return festivosDelAnio(anio).get(String(fecha).slice(0, 10)) ?? null;
}

/** Motivo por el que no se atiende ese día ('Festivo: Navidad'), o null si se atiende. */
export function motivoSinAtencion(fecha) {
  const f = nombreFestivo(fecha);
  return f ? `Festivo: ${f}` : null;
}

/** Rechaza agendar en un día sin atención (festivo). */
export function exigirDiaAtendible(fecha) {
  const motivo = motivoSinAtencion(fecha);
  if (motivo) throw AppError.negocio('DIA_SIN_ATENCION', `No atendemos ese día. ${motivo}`);
}
