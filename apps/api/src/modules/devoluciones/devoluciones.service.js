// Devoluciones de atenciones pagadas individualmente (decisión del propietario: cancelar una cita
// pagada devuelve el dinero). Una cita cubierta por un PLAN no genera devolución: su uso se devuelve
// solo (los usos se derivan contando citas no canceladas). Las citas «Pendiente de pago» tampoco:
// no se cobró nada. Una devolución por pago (UNIQUE id_pago).
//  · metodo 'pasarela': pagos con tarjeta en Wompi → se intenta la anulación automática (void).
//  · metodo 'manual': el resto (PSE, simulada…) queda «Pendiente manual» en la cola del administrador.
import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { logSecurityEvent } from '../../utils/logger.js';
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
  (pago.proveedor === 'wompi' && pago.medio_pago === 'Tarjeta' && pago.id_transaccion && !deOtroModo(pago) ? 'pasarela' : 'manual');

/**
 * ¿El pago es del OTRO modo (de prueba estando en real, o al revés)? Las llaves activas no conocen su transacción: nunca se
 * consulta a Wompi ni se modifica desde aquí.
 */
export const deOtroModo = (pago) => pago.es_prueba !== env.pagos.modoPrueba;
const exigirModoActivo = (d) => {
  if (deOtroModo(d)) {
    throw AppError.negocio('DEVOLUCION_OTRO_MODO', 'Esta devolución es de un pago del otro modo (de prueba o real) y no se puede modificar en el modo actual');
  }
};

