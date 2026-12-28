import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app, loginAdmin, registrarCliente } from './helpers.js';
import { closePool, query, pool } from '../src/config/db.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';
import { periodosAnuales } from '../src/utils/planesAnuales.js';

// Planes anuales creados desde el panel + protección de lo ya vendido (QA: «Tarea B»).
// Los planes de estas pruebas llevan el prefijo «PAP » y se borran al final.

const auth = (t) => ({ Authorization: `Bearer ${t}` });
let admin;
let n = 0;
const nombre = (p) => `PAP ${p} ${String(Date.now()).slice(-7)}-${++n}`;
const S1 = { id_servicio: 1, cantidad_incluida: 1 };
const S3 = { id_servicio: 3, cantidad_incluida: 2 };

beforeAll(async () => { admin = await loginAdmin(); });
// Se borran al terminar (y no solo se desactivan): otras pruebas cuentan los planes anuales del catálogo
// (p. ej. «la migración 015 no duplica planes»: exactamente 2). Un solo DELETE por tabla; las llaves foráneas entre
// el anual y su base se comprueban al final de la sentencia.
afterAll(async () => {
  const ids = (await query(`SELECT id_plan FROM plan WHERE nombre LIKE 'PAP %'`)).rows.map((r) => r.id_plan);
  if (ids.length > 0) {
    await query('DELETE FROM pago WHERE id_suscripcion IN (SELECT id_suscripcion FROM suscripcion WHERE id_plan = ANY($1))', [ids]);
    await query('DELETE FROM suscripcion WHERE id_plan = ANY($1)', [ids]);
    await query('DELETE FROM plan_servicio WHERE id_plan = ANY($1)', [ids]);
    await query('DELETE FROM plan WHERE id_plan = ANY($1)', [ids]);
  }
  await closePool();
});

const crear = (body) => request(app).post('/api/v1/planes').set(auth(admin)).send(body);
const editar = (id, body) => request(app).patch(`/api/v1/planes/${id}`).set(auth(admin)).send(body);
const guardados = async (idPlan) =>
  (await query('SELECT id_servicio, cantidad_incluida FROM plan_servicio WHERE id_plan = $1 ORDER BY id_servicio', [idPlan])).rows;

async function planBase({ vigencia_dias = 30, servicios = [S1, S3], precio = 90000, nom = nombre('Base') } = {}) {
  const r = await crear({ nombre: nom, descripcion: 'Plan de prueba', precio, vigencia_dias, servicios });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body;
}
const crearAnual = (idBase, extra = {}) =>
  crear({ nombre: nombre('Anual'), descripcion: 'Versión anual de prueba', precio: 918000, periodo: 'Anual', id_plan_base: idBase, ...extra });

