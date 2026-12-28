import { query } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ahoraNegocio, diasEntre } from '../../utils/tiempo.js';
import { estadoEfectivo, vigenciaRestanteDias } from '../suscripciones/uso.js';
import { usosPorSuscripcion } from '../suscripciones/suscripciones.service.js';
import { aCsv, celdaNumero, celdaTexto } from './csv.js';

// Finanzas (spec features/10-finanzas.md). Medida «cobrado»: dinero que entró, por fecha de pago, en America/Bogota.
// Solo cuenta lo del modo activo (pagos de prueba o reales): ver env.pagos.modoPrueba y la migración 019.
const DIA_PAGO = `((p.fecha_pago AT TIME ZONE 'America/Bogota')::date)`;
const DIA_DEVOLUCION = `((d.fecha_proceso AT TIME ZONE 'America/Bogota')::date)`;
const ESTADOS_INGRESO = ['Aprobado', 'Reembolsado'];
const ESTADOS_POR_DEVOLVER = ['Solicitada', 'Fallida', 'Pendiente manual'];
const MAX_DIAS = 366;
const MAX_FILAS_CSV = 10000;

const num = (v) => Number(v ?? 0);
/** Resta de dinero sin los restos de la coma flotante (los montos tienen 2 decimales). */
const neto = (bruto, devoluciones) => Math.round((bruto - devoluciones) * 100) / 100;
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Periodo pedido (inclusivo) o, por defecto, del día 1 del mes en curso a hoy. Máximo 366 días. */
export function resolverPeriodo({ desde, hasta } = {}) {
  const hoy = ahoraNegocio().fecha;
  const h = hasta ?? hoy;
  const d = desde ?? (hasta ? `${h.slice(0, 8)}01` : `${hoy.slice(0, 8)}01`);
  if (d > h) throw AppError.validation('La fecha «desde» no puede ser posterior a «hasta»');
  if (diasEntre(d, h) + 1 > MAX_DIAS) throw AppError.validation(`El periodo no puede pasar de ${MAX_DIAS} días`);
  return { desde: d, hasta: h };
}

async function totales(desde, hasta) {
  const modo = env.pagos.modoPrueba;
  const [ing, dev, pend] = await Promise.all([
    query(
      `SELECT COALESCE(SUM(p.valor), 0) AS bruto, count(*)::int AS cantidad_pagos,
              COALESCE(SUM(p.valor) FILTER (WHERE p.id_suscripcion IS NOT NULL), 0) AS planes,
              COALESCE(SUM(p.valor) FILTER (WHERE p.id_cita IS NOT NULL), 0) AS citas
         FROM pago p WHERE p.es_prueba = $1 AND p.estado = ANY($2) AND ${DIA_PAGO} BETWEEN $3 AND $4`,
      [modo, ESTADOS_INGRESO, desde, hasta]),
    query(
      `SELECT COALESCE(SUM(d.monto), 0) AS devoluciones
         FROM devolucion d JOIN pago p ON p.id_pago = d.id_pago
        WHERE d.estado = 'Procesada' AND p.es_prueba = $1 AND ${DIA_DEVOLUCION} BETWEEN $2 AND $3`,
      [modo, desde, hasta]),
    query(
      `SELECT COALESCE(SUM(d.monto), 0) AS por_devolver
         FROM devolucion d JOIN pago p ON p.id_pago = d.id_pago
        WHERE d.estado = ANY($1) AND p.es_prueba = $2`,
      [ESTADOS_POR_DEVOLVER, modo]),
  ]);
  const bruto = num(ing.rows[0].bruto);
  const devoluciones = num(dev.rows[0].devoluciones);
  return {
    totales: { bruto, devoluciones, neto: neto(bruto, devoluciones), cantidad_pagos: ing.rows[0].cantidad_pagos, por_devolver: num(pend.rows[0].por_devolver) },
    por_origen: { plan: num(ing.rows[0].planes), cita: num(ing.rows[0].citas) },
  };
}