/** Pago aprobado de una cita (o null si la cita no se pagó individualmente). */
export async function pagoAprobadoDeCita(exec, idCita, forUpdate = false) {
  const r = await exec.query(
    `SELECT id_pago, valor, medio_pago, proveedor, id_transaccion, referencia, estado, es_prueba FROM pago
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

const centavos = (valor) => Math.round(Number(valor) * 100);

// ── Anulación en la pasarela ─────────────────────────────────────────────────────────────
// Reglas (se aprendieron con pagos reales en modo de pruebas de Wompi):
//  1. Wompi responde a «anular» con la transacción todavía en APPROVED y un segundo después la deja en VOIDED. Esa respuesta NO es
//     un fracaso: se vuelve a preguntar (GET) y solo entonces se decide. El webhook ayuda pero no se espera: puede no llegar.
//  2. «Fallida» significa que Wompi rechazó la anulación (o que la transacción no coincide con el pago): un caso que el
//     administrador debe mirar. Un tiempo agotado, un error de red o un «aún no» dejan la devolución «Solicitada» (en proceso).
//  3. Nunca hay una transacción de base de datos abierta mientras se espera a Wompi. Los cambios de estado son cortos, bloquean el
//     pago y luego la devolución (mismo orden que el webhook) y vuelven a comprobar el estado: una devolución «Procesada» no
//     retrocede y el correo sale una sola vez.
//  4. Antes de aceptar que una transacción está anulada se comprueba que su referencia y su monto sean los del pago.
//  5. El dinero no puede salir dos veces. Justo antes de pedir la anulación la devolución se RECLAMA con un UPDATE condicionado
//     («Solicitada» = hay una anulación en curso o pendiente de confirmar): si el administrador la cerró a mano entre tanto, no se
//     pide nada a Wompi. Y «Marcar como devuelta» se niega mientras la devolución automática esté «Solicitada»: no hace falta ningún
//     marcador nuevo en la base ni una migración, y la protección vale también entre procesos distintos.

/** Minutos que una devolución automática puede seguir «Solicitada» sin confirmación de Wompi; pasado ese plazo queda «Fallida». */
export const PLAZO_ANULACION_MIN = 60;
// Notas que hacen de marcador (sin columnas nuevas): cada intento de anulación REEMPLAZA la nota, y la conciliación solo actúa sobre la
// nota que vio. Así una revisión que se quedó con datos viejos no puede dejar «Fallida» una devolución que otro proceso acaba de reclamar.
const NOTA_EN_CURSO = 'Anulación en curso con Wompi; se revisa sola';
const NOTA_SEGUNDA_REVISION = 'Wompi aún no confirma la anulación; se vuelve a revisar y, si sigue sin confirmarse, quedará «Fallida»';
// La nota de «segunda revisión» lleva la hora de la primera revisión (UTC): el tiempo entre revisiones se mide en la base con esa hora, no
// con la cadencia del cron (que un reintento de curl o una ejecución manual pueden romper).
const MARCA_PRIMERA_REVISION = 'primera revisión ';
const NOTA_NO_ENCONTRADA = 'Wompi responde que esta transacción no existe: no se pudo confirmar la anulación. Revísala en el panel de Wompi';
/** Minutos mínimos entre la primera revisión y el paso a «Fallida». */
export const MIN_ENTRE_REVISIONES = 25;
/** Pausa entre consultas a Wompi justo después de pedir la anulación (las pruebas la ponen en 0). */
/** `azar` decide por dónde empieza cada pasada de la conciliación; las pruebas lo fijan. */
export const ajustes = { esperaConsultaMs: 1500, azar: Math.random };

// Devoluciones con una llamada a la pasarela en vuelo en este proceso: una segunda orden idéntica no la repite.
const enVuelo = new Set();

const SQL_DEVOLUCION_Y_PAGO = `SELECT d.id_devolucion, d.id_pago, d.estado, d.metodo, d.fecha_solicitud, d.nota,
        floor(extract(epoch FROM (now() - d.fecha_solicitud)) / 60)::int AS minutos_solicitada,
        p.referencia, p.valor, p.estado AS estado_pago, p.proveedor, p.medio_pago, p.id_transaccion, p.es_prueba
   FROM devolucion d JOIN pago p ON p.id_pago = d.id_pago`;

/** ¿Este pago es de una tarjeta cobrada por Wompi (el único caso que la pasarela puede anular)? */
const esDeWompi = (d) => d.proveedor === 'wompi' && !!d.id_transaccion;

/**
 * Pregunta a Wompi cómo está la transacción del pago y comprueba que sea la suya. Nunca lanza. Devuelve
 * { estado, id } (estado de Wompi: APPROVED, VOIDED…), { incoherente: true } si referencia, monto o moneda no coinciden con
 * el pago, { noEncontrada: true } si Wompi responde 404, o { desconocido: true } si no respondió (tiempo agotado, red, 429, 5xx).
 */
async function consultarEnPasarela(d) {
  let tx;
  try {
    tx = await wompi.consultarTransaccion(d.id_transaccion);
  } catch (err) {
    return { desconocido: true, motivo: err.message };
  }
  if (!tx) return { desconocido: true };
  if (tx.no_encontrada) return { noEncontrada: true };
  // Una respuesta a medias no dice nada de la transacción: cuenta como «sin respuesta», no como «no coincide».
  if (!tx.referencia || !Number.isFinite(tx.monto_centavos)) return { desconocido: true };
  if (tx.referencia !== d.referencia || tx.monto_centavos !== centavos(d.valor) || (tx.moneda && tx.moneda !== 'COP')
      || (tx.id_transaccion && tx.id_transaccion !== d.id_transaccion)) {
    console.warn(`[devoluciones] la transacción consultada no coincide con el pago ${d.referencia}`);
    return { incoherente: true };
  }
  return { estado: tx.estado_pasarela, id: tx.id_transaccion };
}

const espera = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
const FINALES = ['VOIDED', 'DECLINED', 'ERROR'];

/** Como `consultarEnPasarela`, pero mientras Wompi diga que sigue aprobada espera un instante y vuelve a preguntar (`repeticiones`). */
async function consultarAnulacion(d, repeticiones = 0) {
  let c = await consultarEnPasarela(d);
  for (let i = 0; i < repeticiones && c.estado && !FINALES.includes(c.estado); i += 1) {
    await espera(ajustes.esperaConsultaMs);
    c = await consultarEnPasarela(d);
  }
  return c;
}

/** Bloquea el pago y luego la devolución (el orden del webhook, para que no se crucen). Devuelve la devolución o null. */
async function bloquear(client, idDevolucion) {
  const previa = await client.query('SELECT id_pago FROM devolucion WHERE id_devolucion = $1', [idDevolucion]);
  if (previa.rowCount === 0) return null;
  const pago = (await client.query('SELECT estado FROM pago WHERE id_pago = $1 FOR UPDATE', [previa.rows[0].id_pago])).rows[0];
  const dev = (await client.query(
    'SELECT id_devolucion, id_pago, estado, metodo FROM devolucion WHERE id_devolucion = $1 FOR UPDATE', [idDevolucion])).rows[0];
  return dev ? { ...dev, estado_pago: pago?.estado } : null;
}

/**
 * La pasarela anuló el cobro: devolución «Procesada», pago «Reembolsado» y UN solo correo. Idempotente: si otro proceso, el
 * webhook o una consulta ya la cerraron no hace nada (devuelve false). El correo solo sale de quien la cerró.
 */
async function cerrarAnulada(idDevolucion, { idExterno = null, nota = 'Anulada en la pasarela' } = {}) {
  const cerrada = await withTransaction(async (client) => {
    const d = await bloquear(client, idDevolucion);
    if (!d) return false;
    if (d.estado === 'Procesada') {
      // La pasarela anuló un cobro que ya se había devuelto a mano: el cliente pudo recibir el dinero dos veces. Que se vea en los logs.
      if (d.metodo === 'manual') logSecurityEvent('devolucion_anulada_tras_cierre_manual', { idDevolucion });
      return false;
    }
    await client.query(
      `UPDATE devolucion SET estado = 'Procesada', fecha_proceso = now(), id_externo = COALESCE($2, id_externo), nota = $3
        WHERE id_devolucion = $1`, [idDevolucion, idExterno, nota]);
    await cerrarPago(client, d.id_pago);
    return true;
  });
  if (cerrada) await avisos.devolucionProcesada(idDevolucion); // nunca lanza y envía una sola vez
  return cerrada;
}

// Un solo UPDATE condicionado: si otro proceso ya la cerró («Procesada») no la toca, sea cual sea el orden en que lleguen.
const marcarFallida = (idDevolucion, nota) => query(
  `UPDATE devolucion SET estado = 'Fallida', nota = $2 WHERE id_devolucion = $1 AND estado IN ('Solicitada','Fallida')`,
  [idDevolucion, String(nota).slice(0, 480)]);
const marcarEnProceso = (idDevolucion, nota) => query(
  `UPDATE devolucion SET estado = 'Solicitada', nota = $2 WHERE id_devolucion = $1 AND estado IN ('Solicitada','Fallida')`,
  [idDevolucion, String(nota).slice(0, 480)]);

/** Qué hacer con lo que dijo Wompi al consultar: 'procesada' / 'fallida' si ya se resolvió, o null si sigue sin anularse. */
async function resolverConsulta(d, c) {
  if (c.estado === 'VOIDED') {
    await cerrarAnulada(d.id_devolucion, { idExterno: c.id ?? null });
    return 'procesada';
  }
  if (c.incoherente) {
    await marcarFallida(d.id_devolucion, 'La transacción que informa Wompi no coincide con este pago (referencia o monto): no se anuló. Revísala en el panel de Wompi');
    return 'fallida';
  }
  if (c.estado === 'DECLINED' || c.estado === 'ERROR') {
    await marcarFallida(d.id_devolucion, `Wompi informa que la transacción está en estado ${c.estado}: no hay nada que anular. Revísala en el panel de Wompi`);
    return 'fallida';
  }
  return null;
}

/**
 * Anula el cobro en la pasarela. Devuelve 'procesada' | 'fallida' | 'en_proceso' | 'en_curso' (otra orden idéntica ya está en
 * marcha) | 'no_encontrada' | 'sin_efecto' (no corresponde, o pago del otro modo). `consultarPrimero`: pregunta antes de pedir la
 * anulación (reintentos), para no enviar un segundo «anular» sobre una transacción que Wompi ya anuló, ni ninguno si Wompi
 * responde que no existe o que no es la de este pago.
 */
export async function intentarAutomatica(idDevolucion, { consultarPrimero = false } = {}) {
  const d = (await query(`${SQL_DEVOLUCION_Y_PAGO} WHERE d.id_devolucion = $1`, [idDevolucion])).rows[0];
  if (!d || d.metodo !== 'pasarela' || !['Solicitada', 'Fallida'].includes(d.estado) || !d.id_transaccion || deOtroModo(d)) return 'sin_efecto';
  if (enVuelo.has(idDevolucion)) return 'en_curso';
  enVuelo.add(idDevolucion);
  try {
    if (consultarPrimero) {
      const c = await consultarEnPasarela(d);
      const previa = await resolverConsulta(d, c);
      if (previa) return previa;
      if (c.noEncontrada) {
        // Sin «anular». Una «Solicitada» conserva su estado (sigue el plazo de las dos revisiones de la conciliación).
        if (d.estado === 'Fallida') await marcarFallida(idDevolucion, NOTA_NO_ENCONTRADA);
        return 'no_encontrada';
      }
    }
    // Reclamo atómico: solo se pide la anulación si, en este instante, nadie la cerró (p. ej. el administrador a mano).
    const reclamada = await query(
      `UPDATE devolucion SET estado = 'Solicitada', nota = $2
        WHERE id_devolucion = $1 AND metodo = 'pasarela' AND estado IN ('Solicitada','Fallida') RETURNING id_devolucion`, [idDevolucion, NOTA_EN_CURSO]);
    if (reclamada.rowCount === 0) return 'sin_efecto';
    let res = null;
    let error = null;
    try {
      res = await wompi.anularTransaccion(d.id_transaccion);
    } catch (err) {
      error = err;
    }
    if (res?.ok) {
      await cerrarAnulada(idDevolucion, { idExterno: res.id });
      return 'procesada';
    }
    // Sin confirmación inmediata (respuesta APPROVED, tiempo agotado, error de red…): se pregunta antes de decidir.
    const resuelta = await resolverConsulta(d, await consultarAnulacion(d, 2));
    if (resuelta) return resuelta;
    if (error?.definitivo) {
      await marcarFallida(idDevolucion, error.message);
      return 'fallida';
    }
    await marcarEnProceso(idDevolucion, error
      ? 'No se pudo confirmar la anulación con Wompi (sin respuesta a tiempo); se vuelve a revisar sola'
      : 'Anulación pedida a Wompi, pendiente de confirmación; se vuelve a revisar sola');
    return 'en_proceso';
  } finally {
    enVuelo.delete(idDevolucion);
  }
}

/**
 * Tarea periódica: revisa en Wompi las devoluciones automáticas «Solicitada» o «Fallida» y cierra las que ya están VOIDED (el
 * webhook puede no haber llegado). Si una sigue «Solicitada» pasado el plazo (y una segunda revisión después), queda «Fallida» para que el administrador la vea.
 * Lote acotado, idempotente y tolerante: un error en una no detiene las demás. Nunca pide anulaciones: solo consulta.
 *
 * Orden del lote: primero las «Solicitada» (sin límite de antigüedad: bloquean el cierre a mano) y las «Fallida» de los últimos
 * 30 días solo en el cupo que sobre. Dentro de cada grupo el orden es aleatorio: con un orden fijo, unas pocas sin respuesta se
 * llevarían el presupuesto de tiempo en todas las pasadas. Solo pagos del modo activo: una transacción de sandbox no existe en
 * producción.
 */
export async function conciliarAnulaciones({ limite = 10, presupuestoMs = 25_000 } = {}) {
  const inicio = Date.now();
  const r = await query(
    `${SQL_DEVOLUCION_Y_PAGO}
      WHERE d.metodo = 'pasarela' AND d.estado IN ('Solicitada','Fallida') AND p.proveedor = 'wompi' AND p.id_transaccion IS NOT NULL
        AND p.es_prueba = $1 AND (d.estado = 'Solicitada' OR d.fecha_solicitud > now() - interval '30 days')
      ORDER BY d.id_devolucion`,
    [env.pagos.modoPrueba]);
  // «Solicitada» primero. Dentro de cada grupo la pasada empieza en un punto distinto: así ninguna queda siempre al final aunque
  // las primeras no respondan (sin guardar un cursor, que se perdería al reiniciarse la API).
  const rotar = (filas) => {
    const i = Math.floor(ajustes.azar() * filas.length);
    return [...filas.slice(i), ...filas.slice(0, i)];
  };
  const elegidas = [
    ...rotar(r.rows.filter((d) => d.estado === 'Solicitada')),
    ...rotar(r.rows.filter((d) => d.estado !== 'Solicitada')),
  ].slice(0, Math.min(Math.max(Number(limite) || 10, 1), 50));
  const resumen = { revisadas: 0, cerradas: 0, vencidas: 0, sin_respuesta: 0, errores: 0 };
  for (const d of elegidas) {
    if (Date.now() - inicio > presupuestoMs) break;
    if (enVuelo.has(d.id_devolucion)) continue;
    enVuelo.add(d.id_devolucion);
    try {
      resumen.revisadas += 1;
      const c = await consultarEnPasarela(d);
      if (c.desconocido) { resumen.sin_respuesta += 1; continue; }
      const resuelta = await resolverConsulta(d, c);
      if (resuelta === 'procesada') resumen.cerradas += 1;
      else if (!resuelta && d.estado === 'Solicitada' && d.minutos_solicitada >= PLAZO_ANULACION_MIN) {
        // Dos revisiones: la primera solo avisa (nota con la hora de la primera revisión); la siguiente, al menos MIN_ENTRE_REVISIONES
        // minutos después (lo exige el UPDATE), la deja «Fallida». Cada intento de anulación borra esa nota, así que el plazo se cuenta
        // desde el último intento. Ambas se condicionan a
        // la nota vista: si otro proceso reclamó la devolución entre tanto, no se toca.
        if (d.nota?.startsWith(NOTA_SEGUNDA_REVISION)) {
          // El tiempo desde la primera revisión se exige en el propio UPDATE (si la nota no trae una hora válida, no pasa a «Fallida»).
          const r2 = await query(
            `UPDATE devolucion SET estado = 'Fallida', nota = $2
              WHERE id_devolucion = $1 AND estado = 'Solicitada' AND nota = $3
                AND (regexp_match(nota, $4))[1]::timestamptz <= now() - ($5 || ' minutes')::interval`,
            [d.id_devolucion, c.noEncontrada ? NOTA_NO_ENCONTRADA
              : 'Wompi no confirmó la anulación. Revísala en el panel de Wompi y, si ya devolvió el dinero, vuelve a consultarla aquí',
              d.nota, `${MARCA_PRIMERA_REVISION}([0-9T:Z-]+)\\)`, String(MIN_ENTRE_REVISIONES)]);
          resumen.vencidas += r2.rowCount;
        } else {
          await query(
            `UPDATE devolucion SET nota = $2 || ' (${MARCA_PRIMERA_REVISION}' || to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || ')'
              WHERE id_devolucion = $1 AND estado = 'Solicitada' AND nota IS NOT DISTINCT FROM $3`,
            [d.id_devolucion, NOTA_SEGUNDA_REVISION, d.nota]);
        }
      }
    } catch (err) {
      resumen.errores += 1;
      console.warn(`[devoluciones] no se pudo conciliar la devolución ${d.id_devolucion}:`, err.message);
    } finally {
      enVuelo.delete(d.id_devolucion);
    }
  }
  return resumen;
}

/** Un evento de la pasarela confirmó la anulación (VOIDED) de un pago ya aprobado. */
export async function confirmarAnulacionPasarela(client, idPago) {
  const r = await client.query(
    `UPDATE devolucion SET estado = 'Procesada', fecha_proceso = now(), nota = 'Anulada en la pasarela'
      WHERE id_pago = $1 AND estado = ANY($2) RETURNING id_devolucion`, [idPago, ESTADOS_PENDIENTES]);
  if (r.rowCount > 0) await cerrarPago(client, idPago);
  return r.rows[0]?.id_devolucion ?? null;
}

// ── Cola del administrador ───────────────────────────────────────────────────────────────

async function filas({ estado, id } = {}) {
  const r = await query(
    `SELECT ${COLS}, p.referencia, p.medio_pago, p.proveedor,
            u.nombres || ' ' || u.apellidos AS cliente, u.id_usuario AS id_cliente, u.correo AS cliente_correo,
            s.nombre AS servicio, m.nombre AS mascota,
            to_char(c.fecha,'YYYY-MM-DD') AS fecha_cita, to_char(c.hora_inicio,'HH24:MI') AS hora_cita
       FROM devolucion d
       JOIN pago p ON p.id_pago = d.id_pago
       LEFT JOIN cita c ON c.id_cita = d.id_cita
       LEFT JOIN servicio s ON s.id_servicio = c.id_servicio
       LEFT JOIN mascota m ON m.id_mascota = c.id_mascota
       LEFT JOIN usuario u ON u.id_usuario = m.id_usuario
      WHERE ($1::text IS NULL OR d.estado = $1) AND ($3::int IS NULL OR d.id_devolucion = $3) AND p.es_prueba = $4
      ORDER BY (d.estado = ANY($2)) DESC, d.fecha_solicitud DESC LIMIT 200`,
    [estado ?? null, ESTADOS_PENDIENTES, id ?? null, env.pagos.modoPrueba],
  );
  return r.rows;
}

export const listar = ({ estado } = {}) => filas({ estado });

export async function resumen() {
  const r = await query(
    `SELECT count(*) FILTER (WHERE estado = ANY($1))::int AS pendientes,
            COALESCE(sum(monto) FILTER (WHERE estado = ANY($1)), 0)::int AS monto_pendiente,
            count(*) FILTER (WHERE estado = 'Procesada')::int AS procesadas
       FROM devolucion WHERE id_pago IN (SELECT id_pago FROM pago WHERE es_prueba = $2)`, [ESTADOS_PENDIENTES, env.pagos.modoPrueba]);
  return r.rows[0];
}

const enProceso = () => new AppError('DEVOLUCION_EN_PROCESO', 409,
  `Wompi todavía está procesando la anulación de este cobro. Espera unos minutos y vuelve a mirar: si no se confirma, pasa a «Fallida» (la tarea periódica la revisa pasada ${PLAZO_ANULACION_MIN} minutos, dos veces) y entonces podrás devolverlo a mano`);

/**
 * El administrador devolvió el dinero por fuera (panel de Wompi, banco…) y lo registra con una nota. Si el pago es de tarjeta en
 * Wompi se le pregunta ANTES a la pasarela: si ya lo anuló, la devolución se cierra como «Procesada» (no se devuelve otra vez) y la
 * respuesta lo advierte en `aviso`; si Wompi no responde no se marca nada y se pide intentarlo más tarde.
 */
export async function marcarDevuelta(idAdmin, idDevolucion, nota) {
  const d = (await query(`${SQL_DEVOLUCION_Y_PAGO} WHERE d.id_devolucion = $1`, [idDevolucion])).rows[0];
  if (!d) throw AppError.noEncontrado('Devolución no encontrada');
  exigirModoActivo(d);
  if (d.estado === 'Procesada') throw AppError.conflicto('Esta devolución ya está marcada como devuelta');
  if (d.estado_pago === 'Reembolsado') throw AppError.conflicto('El pago ya fue anulado en la pasarela: no lo devuelvas de nuevo por fuera');
  if (metodoDe(d) === 'pasarela') {
    if (enVuelo.has(idDevolucion)) throw enProceso();
    const c = await consultarEnPasarela(d); // fuera de toda transacción: Wompi puede tardar
    if (c.estado === 'VOIDED') {
      await cerrarAnulada(idDevolucion, { idExterno: c.id ?? null, nota: 'Anulada en la pasarela (confirmada al consultar a Wompi)' });
      return {
        ...(await filas({ id: idDevolucion }))[0],
        aviso: 'Wompi ya había devuelto este dinero a la tarjeta del cliente. La devolución quedó cerrada: no lo devuelvas otra vez por fuera.',
      };
    }
    if (c.incoherente) {
      throw AppError.negocio('TRANSACCION_NO_COINCIDE', 'La transacción que informa Wompi no coincide con este pago. Revísala en el panel de Wompi antes de devolver el dinero');
    }
    if (c.noEncontrada) {
      throw AppError.negocio('TRANSACCION_NO_ENCONTRADA', 'Wompi responde que esta transacción no existe, así que no se puede confirmar si el dinero ya fue devuelto. Revísala en el panel de Wompi');
    }
    if (c.desconocido) {
      throw new AppError('PASARELA_NO_RESPONDE', 503,
        'No pudimos confirmar con Wompi si este dinero ya fue devuelto. No la marques como devuelta todavía: inténtalo de nuevo en unos minutos');
    }
  }
  const hecho = await withTransaction(async (client) => {
    const x = await bloquear(client, idDevolucion);
    if (!x) throw AppError.noEncontrado('Devolución no encontrada');
    if (x.estado === 'Procesada') throw AppError.conflicto('Esta devolución ya está marcada como devuelta');
    // «Solicitada» + pasarela = hay una anulación en curso o esperando confirmación: devolverlo por fuera ahora podría pagar dos veces.
    if (x.metodo === 'pasarela' && x.estado === 'Solicitada') throw enProceso();
    // Si la pasarela ya anuló el cobro, devolver otra vez por fuera sería pagar dos veces.
    if (x.estado_pago === 'Reembolsado') {
      throw AppError.conflicto('El pago ya fue anulado en la pasarela: no lo devuelvas de nuevo por fuera');
    }
    await client.query(
      `UPDATE devolucion SET estado = 'Procesada', metodo = 'manual', nota = $2, fecha_proceso = now(), id_procesa = $3
        WHERE id_devolucion = $1`, [idDevolucion, nota, idAdmin]);
    await cerrarPago(client, x.id_pago);
    return true;
  });
  if (hecho) await avisos.devolucionProcesada(idDevolucion);
  return (await filas({ id: idDevolucion }))[0];
}

/**
 * Cierre verificado: la salida para una devolución «Fallida» que Wompi no puede confirmar (responde 404, o la transacción no es la
 * de este pago). Se le pregunta EN ESE MOMENTO; el administrador confirma que revisó el panel de Wompi y que el cliente recibió su
 * dinero una sola vez, y deja una nota. Nunca con «Solicitada», con una anulación en curso ni si Wompi no respondió (tiempo
 * agotado, red, 401, 403, 429, 5xx). Si Wompi dice VOIDED se cierra por el camino automático. Queda quién, cuándo y la nota.
 */
export async function cerrarVerificado(idAdmin, idDevolucion, nota) {
  const d = (await query(`${SQL_DEVOLUCION_Y_PAGO} WHERE d.id_devolucion = $1`, [idDevolucion])).rows[0];
  if (!d) throw AppError.noEncontrado('Devolución no encontrada');
  exigirModoActivo(d);
  if (d.estado === 'Procesada') throw AppError.conflicto('Esta devolución ya está marcada como devuelta');
  if (d.estado_pago === 'Reembolsado') throw AppError.conflicto('El pago ya fue anulado en la pasarela: no lo devuelvas de nuevo por fuera');
  if (d.metodo === 'pasarela' && (d.estado === 'Solicitada' || enVuelo.has(idDevolucion))) throw enProceso();
  const noPermitido = (mensaje) => AppError.negocio('CIERRE_VERIFICADO_NO_PERMITIDO', mensaje);
  if (d.metodo !== 'pasarela' || d.estado !== 'Fallida' || !esDeWompi(d)) {
    throw noPermitido('El cierre verificado es solo para una anulación automática «Fallida» que Wompi no puede confirmar: usa «Marcar como devuelta»');
  }
  enVuelo.add(idDevolucion);
  let motivo;
  try {
    const c = await consultarEnPasarela(d); // fuera de toda transacción
    if (c.estado === 'VOIDED') {
      await cerrarAnulada(idDevolucion, { idExterno: c.id ?? null, nota: 'Anulada en la pasarela (confirmada al consultar a Wompi)' });
      return {
        ...(await filas({ id: idDevolucion }))[0],
        aviso: 'Wompi ya había devuelto este dinero a la tarjeta del cliente. La devolución quedó cerrada: no lo devuelvas otra vez por fuera.',
      };
    }
    if (c.desconocido) {
      throw new AppError('PASARELA_NO_RESPONDE', 503, 'No pudimos consultar a Wompi, así que no se puede cerrar todavía. Inténtalo de nuevo en unos minutos');
    }
    if (c.noEncontrada) motivo = 'transacción no encontrada';
    else if (c.incoherente) motivo = 'la transacción no coincide con el pago';
    else throw noPermitido('Wompi sí encuentra esta transacción y coincide con el pago: usa «Marcar como devuelta» o «Reintentar anulación»');
    await withTransaction(async (client) => {
      const x = await bloquear(client, idDevolucion);
      if (x?.estado !== 'Fallida' || x.estado_pago === 'Reembolsado') {
        throw AppError.conflicto('La devolución cambió mientras se consultaba a Wompi. Vuelve a mirarla');
      }
      await client.query(
        `UPDATE devolucion SET estado = 'Procesada', metodo = 'manual', nota = $2, fecha_proceso = now(), id_procesa = $3
          WHERE id_devolucion = $1`, [idDevolucion, `Cierre verificado (${motivo}): ${nota}`.slice(0, 500), idAdmin]);
      await cerrarPago(client, x.id_pago);
    });
  } finally {
    enVuelo.delete(idDevolucion);
  }
  logSecurityEvent('devolucion_cierre_verificado', { idDevolucion, idAdmin, motivo });
  await avisos.devolucionProcesada(idDevolucion);
  return (await filas({ id: idDevolucion }))[0];
}

/**
 * Reintenta la anulación automática de una devolución «Fallida» (o «Solicitada» atascada). Primero consulta a Wompi: si ya está
 * anulada la cierra sin enviar otro «anular».
 */
export async function reintentar(idDevolucion) {
  const r = await query(`${SQL_DEVOLUCION_Y_PAGO} WHERE d.id_devolucion = $1`, [idDevolucion]);
  if (r.rowCount === 0) throw AppError.noEncontrado('Devolución no encontrada');
  exigirModoActivo(r.rows[0]);
  const { estado, metodo } = r.rows[0];
  if (metodo !== 'pasarela' || !['Fallida', 'Solicitada'].includes(estado)) {
    throw AppError.negocio('DEVOLUCION_NO_REINTENTABLE', 'Solo se reintentan devoluciones automáticas fallidas; las manuales se marcan como devueltas');
  }
  const resultado = await intentarAutomatica(idDevolucion, { consultarPrimero: true });
  const fila = (await filas({ id: idDevolucion }))[0];
  if (resultado === 'en_curso') return { ...fila, aviso: 'Esta anulación ya se está procesando en este momento. Vuelve a mirar en unos segundos.' };
  if (resultado === 'no_encontrada') {
    return { ...fila, aviso: 'Wompi responde que esta transacción no existe, así que no se envió la anulación. Revísala en el panel de Wompi.' };
  }
  if (resultado === 'en_proceso') return { ...fila, aviso: 'Wompi todavía no confirma la anulación. Se revisa sola cada cierto tiempo.' };
  return fila;
}

/** Devolución de una cita (para su detalle). */
export async function deCita(exec, idCita) {
  const r = await exec.query(
    `SELECT ${COLS} FROM devolucion d WHERE d.id_cita = $1 ORDER BY d.id_devolucion DESC LIMIT 1`, [idCita]);
  return r.rows[0] ?? null;
}
