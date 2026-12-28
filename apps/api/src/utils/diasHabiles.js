// Días hábiles de Colombia: de lunes a viernes, sin festivos (los de utils/festivos.js). Son los que cuenta la Ley 1581 de
// 2012 para responder una consulta (10) o un reclamo (15), contados desde el DÍA SIGUIENTE al de recibo.
// Todas las fechas son 'YYYY-MM-DD' en la zona del negocio; se calculan en UTC para no depender de la zona del servidor.
import { nombreFestivo } from './festivos.js';

const DIA_MS = 86400000;
const aMs = (ymd) => Date.parse(`${String(ymd).slice(0, 10)}T00:00:00Z`);
const aYmd = (ms) => new Date(ms).toISOString().slice(0, 10);

/** ¿Es lunes a viernes y no festivo? */
export function esDiaHabil(ymd) {
  const dia = new Date(aMs(ymd)).getUTCDay();
  return dia !== 0 && dia !== 6 && !nombreFestivo(ymd);
}

/**
 * La fecha en que se cumplen `n` días hábiles después de `desde` (el día de `desde` no cuenta). Siempre cae en un día
 * hábil. Ejemplo: recibido un viernes, el 1.er día hábil es el lunes siguiente (si no es festivo).
 */
export function sumarDiasHabiles(desde, n) {
  let ms = aMs(desde);
  let faltan = n;
  while (faltan > 0) {
    ms += DIA_MS;
    if (esDiaHabil(aYmd(ms))) faltan -= 1;
  }
  return aYmd(ms);
}

/**
 * Días hábiles que hay entre dos fechas, con signo: los de (desde, hasta] si `hasta` es posterior o igual a `desde`; si
 * `hasta` ya pasó, el mismo conteo en negativo (cuántos días hábiles de atraso).
 */
export function diasHabilesEntre(desde, hasta) {
  const d = aMs(desde);
  const h = aMs(hasta);
  const [ini, fin, signo] = h >= d ? [d, h, 1] : [h, d, -1];
  let n = 0;
  for (let ms = ini + DIA_MS; ms <= fin; ms += DIA_MS) if (esDiaHabil(aYmd(ms))) n += 1;
  return n === 0 ? 0 : n * signo; // sin «-0»
}

/** Días hábiles que quedan (o dejan de quedar) para que una solicitud de datos se considere «por vencer». */
export const DIAS_AVISO_PLAZO = 3;

/**
 * Estado del plazo de una solicitud de datos personales al día `hoy`.
 *  · 'vencida'    → ya pasó la fecha límite (el mismo día del límite todavía está a tiempo).
 *  · 'por_vencer' → quedan DIAS_AVISO_PLAZO días hábiles o menos (incluye «vence hoy»).
 *  · 'en_plazo'   → hay más margen.
 * `dias_habiles` es lo que queda (positivo) o el atraso (negativo, puede ser 0 si solo pasó un fin de semana).
 */
export function estadoDelPlazo(fechaLimite, hoy) {
  const limite = String(fechaLimite).slice(0, 10);
  const dias = diasHabilesEntre(hoy, limite);
  const nivel = limite < hoy ? 'vencida' : dias <= DIAS_AVISO_PLAZO ? 'por_vencer' : 'en_plazo';
  return { fecha_limite: limite, dias_habiles: dias, nivel };
}