async function serie(desde, hasta) {
  const modo = env.pagos.modoPrueba;
  const porMes = diasEntre(desde, hasta) + 1 > 92;
  const unidad = porMes ? 'month' : 'day';
  const dia = (expr) => (porMes ? `date_trunc('month', ${expr})::date` : expr);
  const r = await query(
    `WITH puntos AS (
       SELECT g::date AS fecha FROM generate_series(${porMes ? `date_trunc('month', $2::date)` : '$2::date'}, $3::date, interval '1 ${unidad}') g),
     b AS (SELECT ${dia(DIA_PAGO)} AS fecha, SUM(p.valor) AS bruto FROM pago p
            WHERE p.es_prueba = $1 AND p.estado = ANY($4) AND ${DIA_PAGO} BETWEEN $2 AND $3 GROUP BY 1),
     v AS (SELECT ${dia(DIA_DEVOLUCION)} AS fecha, SUM(d.monto) AS devoluciones FROM devolucion d JOIN pago p ON p.id_pago = d.id_pago
            WHERE d.estado = 'Procesada' AND p.es_prueba = $1 AND ${DIA_DEVOLUCION} BETWEEN $2 AND $3 GROUP BY 1)
     SELECT puntos.fecha::text AS fecha, COALESCE(b.bruto, 0) AS bruto, COALESCE(v.devoluciones, 0) AS devoluciones
       FROM puntos LEFT JOIN b ON b.fecha = puntos.fecha LEFT JOIN v ON v.fecha = puntos.fecha ORDER BY puntos.fecha`,
    [modo, desde, hasta, ESTADOS_INGRESO]);
  return {
    granularidad: porMes ? 'mes' : 'dia',
    puntos: r.rows.map((x) => ({ fecha: x.fecha, bruto: num(x.bruto), devoluciones: num(x.devoluciones), neto: neto(num(x.bruto), num(x.devoluciones)) })),
  };
}

/** Resumen del periodo, el periodo anterior de igual duración, la serie y los desgloses. */
export async function resumen(filtros) {
  const { desde, hasta } = resolverPeriodo(filtros);
  const dias = diasEntre(desde, hasta) + 1;
  const hastaPrev = sumarDias(desde, -1);
  const desdePrev = sumarDias(hastaPrev, -(dias - 1));
  const [actual, previo, s, medios] = await Promise.all([
    totales(desde, hasta),
    totales(desdePrev, hastaPrev),
    serie(desde, hasta),
    query(
      `SELECT p.medio_pago, COALESCE(SUM(p.valor), 0) AS bruto FROM pago p
        WHERE p.es_prueba = $1 AND p.estado = ANY($2) AND ${DIA_PAGO} BETWEEN $3 AND $4
        GROUP BY p.medio_pago ORDER BY SUM(p.valor) DESC, p.medio_pago`,
      [env.pagos.modoPrueba, ESTADOS_INGRESO, desde, hasta]),
  ]);
  return {
    desde, hasta, modo_prueba: env.pagos.modoPrueba,
    totales: actual.totales,
    desglose: { por_origen: actual.por_origen, por_medio: medios.rows.map((m) => ({ medio_pago: m.medio_pago, bruto: num(m.bruto) })) },
    anterior: { desde: desdePrev, hasta: hastaPrev, ...previo.totales },
    granularidad: s.granularidad,
    serie: s.puntos,
  };
}

// ── Movimientos ────────────────────────────────────────────────────────────────────────────────
const ORIGEN = `CASE WHEN p.id_suscripcion IS NOT NULL THEN 'plan' ELSE 'cita' END`;
const JOINS_PAGO = `
  LEFT JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
  LEFT JOIN plan pl ON pl.id_plan = s.id_plan
  LEFT JOIN cita c ON c.id_cita = p.id_cita
  LEFT JOIN servicio sv ON sv.id_servicio = c.id_servicio
  LEFT JOIN mascota m ON m.id_mascota = COALESCE(s.id_mascota, c.id_mascota)
  LEFT JOIN usuario u ON u.id_usuario = m.id_usuario`;
const CAMPOS_COMUNES = `${ORIGEN} AS origen, COALESCE(pl.nombre, sv.nombre, '') AS concepto,
  COALESCE(u.nombres || ' ' || u.apellidos, '') AS cliente, COALESCE(m.nombre, '') AS mascota, p.medio_pago,
  COALESCE(p.referencia, '') AS referencia, p.id_pago`;

