import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio } from '../../utils/tiempo.js';
import { SQL_TIENE_USOS } from '../suscripciones/uso.js';
import { resolverPeriodo } from './periodo.js';

// Finanzas · profesionales (spec features/10-finanzas.md §Profesionales): cuánto produjo cada uno, cuánto se le debe y los pagos
// registrados. La app REGISTRA que se le pagó; no mueve dinero. Solo cuenta lo del modo activo (produccion.es_prueba).
// Los datos de cita (conteos) y de produccion (montos) se agregan POR SEPARADO antes de unirse: un JOIN directo duplicaría montos.
const num = (v) => Number(v ?? 0);
const dinero = (v) => Math.round(num(v) * 100) / 100;
const centavos = (v) => Math.round(num(v) * 100);
const nombreDe = (p) => `${p.nombres} ${p.apellidos}`;

/**
 * `ganado`/`monto` es null («sin definir») cuando TODAS las visitas contadas están sin monto, o cuando no hay ninguna y la persona no tiene
 * porcentaje: nunca se muestra $0 donde en realidad no se puede calcular.
 */
const montoOSinDefinir = (suma, visitas, sinMonto, sinPorcentaje) => ((visitas > 0 ? sinMonto === visitas : sinPorcentaje) ? null : dinero(suma));

async function conteosDeCitas(desde, hasta, idPersonal = null) {
  const r = await query(
    `SELECT c.id_personal,
            count(*) FILTER (WHERE c.estado = 'Realizada')::int AS realizadas,
            count(*) FILTER (WHERE c.estado = 'Cancelada')::int AS canceladas,
            count(*) FILTER (WHERE c.estado = 'No atendida' AND c.motivo_no_atendida = 'Cliente ausente')::int AS clientes_ausentes,
            count(*) FILTER (WHERE c.estado = 'No atendida' AND c.motivo_no_atendida = 'Profesional no asistió')::int AS inasistencias_profesional
       FROM cita c WHERE c.fecha BETWEEN $1 AND $2 AND ($3::int IS NULL OR c.id_personal = $3) GROUP BY c.id_personal`,
    [desde, hasta, idPersonal]);
  return new Map(r.rows.map((x) => [x.id_personal, x]));
}

async function produccionDelPeriodo(desde, hasta, idPersonal = null) {
  const r = await query(
    `SELECT id_personal, count(*)::int AS visitas, COALESCE(SUM(valor_producido), 0) AS producido,
            COALESCE(SUM(monto_profesional), 0) AS ganado,
            count(*) FILTER (WHERE monto_profesional IS NULL)::int AS visitas_sin_monto,
            count(*) FILTER (WHERE origen = 'sin_cobro')::int AS visitas_sin_cobro,
            count(*) FILTER (WHERE id_liquidacion IS NULL)::int AS pendientes,
            COALESCE(SUM(monto_profesional) FILTER (WHERE id_liquidacion IS NULL), 0) AS pendiente_monto,
            count(*) FILTER (WHERE id_liquidacion IS NULL AND monto_profesional IS NULL)::int AS pendientes_sin_monto
       FROM produccion WHERE es_prueba = $1 AND fecha BETWEEN $2 AND $3 AND ($4::int IS NULL OR id_personal = $4) GROUP BY id_personal`,
    [env.pagos.modoPrueba, desde, hasta, idPersonal]);
  return new Map(r.rows.map((x) => [x.id_personal, x]));
}

/** Saldo por pagar: NO depende del periodo (todo lo producido y aún sin liquidar). */
async function saldos(idPersonal = null) {
  const r = await query(
    `SELECT id_personal, count(*)::int AS visitas, COALESCE(SUM(monto_profesional), 0) AS monto,
            count(*) FILTER (WHERE monto_profesional IS NULL)::int AS sin_definir
       FROM produccion WHERE es_prueba = $1 AND id_liquidacion IS NULL AND ($2::int IS NULL OR id_personal = $2) GROUP BY id_personal`,
    [env.pagos.modoPrueba, idPersonal]);
  return new Map(r.rows.map((x) => [x.id_personal, x]));
}

async function calificaciones(desde, hasta, idPersonal = null) {
  const r = await query(
    `SELECT c.id_personal, round(avg(k.puntaje)::numeric, 1)::float AS promedio, count(*)::int AS cantidad
       FROM calificacion k JOIN cita c ON c.id_cita = k.id_cita
      WHERE c.fecha BETWEEN $1 AND $2 AND ($3::int IS NULL OR c.id_personal = $3) GROUP BY c.id_personal`,
    [desde, hasta, idPersonal]);
  return new Map(r.rows.map((x) => [x.id_personal, x]));
}

