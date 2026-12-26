import { query } from '../../config/db.js';

export async function listarDeUsuario(idUsuario) {
  const r = await query(
    `SELECT s.id_suscripcion, s.id_mascota, m.nombre AS mascota, s.id_plan,
            pl.nombre AS plan, s.fecha_inicio, s.fecha_fin, s.estado,
            -- Usos: lo incluido por servicio menos las citas vinculadas a la suscripción que no se cancelaron.
            (SELECT COALESCE(SUM(ps.cantidad_incluida), 0)::int FROM plan_servicio ps WHERE ps.id_plan = s.id_plan) AS usos_incluidos,
            (SELECT COALESCE(SUM(GREATEST(ps.cantidad_incluida - (
                SELECT count(*) FROM cita c WHERE c.id_suscripcion = s.id_suscripcion
                   AND c.id_servicio = ps.id_servicio AND c.estado NOT IN ('Cancelada','No atendida')), 0)), 0)::int
               FROM plan_servicio ps WHERE ps.id_plan = s.id_plan) AS usos_restantes
       FROM suscripcion s
       JOIN mascota m ON m.id_mascota = s.id_mascota
       JOIN plan pl   ON pl.id_plan   = s.id_plan
      WHERE m.id_usuario = $1
      ORDER BY s.fecha_inicio DESC`,
    [idUsuario],
  );
  return r.rows;
}
