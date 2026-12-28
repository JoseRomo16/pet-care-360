// Choques de agenda entre visitas del MISMO profesional (informe QA §6.4). ÚNICA definición: `disponibilidad`,
// `insertarReserva`, `profesionalParaHorario` (citas.service.js) y `aplicarACita` (pagos.service.js) la usan.
//
// Entre el fin de una visita y el inicio de la siguiente debe haber al menos `traslado` minutos, en ambos sentidos.
// El traslado no se suma a la duración que ve el cliente ni se exige tras la última visita del día: solo separa
// visitas que ya existen. Las citas canceladas y no atendidas no ocupan horario (ESTADOS_LIBERAN).
import { env } from '../config/env.js';
import { aMinutos } from './tiempo.js';

/** Estados que dejan el horario libre (SQL listo para `estado NOT IN ${…}`). «Pendiente de pago» SÍ ocupa mientras se paga. */
export const ESTADOS_LIBERAN = "('Cancelada','No atendida')";

/**
 * ¿La visita [ini, fin) (minutos desde medianoche, mismo día) choca con una ya agendada `{ ini, fin }`?
 * Choca si se superponen o si quedan a menos de `traslado` minutos una de otra, por delante o por detrás.
 */
export function choca(ini, fin, existente, traslado = env.citaTrasladoMin) {
  return existente.ini < fin + traslado && existente.fin + traslado > ini;
}

/** ¿Alguna de las visitas `ocupadas` (todas del mismo profesional y día) choca con [ini, fin)? */
export function hayChoque(ini, fin, ocupadas, traslado = env.citaTrasladoMin) {
  return ocupadas.some((c) => choca(ini, fin, c, traslado));
}

/**
 * Visitas que ocupan horario en una fecha, con `ini`/`fin` en minutos. `db` es `{ query }` o el cliente de una transacción.
 * Opcional: solo un profesional y/o sin contar una cita (la que se está moviendo o reactivando).
 */
export async function citasOcupadas(db, { fecha, idPersonal = null, excluirCita = 0 }) {
  const r = await db.query(
    `SELECT id_personal, hora_inicio, hora_fin FROM cita
      WHERE fecha = $1 AND id_cita <> $2 AND ($3::int IS NULL OR id_personal = $3)
        AND estado NOT IN ${ESTADOS_LIBERAN}`,
    [fecha, excluirCita, idPersonal],
  );
  return r.rows.map((c) => ({ id_personal: c.id_personal, ini: aMinutos(c.hora_inicio), fin: aMinutos(c.hora_fin) }));
}
