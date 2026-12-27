import { query, withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { conAhorro } from './ahorro.js';
import { cargoRequerido } from '../citas/citas.service.js';

// ───────── Servicios ─────────
const SERV_COLS = `id_servicio, nombre, categoria, descripcion, duracion_min,
  precio_base, requiere_veterinario, estado`;

/**
 * Marca `atendible` en cada servicio: hay al menos un profesional Disponible del cargo que
 * exige (veterinario, estilista, o cualquiera). No quita servicios: solo informa.
 */
async function conAtendible(servicios) {
  const r = await query(`SELECT DISTINCT cargo FROM personal WHERE estado = 'Disponible'`);
  const cargos = new Set(r.rows.map((x) => x.cargo));
  return servicios.map((s) => {
    const cargo = cargoRequerido(s);
    return { ...s, atendible: cargo ? cargos.has(cargo) : cargos.size > 0 };
  });
}

export async function listarServicios({ soloActivos = true } = {}) {
  const where = soloActivos ? `WHERE estado = 'Activo'` : '';
  const r = await query(`SELECT ${SERV_COLS} FROM servicio ${where} ORDER BY nombre`);
  return conAtendible(r.rows);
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

export async function listarPlanes({ soloActivos = true } = {}) {
  const where = soloActivos ? `WHERE estado = 'Activo'` : '';
  const r = await query(`SELECT ${PLAN_COLS} FROM plan ${where} ORDER BY precio`);
  const planes = r.rows;
  for (const p of planes) p.servicios = await serviciosDePlan(p.id_plan);
  return planes.map(conAhorro);
}

export async function obtenerPlan(idPlan) {
  const r = await query(`SELECT ${PLAN_COLS} FROM plan WHERE id_plan = $1`, [idPlan]);
  if (r.rowCount === 0) throw AppError.noEncontrado('Plan no encontrado');
  const plan = r.rows[0];
  plan.servicios = await serviciosDePlan(idPlan);
  return conAhorro(plan);
}

export async function crearPlan(data) {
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

export async function actualizarPlan(idPlan, data) {
  return withTransaction(async (client) => {
    const { servicios, ...campos } = data;
    if (Object.keys(campos).length > 0) {
      const sets = [];
      const valores = [];
      let i = 1;
      for (const [k, v] of Object.entries(campos)) { sets.push(`${k} = $${i++}`); valores.push(v); }
      valores.push(idPlan);
      const r = await client.query(
        `UPDATE plan SET ${sets.join(', ')} WHERE id_plan = $${i} RETURNING ${PLAN_COLS}`,
        valores,
      );
      if (r.rowCount === 0) throw AppError.noEncontrado('Plan no encontrado');
    }
    if (servicios) {
      await client.query(`DELETE FROM plan_servicio WHERE id_plan = $1`, [idPlan]);
      for (const s of servicios) {
        await client.query(
          `INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1,$2,$3)`,
          [idPlan, s.id_servicio, s.cantidad_incluida],
        );
      }
    }
    const r = await client.query(`SELECT ${PLAN_COLS} FROM plan WHERE id_plan = $1`, [idPlan]);
    if (r.rowCount === 0) throw AppError.noEncontrado('Plan no encontrado');
    const plan = r.rows[0];
    plan.servicios = await serviciosDePlan(idPlan, client);
    return plan;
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
