// Devoluciones de atenciones pagadas individualmente (decisión del propietario: cancelar una cita
// pagada devuelve el dinero). Una cita cubierta por un PLAN no genera devolución: su uso se devuelve
// solo (los usos se derivan contando citas no canceladas). Las citas «Pendiente de pago» tampoco:
// no se cobró nada. Una devolución por pago (UNIQUE id_pago).
//  · metodo 'pasarela': pagos con tarjeta en Wompi → se intenta la anulación automática (void).
//  · metodo 'manual': el resto (PSE, simulada…) queda «Pendiente manual» en la cola del administrador.
import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio, aMinutos } from '../../utils/tiempo.js';
import { wompi } from '../pagos/pasarelas/index.js';
import * as avisos from '../notificaciones/notificaciones.service.js';

const COLS = `d.id_devolucion, d.id_pago, d.id_cita, d.monto, d.estado, d.metodo, d.motivo, d.id_externo, d.nota,
  d.fecha_solicitud, d.fecha_proceso`;
export const ESTADOS_PENDIENTES = ['Solicitada', 'Fallida', 'Pendiente manual'];

/** Minutos que faltan para el inicio de la cita (negativo si ya comenzó). */
function minutosHasta(fecha, hora) {
  const ahora = ahoraNegocio();
  const dias = (Date.parse(`${String(fecha).slice(0, 10)}T00:00:00Z`) - Date.parse(`${ahora.fecha}T00:00:00Z`)) / 86400000;
  return dias * 1440 + aMinutos(hora) - ahora.minutos;
}

/** ¿La visita ya empezó (fecha + hora de inicio, zona del negocio)? */
export const yaInicio = ({ fecha, hora_inicio: hora }) => minutosHasta(fecha, hora) < 0;

/** Devolución en la cola manual (idempotente por pago). */
async function crearManual(client, pago, cita, idUsuario, motivo) {
  const r = await client.query(
    `INSERT INTO devolucion (id_pago, id_cita, monto, estado, metodo, motivo, id_solicita)
     VALUES ($1,$2,$3,'Pendiente manual','manual',$4,$5) ON CONFLICT (id_pago) DO NOTHING
     RETURNING id_devolucion, id_pago, id_cita, monto, estado, metodo`,
    [pago.id_pago, cita.id_cita, pago.valor, motivo, idUsuario ?? null]);
  return r.rows[0] ?? null;
}

/**
 * Un pago de cita quedó aprobado pero la cita no se puede agendar (horario ya pasado u ocupado):
 * el dinero nunca se pierde en silencio → devolución «Pendiente manual». Idempotente.
 */
export async function devolverPagoSinCita(client, idCita, motivo) {
  const pago = await pagoAprobadoDeCita(client, idCita, true);
  if (!pago || pago.estado !== 'Aprobado') return null;
  return crearManual(client, pago, { id_cita: idCita }, null, motivo);
}

/** ¿Se devolvería el dinero si `rol` cancelara esta cita pagada ahora? (regla de negocio única). */
export function correspondeDevolver(rol, { fecha, hora_inicio: hora }) {
  const faltan = minutosHasta(fecha, hora);
  if (faltan < 0) return false; // la visita ya empezó: nunca hay devolución automática (el equipo decide por fuera)
  if (rol !== 'Cliente') return true; // cancela el equipo antes de la visita: se devuelve siempre
  // El cliente solo puede cancelar con la antelación mínima (CITA_CANCELAR_ANTELACION_MIN): dentro de esa ventana siempre se devuelve.
  return faltan >= env.citaCancelarAntelacionMin;
}

/** Cómo se devolvería un pago: automático por la pasarela o manual. */
export const metodoDe = (pago) =>
  (pago.proveedor === 'wompi' && pago.medio_pago === 'Tarjeta' && pago.id_transaccion ? 'pasarela' : 'manual');

/** Pago aprobado de una cita (o null si la cita no se pagó individualmente). */
export async function pagoAprobadoDeCita(exec, idCita, forUpdate = false) {
  const r = await exec.query(
    `SELECT id_pago, valor, medio_pago, proveedor, id_transaccion, referencia, estado FROM pago
      WHERE id_cita = $1 AND estado IN ('Aprobado','Reembolsado') ${forUpdate ? 'FOR UPDATE' : ''}`, [idCita]);
  return r.rows[0] ?? null;
}

/**
 * Dentro de la transacción que cancela la cita: crea la devolución si corresponde. Idempotente
 * (ON CONFLICT id_pago). Devuelve la fila creada o null (no pagada, fuera de política o ya existente).
 */