function armarFila(p, citas, prod, saldo, calif) {
  const c = citas.get(p.id_personal) ?? {};
  const x = prod.get(p.id_personal) ?? {};
  const s = saldo.get(p.id_personal) ?? {};
  const k = calif.get(p.id_personal);
  const sinPorcentaje = p.porcentaje_pago == null;
  return {
    id_personal: p.id_personal, nombre: nombreDe(p), cargo: p.cargo, estado: p.estado,
    porcentaje: p.porcentaje_pago == null ? null : Number(p.porcentaje_pago),
    realizadas: c.realizadas ?? 0, canceladas: c.canceladas ?? 0,
    clientes_ausentes: c.clientes_ausentes ?? 0, inasistencias_profesional: c.inasistencias_profesional ?? 0,
    producido: dinero(x.producido), visitas_sin_cobro: x.visitas_sin_cobro ?? 0,
    ganado: montoOSinDefinir(x.ganado, x.visitas ?? 0, x.visitas_sin_monto ?? 0, sinPorcentaje), visitas_sin_monto: x.visitas_sin_monto ?? 0,
    calificacion: { promedio: k?.promedio ?? null, cantidad: k?.cantidad ?? 0 },
    saldo: { monto: montoOSinDefinir(s.monto, s.visitas ?? 0, s.sin_definir ?? 0, sinPorcentaje), visitas: s.visitas ?? 0, sin_definir: s.sin_definir ?? 0 },
    // Lo que «Registrar pago» pagaría hoy para este periodo: sus visitas del periodo que aún no se liquidaron.
    por_pagar_periodo: { monto: montoOSinDefinir(x.pendiente_monto, x.pendientes ?? 0, x.pendientes_sin_monto ?? 0, sinPorcentaje), visitas: x.pendientes ?? 0, sin_definir: x.pendientes_sin_monto ?? 0 },
  };
}

const COLS_PERSONAL = 'id_personal, nombres, apellidos, cargo, estado, porcentaje_pago';

/** Tabla comparativa del periodo + alertas. Incluye inactivos con actividad en el periodo o saldo por pagar. */
export async function tablaProfesionales(filtros) {
  const { desde, hasta } = resolverPeriodo(filtros);
  const [personal, citas, prod, saldo, calif, alertas] = await Promise.all([
    query(`SELECT ${COLS_PERSONAL} FROM personal ORDER BY nombres, apellidos, id_personal`),
    conteosDeCitas(desde, hasta), produccionDelPeriodo(desde, hasta), saldos(), calificaciones(desde, hasta), alertasDeProfesionales(),
  ]);
  const filas = personal.rows
    .map((p) => armarFila(p, citas, prod, saldo, calif))
    .filter((f) => f.estado === 'Disponible' || f.realizadas + f.canceladas + f.clientes_ausentes + f.inasistencias_profesional > 0
      || f.producido > 0 || f.saldo.visitas > 0);
  const suma = (campo) => dinero(filas.reduce((a, f) => a + num(f[campo]), 0));
  return {
    desde, hasta, modo_prueba: env.pagos.modoPrueba,
    profesionales: filas,
    totales: {
      realizadas: filas.reduce((a, f) => a + f.realizadas, 0), producido: suma('producido'), ganado: suma('ganado'), visitas_sin_monto: filas.reduce((a, f) => a + f.visitas_sin_monto, 0),
      saldo: dinero(filas.reduce((a, f) => a + num(f.saldo.monto), 0)),
    },
    alertas,
  };
}

/** Profesionales activos sin porcentaje y visitas realizadas sin cobro (de siempre, con enlace a cada cita desde la web). */
async function alertasDeProfesionales() {
  const [sinPorcentaje, sinCobro] = await Promise.all([
    query(`SELECT ${COLS_PERSONAL} FROM personal WHERE estado = 'Disponible' AND porcentaje_pago IS NULL ORDER BY nombres, apellidos`),
    query(
      `SELECT x.id_cita, x.fecha::text AS fecha, x.tipo, p.nombres || ' ' || p.apellidos AS profesional, s.nombre AS servicio,
              count(*) OVER ()::int AS total
         FROM produccion x JOIN personal p ON p.id_personal = x.id_personal JOIN servicio s ON s.id_servicio = x.id_servicio
        WHERE x.es_prueba = $1 AND x.origen = 'sin_cobro' ORDER BY x.fecha DESC, x.id_cita DESC LIMIT 50`,
      [env.pagos.modoPrueba]),
  ]);
  return {
    sin_porcentaje: sinPorcentaje.rows.map((p) => ({ id_personal: p.id_personal, nombre: nombreDe(p) })),
    sin_cobro: { total: sinCobro.rows[0]?.total ?? 0, visitas: sinCobro.rows.map(({ total: _t, ...v }) => v) },
  };
}

