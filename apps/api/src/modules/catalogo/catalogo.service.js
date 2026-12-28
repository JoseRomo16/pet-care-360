import { query, withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { conAhorro } from './ahorro.js';
import { MAX_CANTIDAD_POR_SERVICIO, VIGENCIA_ANUAL, periodosAnuales, serviciosAnuales } from '../../utils/planesAnuales.js';
import { cargoRequerido } from '../citas/citas.service.js';
import { personalAsignableSql } from '../personal/asignable.js';

// ───────── Servicios ─────────
const SERV_COLS = `id_servicio, nombre, categoria, descripcion, duracion_min,
  precio_base, requiere_veterinario, estado`;

/**
 * Marca `atendible` en cada servicio: hay al menos un profesional Disponible del cargo que
 * exige (veterinario, estilista, o cualquiera). No quita servicios: solo informa. Con `conCargo`, añade `cargo_requerido`: ese cargo
 * (null = cualquiera); solo lo pide el listado con sesión, porque el catálogo público tiene un contrato cerrado.
 */
async function conAtendible(servicios, { conCargo = false } = {}) {
  const r = await query(`SELECT DISTINCT p.cargo FROM personal p WHERE ${personalAsignableSql('p')}`);
  const cargos = new Set(r.rows.map((x) => x.cargo));
  return servicios.map((s) => {
    const cargo = cargoRequerido(s);
    const atendible = cargo ? cargos.has(cargo) : cargos.size > 0;
    return conCargo ? { ...s, cargo_requerido: cargo, atendible } : { ...s, atendible };
  });
}

export async function listarServicios({ soloActivos = true } = {}) {
  const where = soloActivos ? `WHERE estado = 'Activo'` : '';
  const r = await query(`SELECT ${SERV_COLS} FROM servicio ${where} ORDER BY nombre`);
  return conAtendible(r.rows, { conCargo: true });
}

export async function crearServicio(data) {
  const r = await query(
    `INSERT INTO servicio (nombre, categoria, descripcion, duracion_min, precio_base, requiere_veterinario)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${SERV_COLS}`,
    [data.nombre, data.categoria, data.descripcion ?? null, data.duracion_min,
     data.precio_base, data.requiere_veterinario ?? false],
  );
  return r.rows[0];
}

export async function actualizarServicio(id, data) {
  const campos = [];
  const valores = [];
  let i = 1;
  for (const [k, v] of Object.entries(data)) { campos.push(`${k} = $${i++}`); valores.push(v); }
  valores.push(id);
  const r = await query(
    `UPDATE servicio SET ${campos.join(', ')} WHERE id_servicio = $${i} RETURNING ${SERV_COLS}`,
    valores,
  );
  if (r.rowCount === 0) throw AppError.noEncontrado('Servicio no encontrado');
  return r.rows[0];
}

// ───────── Planes ─────────
const PLAN_COLS = `id_plan, nombre, descripcion, precio, vigencia_dias, estado, periodo, id_plan_base`;

// exec puede ser el pool (por defecto) o un client de transacción, para leer
// filas aún no confirmadas dentro de la misma transacción.
async function serviciosDePlan(idPlan, exec = { query }) {
  const r = await exec.query(
    `SELECT ps.id_servicio, s.nombre, s.categoria, ps.cantidad_incluida, s.precio_base::int AS precio_base
       FROM plan_servicio ps JOIN servicio s ON s.id_servicio = ps.id_servicio
      WHERE ps.id_plan = $1 ORDER BY s.nombre`,
    [idPlan],
  );
  return r.rows;
}

/** Añade `periodos_anuales`: cuántas veces cabe el plan en un año (0 = no se puede ofrecer en versión anual; también para los anuales). */
const conPeriodos = (plan) => ({ ...plan, periodos_anuales: plan.periodo === 'Anual' ? 0 : periodosAnuales(plan.vigencia_dias) });

export async function listarPlanes({ soloActivos = true } = {}) {
  const where = soloActivos ? `WHERE estado = 'Activo'` : '';
  const r = await query(`SELECT ${PLAN_COLS} FROM plan ${where} ORDER BY precio`);
  const planes = r.rows;
  for (const p of planes) p.servicios = await serviciosDePlan(p.id_plan);
  return planes.map((p) => conPeriodos(conAhorro(p)));
}

export async function obtenerPlan(idPlan) {
  const r = await query(`SELECT ${PLAN_COLS} FROM plan WHERE id_plan = $1`, [idPlan]);
  if (r.rowCount === 0) throw AppError.noEncontrado('Plan no encontrado');
  const plan = r.rows[0];
  plan.servicios = await serviciosDePlan(idPlan);
  return conPeriodos(conAhorro(plan));
}

/**
 * «Tiene compras»: alguna suscripción de ese plan ya se pagó o está en proceso de pago (nace «Pendiente» al crear el
 * checkout). No cuentan las canceladas que nunca se cobraron (intentos abandonados o rechazados).
 */
const SQL_PLAN_CON_COMPRAS = `
  SELECT 1 FROM suscripcion s
   WHERE s.id_plan = $1
     AND (s.estado <> 'Cancelada'
          OR EXISTS (SELECT 1 FROM pago p WHERE p.id_suscripcion = s.id_suscripcion AND p.estado IN ('Aprobado','Reembolsado')))
   LIMIT 1`;

const MSG_PLAN_CON_COMPRAS =
  'Este plan ya tiene compras, así que no se pueden cambiar sus servicios ni sus cantidades: quienes ya lo compraron ' +
  'verían cambiar lo que pagaron. Para ofrecer otro contenido, desactívalo (estado Inactivo) y crea un plan nuevo con un ' +
  'nombre distinto. Su nombre, descripción, precio y estado sí se pueden seguir editando.';

/** Si ya hay otro anual ACTIVO de ese mismo plan base: la portada solo muestra uno. Bloquea la fila del base para serializar. */
async function exigirSinOtroAnualActivo(client, idPlanBase, idPlanActual = null) {
  if (!idPlanBase) return;
  await client.query('SELECT 1 FROM plan WHERE id_plan = $1 FOR NO KEY UPDATE', [idPlanBase]);
  const otro = await client.query(
    `SELECT nombre FROM plan WHERE periodo = 'Anual' AND id_plan_base = $1 AND estado = 'Activo' AND id_plan IS DISTINCT FROM $2 LIMIT 1`,
    [idPlanBase, idPlanActual],
  );
  if (otro.rowCount > 0) {
    throw new AppError('PLAN_ANUAL_DUPLICADO', 409,
      `Ya hay un plan anual activo de este plan base: «${otro.rows[0].nombre}». La portada muestra uno solo: desactívalo antes de activar o crear otro.`);
  }
}

/** Plan anual = su plan base × periodos, copiado al crearlo. Después es independiente: editar o desactivar el base no lo toca. */
async function crearAnual(data) {
  return withTransaction(async (client) => {
    // Bloquea el base (sin frenar sus compras) para copiar una versión consistente: nadie lo edita a la mitad.
    const b = await client.query(
      `SELECT id_plan, nombre, vigencia_dias, periodo, estado FROM plan WHERE id_plan = $1 FOR NO KEY UPDATE`, [data.id_plan_base]);
    const base = b.rows[0];
    if (!base) throw AppError.negocio('PLAN_BASE_INVALIDO', 'El plan base no existe.');
    if (base.periodo === 'Anual') throw AppError.negocio('PLAN_BASE_INVALIDO', 'Un plan anual no puede ser la base de otro: elige un plan por periodo.');
    if (base.estado !== 'Activo') {
      throw AppError.negocio('PLAN_BASE_INVALIDO', `El plan base «${base.nombre}» está inactivo. Actívalo primero: con el base inactivo la portada no mostraría este anual.`);
    }
    const periodos = periodosAnuales(base.vigencia_dias);
    if (periodos === 0) {
      throw AppError.negocio('PLAN_BASE_INVALIDO',
        `«${base.nombre}» dura ${base.vigencia_dias} días: no cabe 2 o más veces en un año, así que no tiene versión anual.`);
    }
    const del = await client.query(
      `SELECT id_servicio, cantidad_incluida FROM plan_servicio WHERE id_plan = $1 ORDER BY id_servicio`, [base.id_plan]);
    if (del.rowCount === 0) throw AppError.negocio('PLAN_BASE_INVALIDO', `«${base.nombre}» no incluye servicios: no hay nada que multiplicar.`);
    const servicios = serviciosAnuales(del.rows, periodos);
    const excede = servicios.find((x) => x.cantidad_incluida > MAX_CANTIDAD_POR_SERVICIO);
    if (excede) {
      throw AppError.negocio('PLAN_BASE_INVALIDO',
        `Con ${periodos} periodos, un servicio llegaría a ${excede.cantidad_incluida} unidades (el máximo es ${MAX_CANTIDAD_POR_SERVICIO}).`);
    }
    await exigirSinOtroAnualActivo(client, base.id_plan);

    const r = await client.query(
      `INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, periodo, id_plan_base)
       VALUES ($1,$2,$3,$4,'Anual',$5) RETURNING ${PLAN_COLS}`,
      [data.nombre, data.descripcion, data.precio, VIGENCIA_ANUAL, base.id_plan],
    );
    const plan = r.rows[0];
    for (const s of servicios) {
      await client.query(
        `INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1,$2,$3)`,
        [plan.id_plan, s.id_servicio, s.cantidad_incluida],
      );
    }
    plan.servicios = await serviciosDePlan(plan.id_plan, client);
    return plan;
  });
}

export async function crearPlan(data) {
  if (data.periodo === 'Anual') return crearAnual(data);
  return withTransaction(async (client) => {
    const r = await client.query(
      `INSERT INTO plan (nombre, descripcion, precio, vigencia_dias)
       VALUES ($1,$2,$3,$4) RETURNING ${PLAN_COLS}`,
      [data.nombre, data.descripcion, data.precio, data.vigencia_dias],
    );
    const plan = r.rows[0];
    for (const s of data.servicios ?? []) {
      await client.query(
        `INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1,$2,$3)`,
        [plan.id_plan, s.id_servicio, s.cantidad_incluida],
      );
    }
    plan.servicios = await serviciosDePlan(plan.id_plan, client);
    return plan;
  });
}

/** Mapa id_servicio → cantidad de la lista enviada; rechaza un servicio repetido. */
function mapaDeServicios(lista) {
  const m = new Map();
  for (const s of lista) {
    if (m.has(s.id_servicio)) throw AppError.negocio('SERVICIO_REPETIDO', 'Un servicio aparece dos veces en el plan.');
    m.set(s.id_servicio, Number(s.cantidad_incluida));
  }
  return m;
}
const mismosServicios = (guardados, nuevos) =>
  guardados.length === nuevos.size && guardados.every((g) => nuevos.get(g.id_servicio) === Number(g.cantidad_incluida));

export async function actualizarPlan(idPlan, data) {
  return withTransaction(async (client) => {
    // 1) Bloquea la fila del plan ANTES de mirar si tiene compras. Una compra (que inserta una suscripción y, por la
    //    llave foránea, toma un candado compartido sobre esta fila) o espera a que termine esta edición, o ya está
    //    confirmada cuando se mira. En READ COMMITTED cada sentencia ve lo confirmado hasta ese momento, así que la
    //    comprobación del paso 2 —que es una sentencia posterior— incluye cualquier compra que terminó mientras se esperaba.
    const actual = await client.query(`SELECT ${PLAN_COLS} FROM plan WHERE id_plan = $1 FOR UPDATE`, [idPlan]);
    if (actual.rowCount === 0) throw AppError.noEncontrado('Plan no encontrado');
    const plan = actual.rows[0];
    const { servicios, ...campos } = data;

    if (plan.periodo === 'Anual' && campos.vigencia_dias !== undefined) {
      if (campos.vigencia_dias !== VIGENCIA_ANUAL) {
        throw AppError.negocio('PLAN_ANUAL_VIGENCIA_FIJA', `Un plan anual dura siempre ${VIGENCIA_ANUAL} días y no se puede cambiar.`);
      }
      delete campos.vigencia_dias; // igual al guardado: nada que escribir
    }
    if (plan.periodo === 'Anual' && campos.estado === 'Activo' && plan.estado !== 'Activo') {
      await exigirSinOtroAnualActivo(client, plan.id_plan_base, plan.id_plan);
    }

    // 2) Los servicios solo se tocan si de verdad cambian: reenviar la misma lista (el panel la manda siempre) es inocuo.
    let cambiarServicios = false;
    if (servicios) {
      const nuevos = mapaDeServicios(servicios);
      const guardados = await client.query(`SELECT id_servicio, cantidad_incluida FROM plan_servicio WHERE id_plan = $1`, [idPlan]);
      cambiarServicios = !mismosServicios(guardados.rows, nuevos);
      if (cambiarServicios && (await client.query(SQL_PLAN_CON_COMPRAS, [idPlan])).rowCount > 0) {
        throw new AppError('PLAN_CON_COMPRAS', 409, MSG_PLAN_CON_COMPRAS);
      }
    }

    if (Object.keys(campos).length > 0) {
      const sets = [];
      const valores = [];
      let i = 1;
      for (const [k, v] of Object.entries(campos)) { sets.push(`${k} = $${i++}`); valores.push(v); }
      valores.push(idPlan);
      await client.query(`UPDATE plan SET ${sets.join(', ')} WHERE id_plan = $${i}`, valores);
    }
    if (cambiarServicios) {
      await client.query(`DELETE FROM plan_servicio WHERE id_plan = $1`, [idPlan]);
      for (const s of servicios) {
        await client.query(
          `INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1,$2,$3)`,
          [idPlan, s.id_servicio, s.cantidad_incluida],
        );
      }
    }
    const r = await client.query(`SELECT ${PLAN_COLS} FROM plan WHERE id_plan = $1`, [idPlan]);
    const resultado = r.rows[0];
    resultado.servicios = await serviciosDePlan(idPlan, client);
    return resultado;
  });
}

// ───────── Catálogo público (sin sesión; solo registros Activos y columnas no internas) ─────────
export async function catalogoPublico() {
  const [sv, pl, ps] = await Promise.all([
    query(`SELECT id_servicio, nombre, categoria, descripcion, duracion_min,
                  precio_base::int AS precio_base, requiere_veterinario
             FROM servicio WHERE estado = 'Activo' ORDER BY id_servicio`),
    query(`SELECT id_plan, nombre, descripcion, precio::int AS precio, vigencia_dias, periodo, id_plan_base
             FROM plan WHERE estado = 'Activo' ORDER BY precio, id_plan`),
    query(`SELECT ps.id_plan, ps.id_servicio, s.nombre, ps.cantidad_incluida, s.precio_base::int AS precio_base
             FROM plan_servicio ps
             JOIN servicio s ON s.id_servicio = ps.id_servicio AND s.estado = 'Activo'
             JOIN plan p ON p.id_plan = ps.id_plan AND p.estado = 'Activo'
            ORDER BY ps.id_plan, s.id_servicio`),
  ]);
  const planes = pl.rows.map((p) => conAhorro({
    ...p,
    servicios: ps.rows.filter((x) => x.id_plan === p.id_plan)
      .map(({ id_servicio, nombre, cantidad_incluida, precio_base }) => ({ id_servicio, nombre, cantidad_incluida, precio_base })),
  }));
  return { servicios: await conAtendible(sv.rows), planes, actualizado_en: new Date().toISOString() };
}
