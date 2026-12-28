// Reglas de los planes anuales en un solo lugar (la API y los avisos del panel salen de aquí).
//
// Un plan anual es un pago único de 365 días que equivale a comprar varias veces su plan base («por periodo»).
// El número de periodos lo manda la VIGENCIA del plan base, nunca su nombre: 30 días → 12, 90 días → 4.
// Se redondea hacia ABAJO: el anual nunca incluye más de lo que cabe en el año (un plan de 100 días da 3, no 4).

export const VIGENCIA_ANUAL = 365;
/** Un anual con un solo periodo sería el mismo plan: se exigen al menos 2. */
export const MIN_PERIODOS_ANUAL = 2;
/** Tope de `cantidad_incluida` por servicio (el mismo de la validación del plan). */
export const MAX_CANTIDAD_POR_SERVICIO = 1000;

/** Periodos de un plan anual hecho a partir de un plan de `vigenciaDias`; 0 si el plan no se puede ofrecer en versión anual. */
export function periodosAnuales(vigenciaDias) {
  const dias = Number(vigenciaDias);
  if (!Number.isInteger(dias) || dias < 1) return 0;
  const n = Math.floor(VIGENCIA_ANUAL / dias);
  return n >= MIN_PERIODOS_ANUAL ? n : 0;
}

/** Cantidades del anual: las del plan base × periodos. `servicios` = [{ id_servicio, cantidad_incluida }]. */
export function serviciosAnuales(servicios, periodos) {
  return servicios.map((s) => ({ id_servicio: s.id_servicio, cantidad_incluida: Number(s.cantidad_incluida) * periodos }));
}
