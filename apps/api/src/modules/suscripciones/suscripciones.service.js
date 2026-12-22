import { query } from '../../config/db.js';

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
