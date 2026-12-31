import { randomBytes } from 'node:crypto';
import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { proveedorActivo, wompi } from './pasarelas/index.js';
import { ahoraNegocio, aMinutos } from '../../utils/tiempo.js';
import { hayChoque, citasOcupadas } from '../../utils/agenda.js';
import { exigirCobertura } from '../citas/cobertura.js';
import { validarReserva, insertarReserva, bloquearAgendaDelDia, exigirAnticipacion } from '../citas/citas.service.js';
import { liberarReservasVencidas, MOTIVO_PAGO_RECHAZADO, MOTIVO_PAGO_TARDIO, MOTIVOS_PAGO } from '../citas/retencion.js';
import { SQL_TIENE_USOS, sqlPagadoEnModo } from '../suscripciones/uso.js';
import * as devoluciones from '../devoluciones/devoluciones.service.js';
import * as avisos from '../notificaciones/notificaciones.service.js';
import { congelarValorDePlan } from '../finanzas/produccion.js';

// Reservas por pagar que un mismo cliente puede mantener a la vez (evita acaparar horarios sin pagar).
const MAX_RESERVAS_PENDIENTES = 3;

const COLS_PAGO = `p.id_pago, p.referencia, p.proveedor, p.valor, p.medio_pago, p.estado, p.estado_pasarela,
  p.id_transaccion, p.fecha_pago, p.fecha_actualizacion, p.expira_en, p.id_suscripcion, p.id_cita, p.es_prueba`;

const nuevaReferencia = () => `PC-${randomBytes(8).toString('hex').toUpperCase()}`;
const centavos = (valor) => Math.round(Number(valor) * 100);

/** Datos de checkout de un pago pendiente (se regeneran: la firma no se guarda). */
async function checkoutDe(pago, correo) {
  const proveedor = proveedorActivo();
  return proveedor.crearCheckout({
    referencia: pago.referencia,
    montoCentavos: centavos(pago.valor),
    expiraEn: new Date(pago.expira_en),
    retornoUrl: `${env.appUrl}/cliente/pagos/${pago.referencia}`,
    correo,
  });
}

/**
 * Inicia una compra: suscripción «Pendiente» + pago «Pendiente» con referencia única, atómicos.
 * Doble envío: si ya hay un pago pendiente vigente para la misma mascota y plan, se reutiliza.
 */
