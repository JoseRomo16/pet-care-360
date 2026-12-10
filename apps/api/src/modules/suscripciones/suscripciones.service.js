import { query, withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Contrata un plan para una mascota del cliente: crea SUSCRIPCION + PAGO en una
 * sola transacción. fecha_fin = fecha_inicio + vigencia_dias del plan.
 */
export async function contratar(idUsuario, { id_mascota, id_plan, medio_pago }) {
  // La mascota debe ser del cliente autenticado.
  const m = await query(
    `SELECT 1 FROM mascota WHERE id_mascota = $1 AND id_usuario = $2 AND estado <> 'Inactiva'`,
    [id_mascota, idUsuario],
  );
  if (m.rowCount === 0) throw AppError.noEncontrado('Mascota no encontrada');

  // El plan debe existir y estar activo.
  const p = await query(`SELECT id_plan, precio, vigencia_dias, estado FROM plan WHERE id_plan = $1`, [id_plan]);
  if (p.rowCount === 0) throw AppError.noEncontrado('Plan no encontrado');
  const plan = p.rows[0];
  if (plan.estado !== 'Activo') throw AppError.negocio('PLAN_INACTIVO', 'El plan no está disponible');

  return withTransaction(async (client) => {
    const sus = await client.query(
      `INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
       VALUES ($1, $2, CURRENT_DATE, CURRENT_DATE + ($3 || ' days')::interval, 'Activa')
       RETURNING id_suscripcion, id_mascota, id_plan, fecha_inicio, fecha_fin, estado`,
      [id_mascota, id_plan, plan.vigencia_dias],
    );
    const suscripcion = sus.rows[0];

    const pago = await client.query(
      `INSERT INTO pago (id_suscripcion, valor, medio_pago, estado, referencia_pasarela)
       VALUES ($1, $2, $3, 'Aprobado', $4)
       RETURNING id_pago, id_suscripcion, valor, medio_pago, estado, fecha_pago`,
      [suscripcion.id_suscripcion, plan.precio, medio_pago, `SIM-${Date.now()}`],
    );

    return { suscripcion, pago: pago.rows[0] };
  });
}

export async function listarDeUsuario(idUsuario) {
  const r = await query(
    `SELECT s.id_suscripcion, s.id_mascota, m.nombre AS mascota, s.id_plan,
            pl.nombre AS plan, s.fecha_inicio, s.fecha_fin, s.estado
       FROM suscripcion s
       JOIN mascota m ON m.id_mascota = s.id_mascota
       JOIN plan pl   ON pl.id_plan   = s.id_plan
      WHERE m.id_usuario = $1
      ORDER BY s.fecha_inicio DESC`,
    [idUsuario],
  );
  return r.rows;
}