/** SQL (UNION de pagos y devoluciones procesadas) y parámetros según los filtros. Los valores nunca van en el texto. */
function construirMovimientos(f, { desde, hasta }) {
  const params = [env.pagos.modoPrueba, desde, hasta];
  const ph = (valor) => { params.push(valor); return `$${params.length}`; };
  const partes = [];

  if (!f.tipo || f.tipo === 'pago') {
    const estados = f.estado ? [f.estado].filter((e) => ['Aprobado', 'Reembolsado', 'Pendiente', 'Rechazado'].includes(e)) : ESTADOS_INGRESO;
    if (estados.length > 0) {
      // Pendiente/Rechazado no tienen fecha de pago: se ubican por su última actualización y nunca suman al neto.
      const fecha = `CASE WHEN p.estado IN ('Pendiente','Rechazado') THEN p.fecha_actualizacion ELSE p.fecha_pago END`;
      const cond = [`p.es_prueba = $1`, `p.estado = ANY(${ph(estados)})`, `((${fecha}) AT TIME ZONE 'America/Bogota')::date BETWEEN $2 AND $3`];
      if (f.origen) cond.push(`(${ORIGEN}) = ${ph(f.origen)}`);
      if (f.medio_pago) cond.push(`p.medio_pago = ${ph(f.medio_pago)}`);
      partes.push(`SELECT 'pago'::text AS tipo, p.id_pago AS id, (${fecha}) AS fecha, ${CAMPOS_COMUNES}, p.estado, p.valor AS monto
                     FROM pago p ${JOINS_PAGO} WHERE ${cond.join(' AND ')}`);
    }
  }
  if ((!f.tipo || f.tipo === 'devolucion') && (!f.estado || f.estado === 'Procesada')) {
    const cond = [`d.estado = 'Procesada'`, `p.es_prueba = $1`, `${DIA_DEVOLUCION} BETWEEN $2 AND $3`];
    if (f.origen) cond.push(`(${ORIGEN}) = ${ph(f.origen)}`);
    if (f.medio_pago) cond.push(`p.medio_pago = ${ph(f.medio_pago)}`);
    partes.push(`SELECT 'devolucion'::text AS tipo, d.id_devolucion AS id, d.fecha_proceso AS fecha, ${CAMPOS_COMUNES}, d.estado, -d.monto AS monto
                   FROM devolucion d JOIN pago p ON p.id_pago = d.id_pago ${JOINS_PAGO} WHERE ${cond.join(' AND ')}`);
  }
  return { union: partes.join(' UNION ALL '), params, vacio: partes.length === 0 };
}

const filaMovimiento = (x) => ({
  fecha: new Date(x.fecha).toISOString(), tipo: x.tipo, origen: x.origen, concepto: x.concepto, cliente: x.cliente, mascota: x.mascota,
  medio_pago: x.medio_pago, estado: x.estado, referencia: x.referencia, monto: num(x.monto), id_pago: x.id_pago,
});

const ORDEN = 'ORDER BY fecha DESC, tipo DESC, id DESC';

export async function movimientos(filtros) {
  const periodo = resolverPeriodo(filtros);
  const { page, limit } = filtros;
  const { union, params, vacio } = construirMovimientos(filtros, periodo);
  const base = { desde: periodo.desde, hasta: periodo.hasta, modo_prueba: env.pagos.modoPrueba };
  if (vacio) return { ...base, data: [], meta: { page, limit, total: 0 } };
  const [total, filas] = await Promise.all([
    query(`SELECT count(*)::int AS n FROM (${union}) t`, params),
    query(`SELECT * FROM (${union}) t ${ORDEN} LIMIT ${Number(limit)} OFFSET ${(Number(page) - 1) * Number(limit)}`, params),
  ]);
  return { ...base, data: filas.rows.map(filaMovimiento), meta: { page, limit, total: total.rows[0].n } };
}

