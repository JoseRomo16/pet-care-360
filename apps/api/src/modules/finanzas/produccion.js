// Producción de los profesionales (Finanzas PR 2, spec features/10-finanzas.md §Producción). UNA sola regla, aquí:
// cuánto vale una visita hecha y cuánto le toca al profesional. La llaman, siempre DENTRO de la transacción que cierra la cita,
// `cambiarEstado` y `corregirNoAtendida`; el script `finanzas:rellenar` la usa para las visitas anteriores.
//
//  · Qué produce: `Realizada` y `No atendida` con motivo «Cliente ausente» sin excepción (el profesional hizo el viaje y el cliente
//    no recupera dinero ni uso). «Profesional no asistió», canceladas y excepciones: $0, no hay fila.
//  · Cuánto vale (origen): `individual` = lo pagado por esa cita; `plan` = prorrateo congelado al comprar (suscripcion_valor);
//    `sin_cobro` = sin pago asociado → $0 y alerta.
//  · El valor y el porcentaje se CONGELAN al registrar. Sin porcentaje, el monto queda NULL («sin definir», nunca $0).
//  · Ya liquidada (pagada al profesional) no se toca: corregirla exige ajustarla por fuera → 409.
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { withTransaction, query } from '../../config/db.js';

/** ¿Esta cita produce y de qué tipo? (null = no produce). */
export function tipoDeProduccion(cita) {
  if (cita.estado === 'Realizada') return 'realizada';
  if (cita.estado === 'No atendida' && cita.motivo_no_atendida === 'Cliente ausente' && !cita.excepcion_devolucion) return 'ausencia';
  return null;
}

// Suma de lista de un plan: Σ(precio_base × cantidad) de sus servicios. El valor pagado se reparte en proporción al precio de lista.
const SQL_VALOR_UNITARIO_DEL_PLAN = `
  SELECT ps.id_servicio, ps.cantidad_incluida AS cantidad, s.precio_base AS valor_lista,
         round($3::numeric * s.precio_base / t.suma, 2) AS valor_unitario
    FROM plan_servicio ps
    JOIN servicio s ON s.id_servicio = ps.id_servicio
    CROSS JOIN (SELECT sum(s2.precio_base * ps2.cantidad_incluida) AS suma
                  FROM plan_servicio ps2 JOIN servicio s2 ON s2.id_servicio = ps2.id_servicio
                 WHERE ps2.id_plan = $2) t
   WHERE ps.id_plan = $2 AND t.suma > 0`;

/**
 * Al COMPRAR un plan: congela el valor de cada servicio (editar luego el plan reescribe plan_servicio y no debe cambiar lo ya
 * vendido). Misma transacción que crea la suscripción. Si la suma de lista es 0, no inserta filas.
 */
export async function congelarValorDePlan(client, idSuscripcion, idPlan, valorPagado) {
  await client.query(
    `INSERT INTO suscripcion_valor (id_suscripcion, id_servicio, cantidad, valor_lista, valor_unitario)
     SELECT $1::int, v.id_servicio, v.cantidad, v.valor_lista, v.valor_unitario FROM (${SQL_VALOR_UNITARIO_DEL_PLAN}) v
     ON CONFLICT (id_suscripcion, id_servicio) DO NOTHING`,
    [idSuscripcion, idPlan, valorPagado],
  );
}

/** Valor de una visita según su origen. Devuelve { origen, valor_lista, valor_producido, es_prueba }. */
export async function valorDeVisita(client, cita) {
  const sinCobro = (valorLista = 0) => ({ origen: 'sin_cobro', valor_lista: valorLista, valor_producido: 0, es_prueba: env.pagos.modoPrueba });

  if (cita.id_suscripcion != null) {
    const pago = (await client.query(
      `SELECT p.valor, p.es_prueba, su.id_plan FROM pago p JOIN suscripcion su ON su.id_suscripcion = p.id_suscripcion
        WHERE p.id_suscripcion = $1 AND p.estado IN ('Aprobado','Reembolsado') ORDER BY p.id_pago LIMIT 1`, [cita.id_suscripcion])).rows[0];
    if (!pago) return sinCobro();
    const congelado = (await client.query(
      'SELECT valor_lista, valor_unitario FROM suscripcion_valor WHERE id_suscripcion = $1 AND id_servicio = $2',
      [cita.id_suscripcion, cita.id_servicio])).rows[0];
    if (congelado) return { origen: 'plan', valor_lista: congelado.valor_lista, valor_producido: congelado.valor_unitario, es_prueba: pago.es_prueba };
    // Compras anteriores a esta migración (sin valores congelados): se calcula con el plan ACTUAL. Si ya se congeló algo para esta
    // compra y este servicio no estaba, no hay valor que inventar.
    const hayCongelados = (await client.query('SELECT 1 FROM suscripcion_valor WHERE id_suscripcion = $1 LIMIT 1', [cita.id_suscripcion])).rowCount > 0;
    if (hayCongelados) return sinCobro();
    const actual = (await client.query(
      `SELECT v.valor_lista, v.valor_unitario FROM (${SQL_VALOR_UNITARIO_DEL_PLAN}) v WHERE v.id_servicio = $1`,
      [cita.id_servicio, pago.id_plan, pago.valor])).rows[0];
    return actual
      ? { origen: 'plan', valor_lista: actual.valor_lista, valor_producido: actual.valor_unitario, es_prueba: pago.es_prueba }
      : sinCobro();
  }

  const individual = (await client.query(
    `SELECT p.valor, p.es_prueba, s.precio_base FROM pago p JOIN servicio s ON s.id_servicio = $2
      WHERE p.id_cita = $1 AND p.estado = 'Aprobado' ORDER BY p.id_pago LIMIT 1`, [cita.id_cita, cita.id_servicio])).rows[0];
  if (individual) return { origen: 'individual', valor_lista: individual.precio_base, valor_producido: individual.valor, es_prueba: individual.es_prueba };
  const precio = (await client.query('SELECT precio_base FROM servicio WHERE id_servicio = $1', [cita.id_servicio])).rows[0]?.precio_base ?? 0;
  return sinCobro(precio);
}

