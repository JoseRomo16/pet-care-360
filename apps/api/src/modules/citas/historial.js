import { query } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Historial del profesional (QA P3-9): sus visitas ya atendidas (`Realizada`, o `No atendida` porque nadie abrió) con la calificación
 * que dejó el cliente, y su promedio. Solo lo suyo: el id sale de la sesión, nunca de la solicitud. Del cliente no se muestra nada
 * (ni nombre ni contacto); sí el nombre de la mascota, que el profesional ya conoce por su agenda.
 */
export async function historialDelProfesional(user, { page = 1, limit = 20 } = {}) {
  const p = await query('SELECT id_personal FROM personal WHERE id_usuario = $1', [user.id]);
  if (p.rowCount === 0) throw AppError.sinPermiso('El usuario no está enlazado a una ficha de personal');
  const id = p.rows[0].id_personal;
  const [resumen, visitas] = await Promise.all([
    query(
      `SELECT count(*) FILTER (WHERE c.estado = 'Realizada')::int AS realizadas,
              count(k.id_calificacion)::int AS cantidad,
              round(avg(k.puntaje)::numeric, 1)::float AS promedio
         FROM cita c LEFT JOIN calificacion k ON k.id_cita = c.id_cita
        WHERE c.id_personal = $1`, [id]),
    query(
      `SELECT c.id_cita, to_char(c.fecha, 'YYYY-MM-DD') AS fecha, c.hora_inicio, c.estado, c.motivo_no_atendida AS motivo,
              s.nombre AS servicio, m.nombre AS mascota, k.puntaje, k.comentario,
              count(*) OVER ()::int AS total
         FROM cita c
         JOIN servicio s ON s.id_servicio = c.id_servicio
         JOIN mascota m  ON m.id_mascota = c.id_mascota
         LEFT JOIN calificacion k ON k.id_cita = c.id_cita
        WHERE c.id_personal = $1 AND c.estado IN ('Realizada', 'No atendida')
        ORDER BY c.fecha DESC, c.hora_inicio DESC, c.id_cita DESC
        LIMIT $2 OFFSET $3`, [id, limit, (page - 1) * limit]),
  ]);
  const r = resumen.rows[0];
  return {
    resumen: { realizadas: r.realizadas, calificacion: { promedio: r.promedio, cantidad: r.cantidad } },
    data: visitas.rows.map(({ total: _total, puntaje, comentario, ...v }) => ({
      ...v, calificacion: puntaje == null ? null : { puntaje, comentario },
    })),
    meta: { page, limit, total: visitas.rows[0]?.total ?? 0 },
  };
}