/** Detalle de un profesional: su fila de la tabla + sus visitas del periodo (con la producción de cada una). */
export async function detalleProfesional(idPersonal, filtros) {
  const { desde, hasta } = resolverPeriodo(filtros);
  const p = (await query(`SELECT ${COLS_PERSONAL} FROM personal WHERE id_personal = $1`, [idPersonal])).rows[0];
  if (!p) throw AppError.noEncontrado('Profesional no encontrado');
  const { page, limit } = filtros;
  const [citas, prod, saldo, calif, visitas] = await Promise.all([
    conteosDeCitas(desde, hasta, idPersonal), produccionDelPeriodo(desde, hasta, idPersonal), saldos(idPersonal), calificaciones(desde, hasta, idPersonal),
    query(
      `SELECT c.id_cita, c.fecha::text AS fecha, to_char(c.hora_inicio, 'HH24:MI') AS hora_inicio, c.estado, c.motivo_no_atendida,
              s.nombre AS servicio, m.nombre AS mascota, u.nombres || ' ' || u.apellidos AS cliente,
              x.tipo, x.origen, x.valor_producido, x.porcentaje, x.monto_profesional, x.id_liquidacion,
              count(*) OVER ()::int AS total
         FROM cita c
         JOIN servicio s ON s.id_servicio = c.id_servicio
         JOIN mascota m ON m.id_mascota = c.id_mascota
         JOIN usuario u ON u.id_usuario = m.id_usuario
         LEFT JOIN produccion x ON x.id_cita = c.id_cita AND x.es_prueba = $4
        WHERE c.id_personal = $1 AND c.fecha BETWEEN $2 AND $3 AND c.estado IN ('Realizada','Cancelada','No atendida')
        ORDER BY c.fecha DESC, c.hora_inicio DESC, c.id_cita DESC LIMIT $5 OFFSET $6`,
      [idPersonal, desde, hasta, env.pagos.modoPrueba, limit, (page - 1) * limit]),
  ]);
  return {
    desde, hasta, modo_prueba: env.pagos.modoPrueba,
    profesional: armarFila(p, citas, prod, saldo, calif),
    data: visitas.rows.map((v) => ({
      id_cita: v.id_cita, fecha: v.fecha, hora_inicio: v.hora_inicio, estado: v.estado, motivo: v.motivo_no_atendida,
      servicio: v.servicio, mascota: v.mascota, cliente: v.cliente,
      tipo: v.tipo, origen: v.origen,
      valor_producido: v.tipo ? dinero(v.valor_producido) : null,
      porcentaje: v.porcentaje == null ? null : Number(v.porcentaje),
      monto: v.tipo && v.monto_profesional != null ? dinero(v.monto_profesional) : null,   // null con tipo = «sin definir»
      liquidada: v.id_liquidacion != null, id_liquidacion: v.id_liquidacion,
    })),
    meta: { page, limit, total: visitas.rows[0]?.total ?? 0 },
  };
}

// ── Pagos registrados (liquidaciones) ───────────────────────────────────────────────────────────────

export async function listarLiquidaciones({ id_personal: idPersonal = null, page, limit }) {
  const r = await query(
    `SELECT l.id_liquidacion, l.id_personal, p.nombres || ' ' || p.apellidos AS profesional, l.desde::text AS desde, l.hasta::text AS hasta,
            l.total, l.medio_pago, l.nota, l.es_prueba, l.fecha_registro,
            COALESCE(u.nombres || ' ' || u.apellidos, '') AS registrada_por,
            (SELECT count(*)::int FROM produccion x WHERE x.id_liquidacion = l.id_liquidacion) AS visitas,
            count(*) OVER ()::int AS total_filas
       FROM liquidacion l JOIN personal p ON p.id_personal = l.id_personal LEFT JOIN usuario u ON u.id_usuario = l.id_registra
      WHERE l.es_prueba = $1 AND ($2::int IS NULL OR l.id_personal = $2)
      ORDER BY l.fecha_registro DESC, l.id_liquidacion DESC LIMIT $3 OFFSET $4`,
    [env.pagos.modoPrueba, idPersonal, limit, (page - 1) * limit]);
  return {
    modo_prueba: env.pagos.modoPrueba,
    data: r.rows.map(({ total_filas: _t, ...l }) => ({ ...l, total: num(l.total), fecha_registro: new Date(l.fecha_registro).toISOString() })),
    meta: { page, limit, total: r.rows[0]?.total_filas ?? 0 },
  };
}

