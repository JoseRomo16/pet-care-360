// Consumo de planes: una suscripción incluye N unidades de cada servicio (plan_servicio) y cada cita
// vinculada (cita.id_suscripcion) que no se canceló ni quedó «No atendida» consume una. Todo se
// DERIVA contando citas: cancelar una cita devuelve la unidad sin ningún paso adicional.
import { diasEntre } from '../../utils/tiempo.js';

/** Estados de cita que NO consumen una unidad del plan. */
export const ESTADOS_NO_CONSUMEN = "('Cancelada','No atendida')";

/** Fragmento SQL: «la suscripción `s` conserva al menos una unidad de algún servicio». */
export const SQL_TIENE_USOS = `EXISTS (
  SELECT 1 FROM plan_servicio ps
   WHERE ps.id_plan = s.id_plan
     AND ps.cantidad_incluida > (SELECT count(*) FROM cita c WHERE c.id_suscripcion = s.id_suscripcion
                                  AND c.id_servicio = ps.id_servicio AND c.estado NOT IN ${ESTADOS_NO_CONSUMEN}))`;

/** Unidades usadas de un servicio de una suscripción (se puede llamar dentro de una transacción). */
export async function usadosDeServicio(exec, idSuscripcion, idServicio) {
  const r = await exec.query(
    `SELECT count(*)::int AS n FROM cita
      WHERE id_suscripcion = $1 AND id_servicio = $2 AND estado NOT IN ${ESTADOS_NO_CONSUMEN}`,
    [idSuscripcion, idServicio],
  );
  return r.rows[0].n;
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
