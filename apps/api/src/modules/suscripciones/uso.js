// Consumo de planes: una suscripción incluye N unidades de cada servicio (plan_servicio) y cada cita
// vinculada (cita.id_suscripcion) que consume una. Todo se DERIVA contando citas: cancelar una cita devuelve
// la unidad sin ningún paso adicional.
//
// REGLA ÚNICA de consumo (informe QA §6.2). Una cita consume una unidad salvo que esté «Cancelada» o «No atendida».
// «No atendida» SÍ consume cuando el cliente no estuvo (motivo 'Cliente ausente') y el administrador no autorizó una
// excepción. Las citas antiguas sin motivo (NULL) y las del profesional que no asistió devuelven la unidad.
// No confundir con ESTADOS_LIBERAN (citas.service.js), que decide si el HORARIO queda libre: ese no cambia.
import { env } from '../../config/env.js';
import { diasEntre } from '../../utils/tiempo.js';

/**
 * Fragmento SQL parametrizado por el alias de la tabla `cita`: «esta cita consume una unidad de su plan».
 * Es el único lugar donde se escribe la regla.
 */
export const sqlConsume = (alias = 'c') => `(
  ${alias}.estado NOT IN ('Cancelada','No atendida')
  OR (${alias}.estado = 'No atendida' AND ${alias}.motivo_no_atendida = 'Cliente ausente' AND NOT ${alias}.excepcion_devolucion))`;

/** Misma regla en JavaScript, para una cita ya leída (el detalle explica qué pasó con el uso). */
export const consumeUso = (c) => !['Cancelada', 'No atendida'].includes(c.estado)
  || (c.estado === 'No atendida' && c.motivo_no_atendida === 'Cliente ausente' && !c.excepcion_devolucion);

/** Fragmento SQL: «la suscripción `s` conserva al menos una unidad de algún servicio». */
export const SQL_TIENE_USOS = `EXISTS (
  SELECT 1 FROM plan_servicio ps
   WHERE ps.id_plan = s.id_plan
     AND ps.cantidad_incluida > (SELECT count(*) FROM cita c WHERE c.id_suscripcion = s.id_suscripcion
                                  AND c.id_servicio = ps.id_servicio AND ${sqlConsume('c')}))`;

/** Unidades usadas de un servicio de una suscripción (se puede llamar dentro de una transacción). */
export async function usadosDeServicio(exec, idSuscripcion, idServicio) {
  const r = await exec.query(
    `SELECT count(*)::int AS n FROM cita c
      WHERE c.id_suscripcion = $1 AND c.id_servicio = $2 AND ${sqlConsume('c')}`,
    [idSuscripcion, idServicio],
  );
  return r.rows[0].n;
}

// Un plan solo sirve en el MODO DE PAGO (de prueba o real) en que se pagó: un plan comprado con llaves de prueba no da
// atenciones reales, y al volver al modo anterior vuelve a servir. No se borra ni se cancela nada.

/** Fragmento SQL: «la suscripción `s` tiene un pago aprobado en el modo `param`» (booleano `pago.es_prueba`). */
export const sqlPagadoEnModo = (param) => `EXISTS (
  SELECT 1 FROM pago pm WHERE pm.id_suscripcion = s.id_suscripcion AND pm.estado = 'Aprobado' AND pm.es_prueba = ${param})`;

/** La misma regla para una suscripción concreta (se puede llamar dentro de una transacción). */
export async function pagadoEnModo(exec, idSuscripcion) {
  const r = await exec.query(
    `SELECT 1 FROM suscripcion s WHERE s.id_suscripcion = $1 AND ${sqlPagadoEnModo('$2')}`,
    [idSuscripcion, env.pagos.modoPrueba]);
  return r.rowCount > 0;
}

/** Estado efectivo de una suscripción a partir de su estado guardado, vigencia y usos. */
export function estadoEfectivo({ estado, fecha_fin: fechaFin }, usos, hoy) {
  if (estado === 'Pendiente') return 'Pendiente';
  if (estado === 'Cancelada') return 'Cancelada';
  if (estado === 'Vencida' || String(fechaFin).slice(0, 10) < hoy) return 'Vencido';
  if (usos.length > 0 && usos.every((u) => u.restantes <= 0)) return 'Agotado';
  return 'Vigente';
}

export const vigenciaRestanteDias = (fechaFin, hoy) => Math.max(0, diasEntre(hoy, fechaFin));