export async function crearCheckout(idUsuario, { id_mascota, id_plan, medio_pago }) {
  const m = await query(
    `SELECT u.ciudad FROM mascota m JOIN usuario u ON u.id_usuario = m.id_usuario
      WHERE m.id_mascota = $1 AND m.id_usuario = $2 AND m.estado <> 'Inactiva'`,
    [id_mascota, idUsuario],
  );
  if (m.rowCount === 0) throw AppError.noEncontrado('Mascota no encontrada');
  // Un plan no tiene horario ni ciudad de visita (se vende sin agenda): solo se mira la ciudad del perfil. Se valida
  // ANTES de crear la suscripción o el pago. Sin la anticipación de 2 h: eso solo aplica a visitas con horario.
  exigirCobertura(m.rows[0].ciudad, {
    contexto: `Tu ciudad en el perfil es «${String(m.rows[0].ciudad).trim()}»: si ahora vives donde atendemos, actualízala en Mi perfil`,
  });
  const p = await query(`SELECT id_plan, precio, vigencia_dias, estado FROM plan WHERE id_plan = $1`, [id_plan]);
  if (p.rowCount === 0) throw AppError.noEncontrado('Plan no encontrado');
  const plan = p.rows[0];
  if (plan.estado !== 'Activo') throw AppError.negocio('PLAN_INACTIVO', 'El plan no está disponible');
  if (centavos(plan.precio) <= 0) throw AppError.negocio('PLAN_SIN_PRECIO', 'El plan no tiene un precio cobrable');
  const correo = (await query('SELECT correo FROM usuario WHERE id_usuario = $1', [idUsuario])).rows[0]?.correo;

  const pago = await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`pago:${id_mascota}:${id_plan}`]);
    // Mismo plan ya utilizable para esta mascota (Activa, no vencido y con unidades por usar): no se vende
    // dos veces. Uno agotado o vencido sí se puede volver a comprar; cambiar a OTRO plan siempre se permite.
    const activo = await client.query(
      `SELECT 1 FROM suscripcion s WHERE s.id_mascota = $1 AND s.id_plan = $2 AND s.estado = 'Activa'
          AND s.fecha_fin >= $3::date AND ${SQL_TIENE_USOS} AND ${sqlPagadoEnModo('$4')} LIMIT 1`,
      [id_mascota, id_plan, ahoraNegocio().fecha, env.pagos.modoPrueba],
    );
    if (activo.rowCount > 0) throw new AppError('PLAN_YA_ACTIVO', 409, 'Esta mascota ya tiene este plan activo y aún le quedan usos');
    const previo = await client.query(
      `SELECT ${COLS_PAGO} FROM pago p JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
        WHERE s.id_mascota = $1 AND s.id_plan = $2 AND p.estado = 'Pendiente' AND p.proveedor = $3
          AND p.expira_en > now() AND p.id_transaccion IS NULL AND p.es_prueba = $4
        ORDER BY p.id_pago DESC LIMIT 1`,
      [id_mascota, id_plan, env.pagos.proveedor, env.pagos.modoPrueba],
    );
    if (previo.rowCount > 0) return previo.rows[0]; // doble envío: se reutiliza el mismo pago pendiente
    // Pago ya en curso en la pasarela (con transacción) y aún vigente: tampoco se abre otro igual.
    const enCurso = await client.query(
      `SELECT 1 FROM pago p JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
        WHERE s.id_mascota = $1 AND s.id_plan = $2 AND p.estado = 'Pendiente' AND p.expira_en > now()
          AND p.id_transaccion IS NOT NULL AND p.es_prueba = $3 LIMIT 1`,
      [id_mascota, id_plan, env.pagos.modoPrueba],
    );
    if (enCurso.rowCount > 0) throw new AppError('PLAN_YA_ACTIVO', 409, 'Ya hay un pago en proceso para este plan y esta mascota');

    const sus = await client.query(
      `INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
       VALUES ($1, $2, $4::date, $4::date + ($3 || ' days')::interval, 'Pendiente')
       RETURNING id_suscripcion`,
      [id_mascota, id_plan, plan.vigencia_dias, ahoraNegocio().fecha],
    );
    // Finanzas: el valor de cada servicio del plan queda congelado con esta compra (editar el plan luego no lo cambia).
    await congelarValorDePlan(client, sus.rows[0].id_suscripcion, id_plan, plan.precio);
    const r = await client.query(
      `INSERT INTO pago (id_suscripcion, valor, medio_pago, estado, referencia, proveedor, expira_en, es_prueba)
       VALUES ($1, $2, $3, 'Pendiente', $4, $5, now() + ($6 || ' minutes')::interval, $7)
       RETURNING id_pago, referencia, proveedor, valor, medio_pago, estado, estado_pasarela, id_transaccion,
                 fecha_pago, fecha_actualizacion, expira_en, id_suscripcion`,
      [sus.rows[0].id_suscripcion, plan.precio, medio_pago, nuevaReferencia(), env.pagos.proveedor, env.pagos.wompi.expiraMin, env.pagos.modoPrueba],
    );
    return r.rows[0];
  });
  return { pago, checkout: await checkoutDe(pago, correo) };
}

/**
 * Aplica el resultado de una transacción. Es el ÚNICO camino que aprueba un pago (webhook,
 * consulta directa a la pasarela o simulación en desarrollo). Idempotente y con bloqueo de fila.
 * Devuelve un código de resultado: aplicado | duplicado | desconocido | monto_invalido | ya_final | sin_cambio.
 */
export async function aplicarResultado(ev, proveedor) {
  const despues = { citaProgramada: null, devolucionProcesada: null, devolucionSolicitada: null };
  const resultado = await aplicarEnTransaccion(ev, proveedor, despues);
  // Los avisos de la reserva salen solo cuando el pago se aprobó (y una sola vez: replays no llegan aquí).
  if (despues.citaProgramada) await avisos.citaProgramada(despues.citaProgramada); // nunca lanza
  if (despues.devolucionProcesada) await avisos.devolucionProcesada(despues.devolucionProcesada);
  if (despues.devolucionSolicitada) await devoluciones.despuesDeSolicitar(despues.devolucionSolicitada); // nunca lanza
  return resultado;
}

