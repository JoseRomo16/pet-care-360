import { query } from '../../config/db.js';
import { ahoraNegocio } from '../../utils/tiempo.js';
import { env } from '../../config/env.js';
import { sqlConsume, estadoEfectivo, vigenciaRestanteDias } from './uso.js';

/**
 * Usos por servicio de varias suscripciones, con la regla única de consumo (`sqlConsume`): Map id_suscripcion → [{ id_servicio,
 * nombre, incluidos, usados, restantes }]. Una sola consulta para todas (nunca una por fila). Lo usan «Mis planes» y Finanzas.
 */
export async function usosPorSuscripcion(ids, db = { query }) {
  const mapa = new Map(ids.map((id) => [id, []]));
  if (ids.length === 0) return mapa;
  const u = await db.query(
    `SELECT s.id_suscripcion, ps.id_servicio, sv.nombre, ps.cantidad_incluida::int AS incluidos,
            (SELECT count(*)::int FROM cita c WHERE c.id_suscripcion = s.id_suscripcion
                AND c.id_servicio = ps.id_servicio AND ${sqlConsume('c')}) AS usados
       FROM suscripcion s
       JOIN plan_servicio ps ON ps.id_plan = s.id_plan
       JOIN servicio sv ON sv.id_servicio = ps.id_servicio
      WHERE s.id_suscripcion = ANY($1) ORDER BY sv.nombre`,
    [ids],
  );
  for (const x of u.rows) {
    mapa.get(x.id_suscripcion).push({
      id_servicio: x.id_servicio, nombre: x.nombre, incluidos: x.incluidos, usados: x.usados,
      restantes: Math.max(0, x.incluidos - x.usados),
    });
  }
  return mapa;
}

/**
 * Suscripciones del cliente con su estado EFECTIVO (Vigente · Agotado · Vencido · Pendiente · Cancelada),
 * los usos por servicio y los días de vigencia restantes. Los campos históricos se conservan.
 */
export async function listarDeUsuario(idUsuario) {
  const hoy = ahoraNegocio().fecha;
  const r = await query(
    `SELECT s.id_suscripcion, s.id_mascota, m.nombre AS mascota, s.id_plan,
            pl.nombre AS plan, s.fecha_inicio, s.fecha_fin, s.estado
       FROM suscripcion s
       JOIN mascota m ON m.id_mascota = s.id_mascota
       JOIN plan pl   ON pl.id_plan   = s.id_plan
      WHERE m.id_usuario = $1
        -- Solo las del modo de pago activo (de prueba o real): las otras no sirven ahora (ver uso.js).
        AND EXISTS (SELECT 1 FROM pago p WHERE p.id_suscripcion = s.id_suscripcion AND p.es_prueba = $2)
      ORDER BY s.fecha_inicio DESC, s.id_suscripcion DESC`,
    [idUsuario, env.pagos.modoPrueba],
  );
  if (r.rowCount === 0) return [];
  const todos = await usosPorSuscripcion(r.rows.map((s) => s.id_suscripcion));
  return r.rows.map((s) => {
    const usos = todos.get(s.id_suscripcion);
    return {
      ...s,
      usos_incluidos: usos.reduce((a, x) => a + x.incluidos, 0),
      usos_restantes: usos.reduce((a, x) => a + x.restantes, 0),
      usos_por_servicio: usos,
      estado_efectivo: estadoEfectivo(s, usos, hoy),
      vigencia_restante_dias: vigenciaRestanteDias(s.fecha_fin, hoy),
    };
  });
}