export async function solicitarEnTransaccion(client, cita, { rol, idUsuario, motivo, forzar = false }) {
  const pago = await pagoAprobadoDeCita(client, cita.id_cita, true);
  if (!pago || pago.estado !== 'Aprobado') return null;
  // `forzar`: «Profesional no asistió» o excepción del administrador. La visita ya empezó (o pasó) y aun así el dinero
  // se devuelve, con su método normal (automático o manual), sin pasar por la regla de tiempo. Sigue siendo idempotente.
  if (!forzar && !correspondeDevolver(rol, cita)) {
    // El equipo cancela una visita que ya empezó: nunca se devuelve en automático ni se pierde en silencio;
    // queda en la cola manual para que el administrador decida (devolver o no) con la nota correspondiente.
    if (rol !== 'Cliente' && yaInicio(cita)) {
      return crearManual(client, pago, cita, idUsuario, 'Visita ya iniciada cancelada por el equipo: revisar si corresponde devolver');
    }
    return null;
  }
  const metodo = metodoDe(pago);
  const r = await client.query(
    `INSERT INTO devolucion (id_pago, id_cita, monto, estado, metodo, motivo, id_solicita)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id_pago) DO NOTHING
     RETURNING id_devolucion, id_pago, id_cita, monto, estado, metodo`,
    [pago.id_pago, cita.id_cita, pago.valor, metodo === 'pasarela' ? 'Solicitada' : 'Pendiente manual', metodo,
     motivo ?? `Cita cancelada por ${rol.toLowerCase()}`, idUsuario],
  );
  return r.rows[0] ?? null;
}

/** Tras confirmar la cancelación: avisa al cliente y, si es automática, intenta la anulación. Nunca lanza. */
export async function despuesDeSolicitar(dev) {
  if (!dev) return null;
  try {
    await avisos.devolucionSolicitada(dev.id_devolucion);
    if (dev.metodo === 'pasarela') await intentarAutomatica(dev.id_devolucion);
  } catch (err) {
    console.warn('[devoluciones] post-solicitud falló:', err.message);
  }
  return dev;
}

const cerrarPago = (client, idPago) =>
  client.query(`UPDATE pago SET estado = 'Reembolsado', fecha_actualizacion = now() WHERE id_pago = $1`, [idPago]);

/** Anulación por la pasarela (bajo bloqueo de fila: nunca dos intentos a la vez). Falla → «Fallida». */
export async function intentarAutomatica(idDevolucion) {
  let procesada = false;
  await withTransaction(async (client) => {
    const r = await client.query(
      `SELECT d.id_devolucion, d.id_pago, d.estado, d.metodo, p.id_transaccion
         FROM devolucion d JOIN pago p ON p.id_pago = d.id_pago WHERE d.id_devolucion = $1 FOR UPDATE OF d`, [idDevolucion]);
    const d = r.rows[0];
    if (!d || d.metodo !== 'pasarela' || !['Solicitada', 'Fallida'].includes(d.estado)) return;
    let res;
    try {
      res = await wompi.anularTransaccion(d.id_transaccion);
    } catch (err) {
      await client.query(`UPDATE devolucion SET estado = 'Fallida', nota = $2 WHERE id_devolucion = $1`,
        [idDevolucion, String(err.message).slice(0, 480)]);
      return;
    }
    if (res.ok) {
      await client.query(
        `UPDATE devolucion SET estado = 'Procesada', fecha_proceso = now(), id_externo = $2, nota = 'Anulada en la pasarela' WHERE id_devolucion = $1`,
        [idDevolucion, res.id]);
      await cerrarPago(client, d.id_pago);
      procesada = true;
    } else {
      await client.query(`UPDATE devolucion SET estado = 'Fallida', nota = $2 WHERE id_devolucion = $1`,
        [idDevolucion, `La pasarela no confirmó la anulación (estado: ${res.estado ?? 'desconocido'})`]);
    }
  });
  if (procesada) await avisos.devolucionProcesada(idDevolucion);
}

/** Un evento de la pasarela confirmó la anulación (VOIDED) de un pago ya aprobado. */
export async function confirmarAnulacionPasarela(client, idPago) {
  const r = await client.query(
    `UPDATE devolucion SET estado = 'Procesada', fecha_proceso = now(), nota = COALESCE(nota, 'Anulada en la pasarela')
      WHERE id_pago = $1 AND estado = ANY($2) RETURNING id_devolucion`, [idPago, ESTADOS_PENDIENTES]);
  if (r.rowCount > 0) await cerrarPago(client, idPago);
  return r.rows[0]?.id_devolucion ?? null;
}