function aplicarEnTransaccion(ev, proveedor, despues) {
  return withTransaction(async (client) => {
    if (ev.checksum) {
      const ins = await client.query(
        `INSERT INTO pago_evento (proveedor, checksum, referencia, estado, resultado)
         VALUES ($1, $2, $3, $4, 'recibido') ON CONFLICT (proveedor, checksum) DO NOTHING RETURNING id_evento`,
        [proveedor, ev.checksum, ev.referencia ?? null, ev.estado_pasarela ?? null],
      );
      if (ins.rowCount === 0) return 'duplicado'; // repetición del mismo evento
    }
    const reg = (resultado) => ev.checksum && client.query(
      'UPDATE pago_evento SET resultado = $3 WHERE proveedor = $1 AND checksum = $2', [proveedor, ev.checksum, resultado]);

    const r = await client.query(
      `SELECT p.id_pago, p.valor, p.estado, p.estado_pasarela, p.id_transaccion, p.id_suscripcion, p.id_cita, p.proveedor, p.es_prueba
         FROM pago p WHERE p.referencia = $1 FOR UPDATE`, [ev.referencia]);
    if (r.rowCount === 0) { await reg('desconocido'); return 'desconocido'; }
    const pago = r.rows[0];
    if (pago.proveedor !== proveedor) { await reg('proveedor_distinto'); return 'desconocido'; }
    if (ev.monto_centavos !== undefined && (ev.monto_centavos !== centavos(pago.valor) || (ev.moneda && ev.moneda !== 'COP'))) {
      await reg('monto_invalido');
      console.warn(`[pagos] monto/moneda no coincide en ${ev.referencia}`);
      return 'monto_invalido';
    }
    // Anulación (void) confirmada por la pasarela de un pago ya aprobado: cierra su devolución automática.
    if (pago.estado === 'Aprobado' && ev.estado_pasarela === 'VOIDED') {
      const idDev = await devoluciones.confirmarAnulacionPasarela(client, pago.id_pago);
      await reg(idDev ? 'anulado' : 'ya_final');
      if (idDev) despues.devolucionProcesada = idDev;
      return idDev ? 'aplicado' : 'ya_final';
    }
    // Estados finales no retroceden. Excepción: pago vencido localmente que la pasarela sí aprobó.
    const vencidoLocal = pago.estado === 'Rechazado' && pago.estado_pasarela === 'EXPIRED';
    if (pago.estado !== 'Pendiente' && !(vencidoLocal && ev.estado === 'Aprobado')) { await reg('ya_final'); return 'ya_final'; }
    if (ev.estado === 'Pendiente' && pago.id_transaccion === ev.id_transaccion && pago.estado_pasarela === ev.estado_pasarela) {
      await reg('sin_cambio'); return 'sin_cambio';
    }

    await client.query(
      `UPDATE pago SET estado = $2::varchar, id_transaccion = COALESCE($3, id_transaccion), estado_pasarela = $4,
              medio_pago = CASE WHEN $2::varchar = 'Aprobado' THEN COALESCE($5, medio_pago) ELSE medio_pago END,
              fecha_pago = CASE WHEN $2::varchar = 'Aprobado' THEN now() ELSE fecha_pago END,
              fecha_actualizacion = now()
        WHERE id_pago = $1`,
      [pago.id_pago, ev.estado, ev.id_transaccion ?? null, ev.estado_pasarela ?? null, ev.medio_pago ?? null],
    );
    if (pago.id_cita) {
      await aplicarACita(client, pago.id_cita, ev.estado, despues);
    } else if (ev.estado === 'Aprobado') {
      // Cambio de plan: serializa por mascota y cierra el plan anterior en la misma transacción.
      const m = await client.query('SELECT id_mascota FROM suscripcion WHERE id_suscripcion = $1', [pago.id_suscripcion]);
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`plan-mascota:${m.rows[0].id_mascota}`]);
      await client.query(
        // Solo cierra planes pagados en el MISMO modo que este pago: los del otro modo se conservan.
        `UPDATE suscripcion s SET estado = CASE WHEN fecha_fin < $3::date THEN 'Vencida' ELSE 'Cancelada' END
          WHERE id_mascota = $1 AND estado = 'Activa' AND id_suscripcion <> $2 AND ${sqlPagadoEnModo('$4')}`,
        [m.rows[0].id_mascota, pago.id_suscripcion, ahoraNegocio().fecha, pago.es_prueba]);
      await client.query(
        `UPDATE suscripcion s SET estado = 'Activa', fecha_inicio = $2::date,
                fecha_fin = $2::date + (s.fecha_fin - s.fecha_inicio)
           WHERE s.id_suscripcion = $1 AND s.estado IN ('Pendiente','Cancelada')`,
        [pago.id_suscripcion, ahoraNegocio().fecha]);
    } else if (ev.estado === 'Rechazado') {
      await client.query(`UPDATE suscripcion SET estado = 'Cancelada' WHERE id_suscripcion = $1 AND estado = 'Pendiente'`, [pago.id_suscripcion]);
    }
    await reg('aplicado');
    return 'aplicado';
  });
}

