// Retención de horarios mientras se paga una atención individual. Una cita «Pendiente de pago» ocupa
// su horario hasta que el pago caduca (pago.expira_en = PAGOS_EXPIRA_MIN); después se libera.
// Se invoca de forma perezosa (disponibilidad, reservas, consulta de pagos) y desde el procesador
// programado (POST /internal/recordatorios), así que el horario vuelve aunque nadie lo consulte.
import { query } from '../../config/db.js';

export const OBS_PAGO_VENCIDO = 'Pago no completado a tiempo: horario liberado';
export const OBS_PAGO_RECHAZADO = 'Pago rechazado: horario liberado';

/**
 * Vence los pagos de cita sin transacción en la pasarela cuyo enlace caducó y cancela su cita.
 * Un pago con transacción en curso (p. ej. PSE pendiente) conserva el horario hasta que se resuelva.
 * Devuelve cuántas reservas se liberaron. `exec` puede ser un client de transacción.
 */
export async function liberarReservasVencidas(exec = { query }) {
  const r = await exec.query(
    `WITH vencidos AS (
       UPDATE pago SET estado = 'Rechazado', estado_pasarela = 'EXPIRED', fecha_actualizacion = now()
        WHERE id_cita IS NOT NULL AND estado = 'Pendiente' AND expira_en < now() AND id_transaccion IS NULL
        RETURNING id_cita)
     UPDATE cita SET estado = 'Cancelada', observaciones = $1
      WHERE estado = 'Pendiente de pago' AND id_cita IN (SELECT id_cita FROM vencidos)
      RETURNING id_cita`,
    [OBS_PAGO_VENCIDO],
  );
  return r.rowCount;
}