/**
 * Registra el pago a un profesional por sus visitas SIN liquidar del rango. El total lo calcula el servidor bajo bloqueo de filas
 * (dos solicitudes simultáneas no pagan dos veces la misma visita) y debe coincidir con lo que la persona vio (`total_esperado`).
 * Las visitas `sin_cobro` valen $0 y no bloquean. 422 si no hay visitas o alguna no tiene monto (porcentaje sin definir).
 */
export async function registrarLiquidacion(user, { id_personal: idPersonal, desde, hasta, medio_pago: medio, nota, total_esperado: esperado }) {
  const rango = resolverPeriodo({ desde, hasta });
  return withTransaction(async (client) => {
    const p = (await client.query('SELECT id_personal FROM personal WHERE id_personal = $1', [idPersonal])).rows[0];
    if (!p) throw AppError.noEncontrado('Profesional no encontrado');
    const filas = (await client.query(
      `SELECT id_cita, monto_profesional FROM produccion
        WHERE id_personal = $1 AND es_prueba = $2 AND id_liquidacion IS NULL AND fecha BETWEEN $3 AND $4
        ORDER BY id_cita FOR UPDATE`,
      [idPersonal, env.pagos.modoPrueba, rango.desde, rango.hasta])).rows;
    if (filas.length === 0) throw AppError.negocio('SIN_VISITAS_POR_PAGAR', 'No hay visitas por pagar a esta persona en ese periodo');
    if (filas.some((f) => f.monto_profesional == null)) {
      throw AppError.negocio('PORCENTAJE_SIN_DEFINIR',
        'Hay visitas sin monto porque la persona no tiene porcentaje de pago. Defínelo en Personal y vuelve a intentarlo');
    }
    const total = filas.reduce((a, f) => a + centavos(f.monto_profesional), 0) / 100;
    if (centavos(total) !== centavos(esperado)) {
      throw new AppError('TOTAL_CAMBIO', 409, 'El total cambió mientras lo revisabas. Revísalo de nuevo antes de registrar el pago', { total_actual: total });
    }
    const l = (await client.query(
      `INSERT INTO liquidacion (id_personal, desde, hasta, total, medio_pago, nota, es_prueba, id_registra)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id_liquidacion, fecha_registro`,
      [idPersonal, rango.desde, rango.hasta, total, medio, nota ?? null, env.pagos.modoPrueba, user.id])).rows[0];
    await client.query('UPDATE produccion SET id_liquidacion = $1 WHERE id_cita = ANY($2)', [l.id_liquidacion, filas.map((f) => f.id_cita)]);
    return {
      id_liquidacion: l.id_liquidacion, id_personal: idPersonal, desde: rango.desde, hasta: rango.hasta, total, medio_pago: medio,
      nota: nota ?? null, visitas: filas.length, es_prueba: env.pagos.modoPrueba, fecha_registro: new Date(l.fecha_registro).toISOString(),
    };
  });
}

// ── Aporte al resumen de Finanzas ───────────────────────────────────────────────────────────────────

/**
 * `producido`: valor producido por las visitas del periodo (por fecha de la visita). `por_prestar`: de los planes vigentes hoy, lo
 * pagado menos lo ya producido de cada uno, sin bajar de 0 (dinero cobrado por un servicio que todavía no se presta).
 */
export async function aporteAlResumen(desde, hasta) {
  const hoy = ahoraNegocio().fecha;
  const [prod, prestar] = await Promise.all([
    query(`SELECT COALESCE(SUM(valor_producido), 0) AS producido FROM produccion WHERE es_prueba = $1 AND fecha BETWEEN $2 AND $3`,
      [env.pagos.modoPrueba, desde, hasta]),
    query(
      `SELECT COALESCE(SUM(GREATEST(pg.valor - COALESCE(pr.producido, 0), 0)), 0) AS por_prestar
         FROM suscripcion s
         JOIN LATERAL (SELECT p.valor FROM pago p WHERE p.id_suscripcion = s.id_suscripcion AND p.estado = 'Aprobado' AND p.es_prueba = $1
                        ORDER BY p.id_pago LIMIT 1) pg ON TRUE
         LEFT JOIN (SELECT c.id_suscripcion, SUM(x.valor_producido) AS producido
                      FROM produccion x JOIN cita c ON c.id_cita = x.id_cita WHERE c.id_suscripcion IS NOT NULL GROUP BY c.id_suscripcion) pr
                ON pr.id_suscripcion = s.id_suscripcion
        WHERE s.estado = 'Activa' AND s.fecha_fin >= $2::date AND ${SQL_TIENE_USOS}`,
      [env.pagos.modoPrueba, hoy]),
  ]);
  return { producido: dinero(prod.rows[0].producido), por_prestar: dinero(prestar.rows[0].por_prestar) };
}