/** CSV de los movimientos del periodo (sin paginar). Más de 10.000 filas → 422: se pide acotar el rango. */
export async function movimientosCsv(filtros) {
  const periodo = resolverPeriodo(filtros);
  const { union, params, vacio } = construirMovimientos(filtros, periodo);
  const filas = vacio ? [] : (await query(
    `SELECT *, to_char(fecha AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD HH24:MI') AS fecha_local
       FROM (${union}) t ${ORDEN} LIMIT ${MAX_FILAS_CSV + 1}`, params)).rows;
  if (filas.length > MAX_FILAS_CSV) {
    throw AppError.negocio('RANGO_DEMASIADO_GRANDE', `Hay más de ${MAX_FILAS_CSV} movimientos en ese rango: acota las fechas para descargarlos`);
  }
  const csv = aCsv(
    ['Fecha', 'Tipo', 'Origen', 'Concepto', 'Cliente', 'Mascota', 'Medio de pago', 'Estado', 'Referencia', 'Monto'],
    filas.map((x) => [x.fecha_local, x.tipo, x.origen, x.concepto, x.cliente, x.mascota, x.medio_pago, x.estado, x.referencia]
      .map(celdaTexto).concat(celdaNumero(x.monto))),
  );
  return { csv, nombre: `movimientos_${periodo.desde}_${periodo.hasta}.csv` };
}

// ── Planes vendidos ────────────────────────────────────────────────────────────────────────────
/** Una fila por compra con pago aprobado, con su estado EFECTIVO y sus usos (la misma regla que «Mis planes»). */
export async function planesVendidos(filtros) {
  const hoy = ahoraNegocio().fecha;
  const compras = (await query(
    `SELECT s.id_suscripcion, s.id_plan, pl.nombre AS plan, s.fecha_inicio::text AS fecha_inicio, s.fecha_fin::text AS fecha_fin, s.estado,
            m.nombre AS mascota, u.nombres || ' ' || u.apellidos AS cliente, pg.valor, pg.fecha_pago
       FROM suscripcion s
       JOIN plan pl ON pl.id_plan = s.id_plan
       JOIN mascota m ON m.id_mascota = s.id_mascota
       JOIN usuario u ON u.id_usuario = m.id_usuario
       JOIN LATERAL (SELECT p.valor, p.fecha_pago FROM pago p
                      WHERE p.id_suscripcion = s.id_suscripcion AND p.estado = 'Aprobado' AND p.es_prueba = $1
                      ORDER BY p.fecha_pago DESC LIMIT 1) pg ON TRUE
      ORDER BY pg.fecha_pago DESC, s.id_suscripcion DESC`,
    [env.pagos.modoPrueba])).rows;
  const usos = await usosPorSuscripcion(compras.map((c) => c.id_suscripcion));

  const todas = compras.map((c) => {
    const u = usos.get(c.id_suscripcion);
    const incluidos = u.reduce((a, x) => a + x.incluidos, 0);
    const restantes = u.reduce((a, x) => a + x.restantes, 0);
    return {
      id_suscripcion: c.id_suscripcion, id_plan: c.id_plan, plan: c.plan, cliente: c.cliente, mascota: c.mascota,
      valor_pagado: num(c.valor), fecha_pago: new Date(c.fecha_pago).toISOString(),
      fecha_inicio: c.fecha_inicio, fecha_fin: c.fecha_fin,
      estado_efectivo: estadoEfectivo(c, u, hoy), vigencia_restante_dias: vigenciaRestanteDias(c.fecha_fin, hoy),
      usos_incluidos: incluidos, usos_usados: incluidos - restantes, usos_restantes: restantes,
    };
  });

  // Se filtra por estado efectivo ANTES de paginar: así `meta.total` es exacto.
  const filtradas = todas.filter((f) => (!filtros.id_plan || f.id_plan === filtros.id_plan)
    && (!filtros.estado || f.estado_efectivo === filtros.estado)
    && (filtros.vence_en_dias === undefined || (f.estado_efectivo === 'Vigente' && f.vigencia_restante_dias <= filtros.vence_en_dias)));
  const { page, limit } = filtros;

  const porPlan = new Map();
  for (const f of todas) {
    const x = porPlan.get(f.id_plan) ?? { id_plan: f.id_plan, plan: f.plan, cantidad: 0, ingresos: 0 };
    x.cantidad += 1; x.ingresos += f.valor_pagado;
    porPlan.set(f.id_plan, x);
  }
  return {
    modo_prueba: env.pagos.modoPrueba,
    data: filtradas.slice((page - 1) * limit, page * limit),
    meta: { page, limit, total: filtradas.length },
    por_plan: [...porPlan.values()].sort((a, b) => b.ingresos - a.ingresos || a.plan.localeCompare(b.plan)),
  };
}