/**
 * Deja la producción de la cita como debe estar AHORA (idempotente; llamar con la cita ya bloqueada, en su transacción):
 *  · produce y no tiene fila → la crea con el valor y el porcentaje de este momento (ON CONFLICT DO NOTHING: dos cierres
 *    simultáneos no duplican);
 *  · produce y ya tiene fila → no se toca (congelada);
 *  · ya no produce (excepción, motivo corregido a «Profesional no asistió») → borra la fila ($0), salvo que ya se haya
 *    liquidado: entonces 409 y la transacción completa se revierte.
 * Devuelve la fila de producción o null.
 */
export async function registrarProduccion(client, idCita) {
  const cita = (await client.query(
    `SELECT id_cita, id_personal, id_servicio, id_suscripcion, estado, motivo_no_atendida, excepcion_devolucion
       FROM cita WHERE id_cita = $1 FOR UPDATE`, [idCita])).rows[0];
  if (!cita) return null;
  const tipo = tipoDeProduccion(cita);
  const previa = (await client.query('SELECT id_cita, id_liquidacion FROM produccion WHERE id_cita = $1 FOR UPDATE', [idCita])).rows[0];

  if (!tipo) {
    if (!previa) return null;
    if (previa.id_liquidacion != null) {
      throw new AppError('PRODUCCION_LIQUIDADA', 409,
        'Esta visita ya se incluyó en un pago registrado al profesional: ese pago debe ajustarse por fuera de la app antes de cambiarla');
    }
    await client.query('DELETE FROM produccion WHERE id_cita = $1', [idCita]);
    return null;
  }
  if (previa) return previa;

  const v = await valorDeVisita(client, cita);
  const pct = (await client.query('SELECT porcentaje_pago FROM personal WHERE id_personal = $1', [cita.id_personal])).rows[0]?.porcentaje_pago ?? null;
  const r = await client.query(
    `INSERT INTO produccion (id_cita, id_personal, id_servicio, fecha, tipo, origen, valor_lista, valor_producido,
                             porcentaje, monto_profesional, es_prueba)
     SELECT c.id_cita, c.id_personal, c.id_servicio, c.fecha, $2::text, $3::text, $4::numeric, $5::numeric, $6::numeric,
            CASE WHEN $6::numeric IS NULL THEN NULL ELSE round($5::numeric * $6::numeric / 100) END, $7::boolean
       FROM cita c WHERE c.id_cita = $1
     ON CONFLICT (id_cita) DO NOTHING
     RETURNING id_cita, id_liquidacion`,
    [idCita, tipo, v.origen, v.valor_lista, v.valor_producido, pct, v.es_prueba],
  );
  return r.rows[0] ?? null;
}

/**
 * Al definir (o cambiar de «sin definir» a un valor) el porcentaje de un profesional: completa SOLO las visitas suyas que lo
 * tienen en NULL y que aún no se pagaron. Las que ya tienen monto quedan como se congelaron. Devuelve cuántas completó.
 */
export async function completarMontos(client, idPersonal, porcentaje) {
  const r = await client.query(
    `UPDATE produccion SET porcentaje = $2::numeric, monto_profesional = round(valor_producido * $2::numeric / 100)
      WHERE id_personal = $1 AND monto_profesional IS NULL AND id_liquidacion IS NULL`, [idPersonal, porcentaje]);
  return r.rowCount;
}

/**
 * Visitas ya hechas (Realizada, o Cliente ausente sin excepción) que no tienen fila de producción. Sin `aplicar` solo las cuenta
 * (simulacro). Con `aplicar` crea cada una en su propia transacción con la MISMA regla de arriba. Idempotente.
 * Aviso: las compras de plan anteriores a la migración no tienen valores congelados: se valoran con los precios y el plan ACTUALES.
 */
export async function rellenar({ aplicar = false } = {}) {
  const faltan = (await query(
    `SELECT c.id_cita FROM cita c
      WHERE (c.estado = 'Realizada' OR (c.estado = 'No atendida' AND c.motivo_no_atendida = 'Cliente ausente' AND NOT c.excepcion_devolucion))
        AND NOT EXISTS (SELECT 1 FROM produccion x WHERE x.id_cita = c.id_cita)
      ORDER BY c.id_cita`)).rows.map((r) => r.id_cita);
  const resultado = { pendientes: faltan.length, creadas: 0, por_origen: { individual: 0, plan: 0, sin_cobro: 0 }, sin_porcentaje: 0 };
  if (!aplicar) return resultado;
  for (const id of faltan) {
    await withTransaction(async (client) => {
      const fila = await registrarProduccion(client, id);
      if (!fila) return;
      const d = (await client.query('SELECT origen, monto_profesional FROM produccion WHERE id_cita = $1', [id])).rows[0];
      resultado.creadas += 1;
      resultado.por_origen[d.origen] += 1;
      if (d.monto_profesional == null) resultado.sin_porcentaje += 1;
    });
  }
  return resultado;
}
