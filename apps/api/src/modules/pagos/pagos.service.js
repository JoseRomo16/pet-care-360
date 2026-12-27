import { randomBytes } from 'node:crypto';
import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { proveedorActivo, wompi } from './pasarelas/index.js';

const COLS_PAGO = `p.id_pago, p.referencia, p.proveedor, p.valor, p.medio_pago, p.estado, p.estado_pasarela,
  p.id_transaccion, p.fecha_pago, p.fecha_actualizacion, p.expira_en, p.id_suscripcion`;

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
    `SELECT 1 FROM mascota WHERE id_mascota = $1 AND id_usuario = $2 AND estado <> 'Inactiva'`,
    [id_mascota, idUsuario],
  );
  if (m.rowCount === 0) throw AppError.noEncontrado('Mascota no encontrada');
  const p = await query(`SELECT id_plan, precio, vigencia_dias, estado FROM plan WHERE id_plan = $1`, [id_plan]);
  if (p.rowCount === 0) throw AppError.noEncontrado('Plan no encontrado');
  const plan = p.rows[0];
  if (plan.estado !== 'Activo') throw AppError.negocio('PLAN_INACTIVO', 'El plan no está disponible');
  if (centavos(plan.precio) <= 0) throw AppError.negocio('PLAN_SIN_PRECIO', 'El plan no tiene un precio cobrable');
  const correo = (await query('SELECT correo FROM usuario WHERE id_usuario = $1', [idUsuario])).rows[0]?.correo;

  const pago = await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`pago:${id_mascota}:${id_plan}`]);
    // Mismo plan ya vigente para esta mascota: no se vende dos veces (cambiar a OTRO plan sí se permite).
    const activo = await client.query(
      `SELECT 1 FROM suscripcion WHERE id_mascota = $1 AND id_plan = $2 AND estado = 'Activa' AND fecha_fin >= CURRENT_DATE LIMIT 1`,
      [id_mascota, id_plan],
    );
    if (activo.rowCount > 0) throw new AppError('PLAN_YA_ACTIVO', 409, 'Esta mascota ya tiene este plan activo');
    const previo = await client.query(
      `SELECT ${COLS_PAGO} FROM pago p JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
        WHERE s.id_mascota = $1 AND s.id_plan = $2 AND p.estado = 'Pendiente' AND p.proveedor = $3
          AND p.expira_en > now() AND p.id_transaccion IS NULL
        ORDER BY p.id_pago DESC LIMIT 1`,
      [id_mascota, id_plan, env.pagos.proveedor],
    );
    if (previo.rowCount > 0) return previo.rows[0]; // doble envío: se reutiliza el mismo pago pendiente
    // Pago ya en curso en la pasarela (con transacción) y aún vigente: tampoco se abre otro igual.
    const enCurso = await client.query(
      `SELECT 1 FROM pago p JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
        WHERE s.id_mascota = $1 AND s.id_plan = $2 AND p.estado = 'Pendiente' AND p.expira_en > now()
          AND p.id_transaccion IS NOT NULL LIMIT 1`,
      [id_mascota, id_plan],
    );
    if (enCurso.rowCount > 0) throw new AppError('PLAN_YA_ACTIVO', 409, 'Ya hay un pago en proceso para este plan y esta mascota');

    const sus = await client.query(
      `INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
       VALUES ($1, $2, CURRENT_DATE, CURRENT_DATE + ($3 || ' days')::interval, 'Pendiente')
       RETURNING id_suscripcion`,
      [id_mascota, id_plan, plan.vigencia_dias],
    );
    const r = await client.query(
      `INSERT INTO pago (id_suscripcion, valor, medio_pago, estado, referencia, proveedor, expira_en)
       VALUES ($1, $2, $3, 'Pendiente', $4, $5, now() + ($6 || ' minutes')::interval)
       RETURNING id_pago, referencia, proveedor, valor, medio_pago, estado, estado_pasarela, id_transaccion,
                 fecha_pago, fecha_actualizacion, expira_en, id_suscripcion`,
      [sus.rows[0].id_suscripcion, plan.precio, medio_pago, nuevaReferencia(), env.pagos.proveedor, env.pagos.wompi.expiraMin],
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
      `SELECT p.id_pago, p.valor, p.estado, p.estado_pasarela, p.id_transaccion, p.id_suscripcion, p.proveedor
         FROM pago p WHERE p.referencia = $1 FOR UPDATE`, [ev.referencia]);
    if (r.rowCount === 0) { await reg('desconocido'); return 'desconocido'; }
    const pago = r.rows[0];
    if (pago.proveedor !== proveedor) { await reg('proveedor_distinto'); return 'desconocido'; }
    if (ev.monto_centavos !== undefined && (ev.monto_centavos !== centavos(pago.valor) || (ev.moneda && ev.moneda !== 'COP'))) {
      await reg('monto_invalido');
      console.warn(`[pagos] monto/moneda no coincide en ${ev.referencia}`);
      return 'monto_invalido';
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
    if (ev.estado === 'Aprobado') {
      // Cambio de plan: serializa por mascota y cierra el plan anterior en la misma transacción.
      const m = await client.query('SELECT id_mascota FROM suscripcion WHERE id_suscripcion = $1', [pago.id_suscripcion]);
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`plan-mascota:${m.rows[0].id_mascota}`]);
      await client.query(
        `UPDATE suscripcion SET estado = CASE WHEN fecha_fin < CURRENT_DATE THEN 'Vencida' ELSE 'Cancelada' END
          WHERE id_mascota = $1 AND estado = 'Activa' AND id_suscripcion <> $2`,
        [m.rows[0].id_mascota, pago.id_suscripcion]);
      await client.query(
        `UPDATE suscripcion s SET estado = 'Activa', fecha_inicio = CURRENT_DATE,
                fecha_fin = CURRENT_DATE + (pl.vigencia_dias || ' days')::interval
           FROM plan pl WHERE pl.id_plan = s.id_plan AND s.id_suscripcion = $1 AND s.estado IN ('Pendiente','Cancelada')`,
        [pago.id_suscripcion]);
    } else if (ev.estado === 'Rechazado') {
      await client.query(`UPDATE suscripcion SET estado = 'Cancelada' WHERE id_suscripcion = $1 AND estado = 'Pendiente'`, [pago.id_suscripcion]);
    }
    await reg('aplicado');
    return 'aplicado';
  });
}