async function clienteConMascota() {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Compra', especie: 'Canino', sexo: 'M' });
  return { token, idMascota: m.body.id_mascota };
}
/** Compra el plan por la pasarela simulada. `resultado`: 'aprobado' | 'rechazado' | null (la deja en proceso). */
async function comprar(idPlan, resultado = 'aprobado', cli = null) {
  const c = cli ?? await clienteConMascota();
  const ch = await request(app).post('/api/v1/pagos/checkout').set(auth(c.token))
    .send({ id_mascota: c.idMascota, id_plan: idPlan, medio_pago: 'Tarjeta' });
  expect(ch.status, JSON.stringify(ch.body)).toBe(201);
  if (resultado) {
    const s = await request(app).post(`/api/v1/pagos/${ch.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado });
    expect(s.status, JSON.stringify(s.body)).toBe(200);
  }
  return { ...c, referencia: ch.body.pago.referencia };
}

describe('Plan anual desde el panel · contenido', () => {
  it('copia el contenido del base × periodos, sin depender del nombre del plan', async () => {
    const b30 = await planBase({ nom: nombre('Cuidado Total') }); // ningún nombre «Básico» ni «Integral»
    const a = await crearAnual(b30.id_plan);
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body).toMatchObject({ periodo: 'Anual', id_plan_base: b30.id_plan, vigencia_dias: 365, estado: 'Activo' });
    expect(await guardados(a.body.id_plan)).toEqual([{ id_servicio: 1, cantidad_incluida: 12 }, { id_servicio: 3, cantidad_incluida: 24 }]);

    const b90 = await planBase({ vigencia_dias: 90, nom: nombre('Trimestre') });
    const a90 = await crearAnual(b90.id_plan);
    expect(a90.status).toBe(201);
    expect(await guardados(a90.body.id_plan)).toEqual([{ id_servicio: 1, cantidad_incluida: 4 }, { id_servicio: 3, cantidad_incluida: 8 }]);
  });

  it('el número de periodos se redondea hacia abajo: un plan de 100 días da 3, no 4', async () => {
    expect(periodosAnuales(30)).toBe(12);
    expect(periodosAnuales(90)).toBe(4);
    expect(periodosAnuales(100)).toBe(3);
    expect(periodosAnuales(182)).toBe(2);
    expect(periodosAnuales(183)).toBe(0); // 1 solo periodo: no tiene versión anual
    expect(periodosAnuales(365)).toBe(0);
    const b = await planBase({ vigencia_dias: 100, servicios: [S1] });
    const a = await crearAnual(b.id_plan);
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(await guardados(a.body.id_plan)).toEqual([{ id_servicio: 1, cantidad_incluida: 3 }]);
  });

  it('la API informa cuántos periodos tiene cada plan por periodo (el panel no repite la fórmula)', async () => {
    const b = await planBase({ vigencia_dias: 100 });
    const larga = await planBase({ vigencia_dias: 200 });
    const a = await crearAnual(b.id_plan);
    const lista = (await request(app).get('/api/v1/planes?todos=true').set(auth(admin))).body;
    const por = (id) => lista.find((p) => p.id_plan === id);
    expect(por(b.id_plan).periodos_anuales).toBe(3);
    expect(por(larga.id_plan).periodos_anuales).toBe(0);
    expect(por(a.body.id_plan).periodos_anuales).toBe(0);
  });

  it('rechaza una base que no sirve, con el motivo', async () => {
    const motivo = async (r) => { expect(r.status, JSON.stringify(r.body)).toBe(422); expect(r.body.error.code).toBe('PLAN_BASE_INVALIDO'); return r.body.error.message; };

    expect(await motivo(await crearAnual(2147483000))).toMatch(/no existe/);

    const larga = await planBase({ vigencia_dias: 183 });
    expect(await motivo(await crearAnual(larga.id_plan))).toMatch(/no cabe 2 o más veces/);

    const vacia = await planBase({ servicios: [] });
    expect(await motivo(await crearAnual(vacia.id_plan))).toMatch(/no incluye servicios/);

    const grande = await planBase({ servicios: [{ id_servicio: 1, cantidad_incluida: 100 }] }); // 100 × 12 = 1200 > 1000
    expect(await motivo(await crearAnual(grande.id_plan))).toMatch(/máximo es 1000/);

    const inactiva = await planBase();
    expect((await editar(inactiva.id_plan, { estado: 'Inactivo' })).status).toBe(200);
    expect(await motivo(await crearAnual(inactiva.id_plan))).toMatch(/está inactivo/);

    const ok = await planBase();
    const anual = await crearAnual(ok.id_plan);
    expect(anual.status).toBe(201);
    expect(await motivo(await crearAnual(anual.body.id_plan))).toMatch(/no puede ser la base de otro/);
  });

  it('valida el formato: un anual pide base, no trae servicios ni otra vigencia; un plan por periodo no trae base', async () => {
    const base = { nombre: nombre('Forma'), descripcion: 'x', precio: 1000 };
    const campos = (r) => { expect(r.status).toBe(400); return JSON.stringify(r.body); };
    expect(campos(await crear({ ...base, periodo: 'Anual' }))).toMatch(/id_plan_base/);
    expect(campos(await crear({ ...base, periodo: 'Anual', id_plan_base: 1, vigencia_dias: 30 }))).toMatch(/365/);
    expect(campos(await crear({ ...base, periodo: 'Anual', id_plan_base: 1, servicios: [S1] }))).toMatch(/servicios/);
    expect(campos(await crear({ ...base, vigencia_dias: 30, id_plan_base: 1 }))).toMatch(/id_plan_base/);
    expect(campos(await crear({ ...base }))).toMatch(/vigencia_dias/); // por periodo sin vigencia
    // 365 explícito en un anual sí se acepta
    const b = await planBase();
    expect((await crearAnual(b.id_plan, { vigencia_dias: 365 })).status).toBe(201);
  });

  it('un plan base tiene un solo anual ACTIVO: el segundo se rechaza y, desactivado el primero, ya se puede crear otro', async () => {
    const b = await planBase();
    const a1 = await crearAnual(b.id_plan);
    expect(a1.status).toBe(201);
    const a2 = await crearAnual(b.id_plan);
    expect(a2.status).toBe(409);
    expect(a2.body.error.code).toBe('PLAN_ANUAL_DUPLICADO');
    expect((await editar(a1.body.id_plan, { estado: 'Inactivo' })).status).toBe(200);
    const a3 = await crearAnual(b.id_plan);
    expect(a3.status, JSON.stringify(a3.body)).toBe(201);
    // y reactivar el primero mientras el tercero está activo tampoco se permite
    const re = await editar(a1.body.id_plan, { estado: 'Activo' });
    expect(re.status).toBe(409);
    expect(re.body.error.code).toBe('PLAN_ANUAL_DUPLICADO');
  });

  it('en un anual ya creado la vigencia no se edita: siempre 365 (reenviar 365 es inocuo)', async () => {
    const b = await planBase();
    const a = (await crearAnual(b.id_plan)).body;
    const mal = await editar(a.id_plan, { vigencia_dias: 30 });
    expect(mal.status).toBe(422);
    expect(mal.body.error.code).toBe('PLAN_ANUAL_VIGENCIA_FIJA');
    const igual = await editar(a.id_plan, { vigencia_dias: 365, precio: 900000 });
    expect(igual.status, JSON.stringify(igual.body)).toBe(200);
    expect(igual.body).toMatchObject({ vigencia_dias: 365, precio: '900000.00' });
    // un plan por periodo sí puede cambiar su vigencia
    expect((await editar(b.id_plan, { vigencia_dias: 60 })).status).toBe(200);
  });
});

describe('Plan con compras · su contenido queda congelado', () => {
  it('sin compras, los servicios y las cantidades se editan (también en un anual)', async () => {
    const b = await planBase();
    const r = await editar(b.id_plan, { servicios: [{ id_servicio: 1, cantidad_incluida: 5 }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(await guardados(b.id_plan)).toEqual([{ id_servicio: 1, cantidad_incluida: 5 }]);
    const a = (await crearAnual(b.id_plan)).body;
    expect((await editar(a.id_plan, { servicios: [S1, S3] })).status).toBe(200);
    expect(await guardados(a.id_plan)).toEqual([{ id_servicio: 1, cantidad_incluida: 1 }, { id_servicio: 3, cantidad_incluida: 2 }]);
  });

  it('con compras: cambiar SOLO el precio responde 200, aunque el panel reenvíe los mismos servicios', async () => {
    const b = await planBase();
    await comprar(b.id_plan);
    const r = await editar(b.id_plan, { precio: 95000, servicios: [S3, S1] }); // mismo contenido, otro orden
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.precio).toBe('95000.00');
    expect(await guardados(b.id_plan)).toEqual([{ id_servicio: 1, cantidad_incluida: 1 }, { id_servicio: 3, cantidad_incluida: 2 }]);
    // nombre, descripción, estado y vigencia (se guarda al comprar) también se pueden cambiar
    const otro = await editar(b.id_plan, { nombre: nombre('Renombrado'), descripcion: 'Nueva descripción', vigencia_dias: 45, estado: 'Inactivo', servicios: [S1, S3] });
    expect(otro.status, JSON.stringify(otro.body)).toBe(200);
  });

  it('con compras: cambiar un servicio o una cantidad responde 409 con lo que hay que hacer, y no cambia nada', async () => {
    const b = await planBase();
    await comprar(b.id_plan);
    const antes = await guardados(b.id_plan);
    const intentos = [
      [{ ...S1, cantidad_incluida: 2 }, S3], // otra cantidad
      [S1], // quita un servicio
      [S1, S3, { id_servicio: 2, cantidad_incluida: 1 }], // agrega un servicio
      [], // vacía el plan
    ];
    for (const servicios of intentos) {
      const r = await editar(b.id_plan, { precio: 1234, servicios });
      expect(r.status, JSON.stringify(servicios)).toBe(409);
      expect(r.body.error.code).toBe('PLAN_CON_COMPRAS');
      expect(r.body.error.message).toMatch(/desactívalo/);
      expect(r.body.error.message).toMatch(/nombre distinto/);
    }
    expect(await guardados(b.id_plan)).toEqual(antes);
    // el rechazo es todo o nada: el precio del mismo intento tampoco se guardó
    expect((await query('SELECT precio::int AS p FROM plan WHERE id_plan = $1', [b.id_plan])).rows[0].p).toBe(90000);
  });

  it('un pago en proceso ya cuenta como compra; un intento rechazado que nunca se cobró, no', async () => {
    const enProceso = await planBase();
    await comprar(enProceso.id_plan, null); // checkout creado, sin resultado
    const r = await editar(enProceso.id_plan, { servicios: [S1] });
    expect(r.status).toBe(409);

    const rechazado = await planBase();
    await comprar(rechazado.id_plan, 'rechazado');
    const ok = await editar(rechazado.id_plan, { servicios: [S1] });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  });

  it('editar el plan base DESPUÉS de vender un anual no cambia el anual ni lo que el cliente compró', async () => {
    const b = await planBase({ nom: nombre('Base viva') });
    const a = (await crearAnual(b.id_plan)).body;
    const cli = await comprar(a.id_plan);
    const uso = async () => (await request(app).get('/api/v1/suscripciones').set(auth(cli.token))).body
      .find((s) => s.estado === 'Activa').usos_por_servicio.map((u) => [u.id_servicio, u.incluidos]).sort((x, y) => x[0] - y[0]);
    const antes = await uso();
    expect(antes).toEqual([[1, 12], [3, 24]]);

    // El base NO tiene compras: su contenido sí se puede cambiar… y desactivarlo, y cambiarle la vigencia.
    expect((await editar(b.id_plan, { servicios: [{ id_servicio: 1, cantidad_incluida: 9 }], vigencia_dias: 90 })).status).toBe(200);
    expect((await editar(b.id_plan, { estado: 'Inactivo' })).status).toBe(200);

    expect(await guardados(a.id_plan)).toEqual([{ id_servicio: 1, cantidad_incluida: 12 }, { id_servicio: 3, cantidad_incluida: 24 }]);
    expect(await uso()).toEqual(antes);
    const sa = (await query('SELECT estado, vigencia_dias FROM plan WHERE id_plan = $1', [a.id_plan])).rows[0];
    expect(sa).toEqual({ estado: 'Activo', vigencia_dias: 365 }); // desactivar el base no desactiva el anual
  });
});

describe('Plan con compras · carreras entre una edición y una compra', () => {
  /** Espera a que haya una sentencia bloqueada esperando un candado de fila y devuelve su texto. */
  async function esperarBloqueo(patron) {
    for (let i = 0; i < 100; i += 1) {
      await new Promise((r) => setTimeout(r, 50));
      const w = await query(
        `SELECT query FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ~* $1`, [patron]);
      if (w.rowCount > 0) return w.rows[0].query;
    }
    return null;
  }

  it('una compra a medio hacer no se cuela: la edición espera, ve la compra confirmada y responde 409', async () => {
    const b = await planBase();
    const c = await clienteConMascota();
    const retenedor = await pool.connect();
    await retenedor.query('BEGIN');
    let respuesta;
    try {
      // La compra ya insertó su suscripción (toma un candado compartido sobre la fila del plan) pero aún no confirma.
      await retenedor.query(
        `INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado) VALUES ($1, $2, $3::date, $3::date + 30, 'Pendiente')`,
        [c.idMascota, b.id_plan, ahoraNegocio().fecha]);
      let termino = false;
      const edicion = editar(b.id_plan, { servicios: [{ id_servicio: 1, cantidad_incluida: 7 }] }).then((r) => { termino = true; return r; });
      const espera = await esperarBloqueo('FOR UPDATE');
      expect(espera, 'la edición debía quedar esperando a la compra').not.toBeNull();
      expect(termino).toBe(false);
      await retenedor.query('COMMIT');
      respuesta = await edicion;
    } finally {
      await retenedor.query('ROLLBACK').catch(() => {});
      retenedor.release();
    }
    expect(respuesta.status, JSON.stringify(respuesta.body)).toBe(409);
    expect(respuesta.body.error.code).toBe('PLAN_CON_COMPRAS');
    expect(await guardados(b.id_plan)).toEqual([{ id_servicio: 1, cantidad_incluida: 1 }, { id_servicio: 3, cantidad_incluida: 2 }]);
  });

  it('una compra que llega a mitad de una edición espera a que termine: nace con el contenido final, nunca a medias', async () => {
    const b = await planBase();
    const c = await clienteConMascota();
    const retenedor = await pool.connect();
    await retenedor.query('BEGIN');
    let respuesta;
    try {
      // La edición ya tiene bloqueada la fila del plan y cambió el contenido, pero aún no confirma.
      await retenedor.query('SELECT 1 FROM plan WHERE id_plan = $1 FOR UPDATE', [b.id_plan]);
      await retenedor.query('DELETE FROM plan_servicio WHERE id_plan = $1', [b.id_plan]);
      await retenedor.query('INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1, 1, 6)', [b.id_plan]);
      let termino = false;
      const compra = request(app).post('/api/v1/pagos/checkout').set(auth(c.token))
        .send({ id_mascota: c.idMascota, id_plan: b.id_plan, medio_pago: 'Tarjeta' }).then((r) => { termino = true; return r; });
      const espera = await esperarBloqueo('INSERT INTO suscripcion');
      expect(espera, 'la compra debía quedar esperando a la edición').not.toBeNull();
      expect(termino).toBe(false);
      await retenedor.query('COMMIT');
      respuesta = await compra;
    } finally {
      await retenedor.query('ROLLBACK').catch(() => {});
      retenedor.release();
    }
    expect(respuesta.status, JSON.stringify(respuesta.body)).toBe(201);
    const ap = await request(app).post(`/api/v1/pagos/${respuesta.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
    expect(ap.status).toBe(200);
    const sus = (await request(app).get('/api/v1/suscripciones').set(auth(c.token))).body.find((s) => s.estado === 'Activa');
    expect(sus.usos_por_servicio.map((u) => [u.id_servicio, u.incluidos])).toEqual([[1, 6]]);
  });
});