/**
 * Efecto de un pago sobre su cita. Aprobado: «Pendiente de pago» → «Programada» (y se avisa). Si la reserva
 * ya se había liberado por vencimiento y la pasarela aprobó después, se intenta recuperar el horario; si ya
 * lo tomó otra persona, la cita queda cancelada con una nota para que soporte devuelva el dinero.
 * Rechazado: la cita se cancela y el horario queda libre.
 */
async function aplicarACita(client, idCita, estadoPago, despues) {
  const c = (await client.query(
    `SELECT id_cita, estado, id_personal, fecha, hora_inicio, hora_fin FROM cita WHERE id_cita = $1 FOR UPDATE`,
    [idCita])).rows[0];
  if (!c) return;
  if (estadoPago === 'Aprobado') {
    if (c.estado === 'Pendiente de pago') {
      if (devoluciones.yaInicio(c)) {
        // El pago llegó cuando el horario ya pasó: no se agenda; el dinero queda en la cola de devoluciones.
        await client.query(`UPDATE cita SET estado = 'Cancelada', motivo_cancelacion = $2 WHERE id_cita = $1`, [idCita, MOTIVO_PAGO_TARDIO]);
        despues.devolucionSolicitada = await devoluciones.devolverPagoSinCita(client, idCita, MOTIVO_PAGO_TARDIO);
      } else {
        await client.query(`UPDATE cita SET estado = 'Programada' WHERE id_cita = $1`, [idCita]);
        despues.citaProgramada = idCita;
      }
    } else if (c.estado === 'Cancelada') {
      await bloquearAgendaDelDia(client, String(c.fecha).slice(0, 10));
      // Pago aprobado tarde: solo cuenta el traslado entre visitas; NO se vuelve a exigir la anticipación de 2 h (la
      // reserva ya se hizo con ella). Si el horario ya no está libre se mantiene la devolución.
      const ocupadas = await citasOcupadas(client, { fecha: String(c.fecha).slice(0, 10), idPersonal: c.id_personal, excluirCita: idCita });
      const ocupado = hayChoque(aMinutos(c.hora_inicio), aMinutos(c.hora_fin), ocupadas);
      if (!ocupado && !devoluciones.yaInicio(c)) {
        // Se quita solo el motivo que puso el sistema al liberar el horario; las indicaciones del cliente no se tocan.
        await client.query(
          `UPDATE cita SET estado = 'Programada',
                  motivo_cancelacion = CASE WHEN motivo_cancelacion = ANY($2) THEN NULL ELSE motivo_cancelacion END
            WHERE id_cita = $1`, [idCita, MOTIVOS_PAGO]);
        despues.citaProgramada = idCita;
      } else {
        await client.query(
          `UPDATE cita SET motivo_cancelacion = $2 WHERE id_cita = $1`, [idCita, MOTIVO_PAGO_TARDIO]);
        despues.devolucionSolicitada = await devoluciones.devolverPagoSinCita(client, idCita, MOTIVO_PAGO_TARDIO);
        console.warn(`[pagos] pago aprobado tardío sin horario disponible (cita ${idCita}): devolución pendiente`);
      }
    }
  } else if (estadoPago === 'Rechazado' && c.estado === 'Pendiente de pago') {
    await client.query(`UPDATE cita SET estado = 'Cancelada', motivo_cancelacion = $2 WHERE id_cita = $1`, [idCita, MOTIVO_PAGO_RECHAZADO]);
  }
}