/** Webhook de Wompi: la firma se valida en el adaptador; devuelve el resultado para el log. */
export async function procesarWebhookWompi(body, headers) {
  const ev = wompi.leerEvento(body, headers);
  if (ev.ignorar) return 'ignorado';
  return aplicarResultado(ev, 'wompi');
}

/** Vence los pagos pendientes sin transacción cuyo enlace caducó. */
async function vencerCaducados(idUsuario) {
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

const SELECT_VISTA = `SELECT ${COLS_PAGO}, pl.nombre AS plan, m.nombre AS mascota, s.estado AS estado_suscripcion, s.id_plan, s.id_mascota,
         s.fecha_inicio, s.fecha_fin
    FROM pago p JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
    JOIN mascota m ON m.id_mascota = s.id_mascota JOIN plan pl ON pl.id_plan = s.id_plan`;

export async function listar(idUsuario) {
  await vencerCaducados(idUsuario);
  const r = await query(`${SELECT_VISTA} WHERE m.id_usuario = $1 ORDER BY p.id_pago DESC LIMIT 100`, [idUsuario]);
  return r.rows;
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
  if (pago.estado === 'Pendiente' && idTransaccion && pago.proveedor === 'wompi' && env.pagos.proveedor === 'wompi') {
    try {
      const tx = await wompi.consultarTransaccion(idTransaccion);
      if (tx && tx.referencia === referencia) { await aplicarResultado(tx, 'wompi'); r = await cargar(); }
    } catch (err) { console.warn('[pagos] consulta a la pasarela falló:', err.message); }
  }
  return r.rows[0];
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