// ── Cola del administrador ───────────────────────────────────────────────────────────────

export async function listar({ estado } = {}) {
  const r = await query(
    `SELECT ${COLS}, p.referencia, p.medio_pago, p.proveedor,
            u.nombres || ' ' || u.apellidos AS cliente, u.correo AS cliente_correo,
            s.nombre AS servicio, m.nombre AS mascota,
            to_char(c.fecha,'YYYY-MM-DD') AS fecha_cita, to_char(c.hora_inicio,'HH24:MI') AS hora_cita
       FROM devolucion d
       JOIN pago p ON p.id_pago = d.id_pago
       LEFT JOIN cita c ON c.id_cita = d.id_cita
       LEFT JOIN servicio s ON s.id_servicio = c.id_servicio
       LEFT JOIN mascota m ON m.id_mascota = c.id_mascota
       LEFT JOIN usuario u ON u.id_usuario = m.id_usuario
      WHERE ($1::text IS NULL OR d.estado = $1)
      ORDER BY (d.estado = ANY($2)) DESC, d.fecha_solicitud DESC LIMIT 200`,
    [estado ?? null, ESTADOS_PENDIENTES],
  );
  return r.rows;
}

export async function resumen() {
  const r = await query(
    `SELECT count(*) FILTER (WHERE estado = ANY($1))::int AS pendientes,
            COALESCE(sum(monto) FILTER (WHERE estado = ANY($1)), 0)::int AS monto_pendiente,
            count(*) FILTER (WHERE estado = 'Procesada')::int AS procesadas FROM devolucion`, [ESTADOS_PENDIENTES]);
  return r.rows[0];
}

/** El administrador devolvió el dinero por fuera (panel de Wompi, banco…) y lo registra con una nota. */
export async function marcarDevuelta(idAdmin, idDevolucion, nota) {
  const hecho = await withTransaction(async (client) => {
    const r = await client.query('SELECT id_devolucion, id_pago, estado FROM devolucion WHERE id_devolucion = $1 FOR UPDATE', [idDevolucion]);
    const d = r.rows[0];
    if (!d) throw AppError.noEncontrado('Devolución no encontrada');
    if (d.estado === 'Procesada') throw AppError.conflicto('Esta devolución ya está marcada como devuelta');
    // Si la pasarela ya anuló el cobro, devolver otra vez por fuera sería pagar dos veces.
    const pago = (await client.query('SELECT estado FROM pago WHERE id_pago = $1 FOR UPDATE', [d.id_pago])).rows[0];
    if (pago?.estado === 'Reembolsado') {
      throw AppError.conflicto('El pago ya fue anulado en la pasarela: no lo devuelvas de nuevo por fuera');
    }
    await client.query(
      `UPDATE devolucion SET estado = 'Procesada', metodo = 'manual', nota = $2, fecha_proceso = now(), id_procesa = $3
        WHERE id_devolucion = $1`, [idDevolucion, nota, idAdmin]);
    await cerrarPago(client, d.id_pago);
    return true;
  });
  if (hecho) await avisos.devolucionProcesada(idDevolucion);
  return (await listar()).find((x) => x.id_devolucion === idDevolucion);
}

/** Reintenta la anulación automática de una devolución «Fallida» (o «Solicitada» atascada). */
export async function reintentar(idDevolucion) {
  const r = await query('SELECT estado, metodo FROM devolucion WHERE id_devolucion = $1', [idDevolucion]);
  if (r.rowCount === 0) throw AppError.noEncontrado('Devolución no encontrada');
  const { estado, metodo } = r.rows[0];
  if (metodo !== 'pasarela' || !['Fallida', 'Solicitada'].includes(estado)) {
    throw AppError.negocio('DEVOLUCION_NO_REINTENTABLE', 'Solo se reintentan devoluciones automáticas fallidas; las manuales se marcan como devueltas');
  }
  await intentarAutomatica(idDevolucion);
  return (await listar()).find((x) => x.id_devolucion === idDevolucion);
}

/** Devolución de una cita (para su detalle). */
export async function deCita(exec, idCita) {
  const r = await exec.query(
    `SELECT ${COLS} FROM devolucion d WHERE d.id_cita = $1 ORDER BY d.id_devolucion DESC LIMIT 1`, [idCita]);
  return r.rows[0] ?? null;
}