/** Webhook de Wompi: la firma se valida en el adaptador; devuelve el resultado para el log. */
export async function procesarWebhookWompi(body, headers) {
  const ev = wompi.leerEvento(body, headers);
  if (ev.ignorar) return 'ignorado';
  return aplicarResultado(ev, 'wompi');
}

/** Vence los pagos pendientes sin transacción cuyo enlace caducó. */
async function vencerCaducados(idUsuario) {
  await liberarReservasVencidas();
  await withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE pago p SET estado = 'Rechazado', estado_pasarela = 'EXPIRED', fecha_actualizacion = now()
         FROM suscripcion s JOIN mascota m ON m.id_mascota = s.id_mascota
        WHERE s.id_suscripcion = p.id_suscripcion AND m.id_usuario = $1
          AND p.estado = 'Pendiente' AND p.expira_en < now() AND p.id_transaccion IS NULL
        RETURNING p.id_suscripcion`, [idUsuario]);
    if (r.rowCount > 0) {
      await client.query(`UPDATE suscripcion SET estado = 'Cancelada' WHERE estado = 'Pendiente' AND id_suscripcion = ANY($1)`,
        [r.rows.map((x) => x.id_suscripcion)]);
    }
  });
}

const SELECT_VISTA = `SELECT ${COLS_PAGO},
         CASE WHEN p.id_cita IS NULL THEN 'plan' ELSE 'cita' END AS tipo,
         pl.nombre AS plan, m.nombre AS mascota, s.estado AS estado_suscripcion, s.id_plan, m.id_mascota,
         s.fecha_inicio, s.fecha_fin,
         dv.estado AS estado_devolucion, dv.monto AS monto_devolucion,
         sv.nombre AS servicio, c.fecha AS fecha_cita, to_char(c.hora_inicio, 'HH24:MI') AS hora_cita, c.estado AS estado_cita,
         pe.nombres || ' ' || pe.apellidos AS profesional
    FROM pago p
    LEFT JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
    LEFT JOIN plan pl ON pl.id_plan = s.id_plan
    LEFT JOIN cita c ON c.id_cita = p.id_cita
    LEFT JOIN servicio sv ON sv.id_servicio = c.id_servicio
    LEFT JOIN personal pe ON pe.id_personal = c.id_personal
    LEFT JOIN devolucion dv ON dv.id_pago = p.id_pago
    JOIN mascota m ON m.id_mascota = COALESCE(s.id_mascota, c.id_mascota)`;

/**
 * `reanudable`: el cliente todavía puede abrir la pasarela con este pago (Pendiente, vigente, sin transacción asociada y de la
 * pasarela activa). La web decide con esto si ofrece «Continuar al pago»; el endpoint lo vuelve a comprobar.
 */
const conReanudable = (p) => ({
  ...p,
  reanudable: p.estado === 'Pendiente' && !p.id_transaccion && new Date(p.expira_en) > new Date() && p.proveedor === env.pagos.proveedor
    && !devoluciones.deOtroModo(p),
});

export async function listar(idUsuario) {
  await vencerCaducados(idUsuario);
  const r = await query(`${SELECT_VISTA} WHERE m.id_usuario = $1 ORDER BY p.id_pago DESC LIMIT 100`, [idUsuario]);
  return r.rows.map(conReanudable);
}

/**
 * Estado de un pago del cliente (la web lo consulta periódicamente). Si Wompi devolvió un id de
 * transacción en el retorno, se contrasta directamente con la API de Wompi (nunca se confía en el navegador).
 */
export async function obtener(idUsuario, referencia, idTransaccion) {
  await vencerCaducados(idUsuario);
  const cargar = () => query(`${SELECT_VISTA} WHERE p.referencia = $1 AND m.id_usuario = $2`, [referencia, idUsuario]);
  let r = await cargar();
  if (r.rowCount === 0) throw AppError.noEncontrado('Pago no encontrado');
  const pago = r.rows[0];
  if (pago.estado === 'Pendiente' && idTransaccion && pago.proveedor === 'wompi' && env.pagos.proveedor === 'wompi' && !devoluciones.deOtroModo(pago)) {
    try {
      const tx = await wompi.consultarTransaccion(idTransaccion);
      if (tx && tx.referencia === referencia) { await aplicarResultado(tx, 'wompi'); r = await cargar(); }
    } catch (err) { console.warn('[pagos] consulta a la pasarela falló:', err.message); }
  }
  return conReanudable(r.rows[0]);
}

const MENSAJE_NO_PENDIENTE = {
  Aprobado: 'Este pago ya fue aprobado',
  Reembolsado: 'Este pago ya fue devuelto',
  Rechazado: 'Este pago ya no está disponible: fue rechazado',
};

/**
 * Retoma el pago de una compra que el cliente dejó sin terminar (salió de la pasarela sin pagar): vuelve a dar los datos de
 * checkout del MISMO pago, sin crear otro pago, otra cita ni otra suscripción. Sirve para citas y para planes. Solo su dueño
 * (si no, 404) y solo con el pago Pendiente, vigente y sin transacción asociada; con una transacción en curso (p. ej. PSE) no se
 * ofrece pagar de nuevo.
 */
export async function reanudarCheckout(idUsuario, referencia) {
  const pago = await obtener(idUsuario, referencia); // vence lo caducado y comprueba que el pago es suyo
  if (pago.estado === 'Pendiente' && pago.id_transaccion) {
    throw new AppError('PAGO_EN_PROCESO', 409, 'Tu pago ya está en proceso: espera a que la pasarela lo confirme');
  }
  if (pago.estado === 'Pendiente' && devoluciones.deOtroModo(pago)) {
    throw AppError.negocio('PAGO_NO_PENDIENTE', 'Este pago no se puede continuar. Haz la compra de nuevo cuando venza');
  }
  if (!pago.reanudable) {
    const vencido = pago.estado === 'Rechazado' && pago.estado_pasarela === 'EXPIRED';
    throw AppError.negocio('PAGO_NO_PENDIENTE', vencido
      ? 'El tiempo para pagar venció. Elige otro horario o vuelve a elegir el plan'
      : (MENSAJE_NO_PENDIENTE[pago.estado] ?? 'Este pago no se puede continuar'));
  }
  const correo = (await query('SELECT correo FROM usuario WHERE id_usuario = $1', [idUsuario])).rows[0]?.correo;
  return { pago, checkout: await checkoutDe(pago, correo) };
}

/** Solo desarrollo: resuelve un pago de la pasarela simulada (equivale a un webhook). */
export async function simular(idUsuario, referencia, resultado) {
  if (env.isProd || env.pagos.proveedor !== 'simulada') throw AppError.noEncontrado('Recurso no encontrado');
  const pago = await obtener(idUsuario, referencia);
  if (pago.proveedor !== 'simulada') throw AppError.noEncontrado('Pago no encontrado');
  const estado = { aprobado: 'Aprobado', rechazado: 'Rechazado', pendiente: 'Pendiente' }[resultado];
  await aplicarResultado({
    referencia, estado, estado_pasarela: resultado.toUpperCase(), id_transaccion: `SIM-${referencia}`,
    monto_centavos: centavos(pago.valor), moneda: 'COP',
  }, 'simulada');
  return obtener(idUsuario, referencia);
}

// Condición ÚNICA de «ya hay una reserva pendiente y vigente de este horario» (parámetros $1..$7: mascota, servicio,
// profesional, fecha, hora, proveedor y modo de prueba o real). La usan la comprobación previa y la de dentro de la transacción: si se separaran,
// una podría decir que sí y la otra que no.
const SQL_RESERVA_PENDIENTE_VIGENTE = `c.id_mascota = $1 AND c.id_servicio = $2 AND c.id_personal = $3 AND c.fecha = $4
          AND c.hora_inicio = $5::time AND c.estado = 'Pendiente de pago'
          AND p.estado = 'Pendiente' AND p.proveedor = $6 AND p.es_prueba = $7 AND p.expira_en > now() AND p.id_transaccion IS NULL`;

/** ¿Este usuario tiene una reserva pendiente y vigente de ESTE horario con una mascota suya? (reintento de pago). */
async function tieneReservaPendienteVigente(idUsuario, data) {
  const r = await query(
    `SELECT 1 FROM pago p JOIN cita c ON c.id_cita = p.id_cita JOIN mascota m ON m.id_mascota = c.id_mascota
      WHERE ${SQL_RESERVA_PENDIENTE_VIGENTE} AND m.id_usuario = $8 LIMIT 1`,
    [data.id_mascota, data.id_servicio, data.id_personal, data.fecha, data.hora_inicio, env.pagos.proveedor, env.pagos.modoPrueba, idUsuario]);
  return r.rowCount > 0;
}

/**
 * Compra individual de una atención. Crea la cita «Pendiente de pago» (retiene el horario con las mismas
 * reglas y bloqueos que una reserva normal) y un pago «Pendiente» por el precio del servicio, con los datos
 * de checkout de la pasarela. El horario se libera si el pago se rechaza o caduca (PAGOS_EXPIRA_MIN).
 * Doble envío: la misma reserva (mascota, servicio, profesional, fecha y hora) reutiliza su pago pendiente.
 * Reintento: si el cliente ya tiene esa reserva pendiente y vigente, se le devuelve sin exigir OTRA VEZ la anticipación de
 * 2 h (la pasó al apartarla; el reloj siguió corriendo mientras pagaba). Una reserva nueva, ajena o vencida sí la exige.
 */
export async function crearCheckoutCita(user, { medio_pago, ...data }) {
  await liberarReservasVencidas();
  const reservaVigente = await tieneReservaPendienteVigente(user.id, data);
  const ctx = await validarReserva(user, data, { reservaVigente });
  const valor = Number(ctx.servicio.precio_base);
  if (centavos(valor) <= 0) throw AppError.negocio('SERVICIO_SIN_PRECIO', 'El servicio no tiene un precio cobrable');
  const correo = (await query('SELECT correo FROM usuario WHERE id_usuario = $1', [user.id])).rows[0]?.correo;

  const { pago, cita } = await withTransaction(async (client) => {
    // Orden de bloqueos (único lugar que toma ambos): 1) reservas del usuario, 2) agenda del día.
    // El tope de reservas por pagar no puede saltarse con solicitudes simultáneas.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`reservas:${user.id}`]);
    await bloquearAgendaDelDia(client, data.fecha);
    const previo = await client.query(
      `SELECT ${COLS_PAGO} FROM pago p JOIN cita c ON c.id_cita = p.id_cita
        WHERE ${SQL_RESERVA_PENDIENTE_VIGENTE}
        ORDER BY p.id_pago DESC LIMIT 1`,
      [data.id_mascota, data.id_servicio, data.id_personal, data.fecha, data.hora_inicio, env.pagos.proveedor, env.pagos.modoPrueba]);
    if (previo.rowCount > 0) return { pago: previo.rows[0], cita: null };
    // La reserva que permitió saltarse la anticipación ya no está (venció o se pagó entre las dos consultas): se crea una
    // NUEVA, así que se exige como a cualquiera. Sin esto, esa carrera dejaría reservar a menos de 2 h.
    if (reservaVigente) exigirAnticipacion(user, data.fecha, data.hora_inicio);
    const pendientes = await client.query(
      `SELECT count(*)::int AS n FROM cita c JOIN mascota m ON m.id_mascota = c.id_mascota
        WHERE m.id_usuario = $1 AND c.estado = 'Pendiente de pago'`, [user.id]);
    if (pendientes.rows[0].n >= MAX_RESERVAS_PENDIENTES) {
      throw new AppError('DEMASIADAS_RESERVAS_PENDIENTES', 409,
        'Ya tienes varias reservas esperando pago. Termina o espera a que venzan antes de apartar otra');
    }
    const cita = await insertarReserva(client, ctx, data, { estado: 'Pendiente de pago' });
    const r = await client.query(
      `INSERT INTO pago (id_cita, valor, medio_pago, estado, referencia, proveedor, expira_en, es_prueba)
       VALUES ($1, $2, $3, 'Pendiente', $4, $5, now() + ($6 || ' minutes')::interval, $7)
       RETURNING id_pago, referencia, proveedor, valor, medio_pago, estado, estado_pasarela, id_transaccion,
                 fecha_pago, fecha_actualizacion, expira_en, id_suscripcion, id_cita`,
      [cita.id_cita, valor, medio_pago, nuevaReferencia(), env.pagos.proveedor, env.pagos.wompi.expiraMin, env.pagos.modoPrueba]);
    return { pago: r.rows[0], cita };
  });
  return { pago, cita, checkout: await checkoutDe(pago, correo) };
}
