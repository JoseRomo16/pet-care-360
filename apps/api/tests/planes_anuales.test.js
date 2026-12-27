import { describe, it, expect, afterAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { app, registrarCliente } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const idPlan = async (nombre) => (await query('SELECT id_plan FROM plan WHERE nombre = $1', [nombre])).rows[0].id_plan;

// Huecos propios (días +30…) para no chocar con los demás archivos de prueba.
let n = 0;
const hueco = () => {
  n += 1;
  return { fecha: sumarDias(ahoraNegocio().fecha, 30 + Math.floor(n / 9)), hora_inicio: `${String(8 + (n % 9)).padStart(2, '0')}:00` };
};

async function comprar(nombrePlan, ctx) {
  const t = ctx ?? await (async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Anual', especie: 'Canino', sexo: 'M' });
    return { token, idMascota: m.body.id_mascota };
  })();
  const c = await request(app).post('/api/v1/pagos/checkout').set(auth(t.token))
    .send({ id_mascota: t.idMascota, id_plan: await idPlan(nombrePlan), medio_pago: 'Tarjeta' });
  expect(c.status).toBe(201);
  const ap = await request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set(auth(t.token)).send({ resultado: 'aprobado' });
  expect(ap.status).toBe(200);
  const subs = (await request(app).get('/api/v1/suscripciones').set(auth(t.token))).body;
  const sus = subs.find((s) => s.estado === 'Activa');
  return { ...t, pago: c.body.pago, sus, idSuscripcion: sus.id_suscripcion };
}
const resumen = async (t) => (await request(app).get('/api/v1/suscripciones').set(auth(t.token))).body
  .find((s) => s.id_suscripcion === t.idSuscripcion);
const usos = (s, idServicio) => s.usos_por_servicio.find((u) => u.id_servicio === idServicio);
const cita = (t, extra = {}) => request(app).post('/api/v1/citas').set(auth(t.token)).send({
  id_mascota: t.idMascota, id_suscripcion: t.idSuscripcion, id_servicio: 1, id_personal: 1, ...hueco(), ...extra });

describe('Planes anuales · compra', () => {
  it('el Básico Anual cobra $918.000 en un pago único y dura 365 días con 12 + 12 unidades', async () => {
    const t = await comprar('Plan Básico Anual');
    expect(Number(t.pago.valor)).toBe(918000);
    expect(t.sus.plan).toBe('Plan Básico Anual');
    const hoy = ahoraNegocio().fecha;
    expect(String(t.sus.fecha_fin).slice(0, 10)).toBe(sumarDias(hoy, 365));
    expect(t.sus.vigencia_restante_dias).toBe(365);
    expect(usos(t.sus, 1)).toMatchObject({ incluidos: 12, usados: 0, restantes: 12 });
    expect(usos(t.sus, 3)).toMatchObject({ incluidos: 12, restantes: 12 });
    expect(t.sus.usos_incluidos).toBe(24);
  });

  it('el Integral Anual cobra $1.122.000 y trae 4 veces el Integral (12 · 8 · 12 · 4)', async () => {
    const t = await comprar('Plan Integral Anual');
    expect(Number(t.pago.valor)).toBe(1122000);
    expect(t.sus.usos_por_servicio.map((u) => [u.id_servicio, u.incluidos])).toEqual(
      expect.arrayContaining([[1, 12], [2, 8], [3, 12], [4, 4]]));
    expect(t.sus.usos_incluidos).toBe(36);
  });

  it('no hay renovación automática: no existe un segundo cobro ni una suscripción nueva sin checkout', async () => {
    const t = await comprar('Plan Básico Anual');
    const r = await query('SELECT count(*)::int AS n FROM suscripcion WHERE id_mascota = $1', [t.idMascota]);
    expect(r.rows[0].n).toBe(1);
    const pagos = await query(`SELECT count(*)::int AS n FROM pago WHERE id_suscripcion = $1`, [t.idSuscripcion]);
    expect(pagos.rows[0].n).toBe(1);
  });
});

describe('Planes anuales · consumo de visitas', () => {
  it('cada cita con el anual consume una unidad y cancelarla la devuelve', async () => {
    const t = await comprar('Plan Básico Anual');
    const c1 = await cita(t);
    const c2 = await cita(t);
    const c3 = await cita(t, { id_servicio: 3, id_personal: 2 });
    expect([c1.status, c2.status, c3.status]).toEqual([201, 201, 201]);
    let s = await resumen(t);
    expect(usos(s, 1)).toMatchObject({ usados: 2, restantes: 10 });
    expect(usos(s, 3)).toMatchObject({ usados: 1, restantes: 11 });
    expect(s.usos_restantes).toBe(21);
    expect(s.estado_efectivo).toBe('Vigente');
    const can = await request(app).patch(`/api/v1/citas/${c1.body.id_cita}/estado`).set(auth(t.token)).send({ estado: 'Cancelada' });
    expect(can.body.plan_uso_devuelto).toBe(true);
    s = await resumen(t);
    expect(usos(s, 1)).toMatchObject({ usados: 1, restantes: 11 });
  });

  it('agotar las 4 desparasitaciones del Integral Anual da 422 PLAN_SIN_USOS en la quinta', async () => {
    const t = await comprar('Plan Integral Anual');
    for (let i = 0; i < 4; i += 1) expect((await cita(t, { id_servicio: 4 })).status).toBe(201);
    const quinta = await cita(t, { id_servicio: 4 });
    expect(quinta.status).toBe(422);
    expect(quinta.body.error.code).toBe('PLAN_SIN_USOS');
  });
});

describe('Planes anuales · cambio de plan', () => {
  it('pasar de un plan por periodo al anual cierra el anterior y deja activo solo el anual', async () => {
    const t = await comprar('Plan Básico');
    const antes = t.sus.id_suscripcion;
    const anual = await comprar('Plan Integral Anual', { token: t.token, idMascota: t.idMascota });
    const estados = (await query('SELECT id_suscripcion, estado FROM suscripcion WHERE id_mascota = $1 ORDER BY id_suscripcion', [t.idMascota])).rows;
    expect(estados.find((x) => x.id_suscripcion === antes).estado).toBe('Cancelada');
    expect(estados.filter((x) => x.estado === 'Activa').map((x) => x.id_suscripcion)).toEqual([anual.idSuscripcion]);
  });

  it('el mismo anual no se vende dos veces mientras tenga unidades; otro plan sí', async () => {
    const t = await comprar('Plan Básico Anual');
    const dup = await request(app).post('/api/v1/pagos/checkout').set(auth(t.token))
      .send({ id_mascota: t.idMascota, id_plan: await idPlan('Plan Básico Anual'), medio_pago: 'Tarjeta' });
    expect(dup.status).toBe(409);
    const otro = await request(app).post('/api/v1/pagos/checkout').set(auth(t.token))
      .send({ id_mascota: t.idMascota, id_plan: await idPlan('Plan Básico'), medio_pago: 'Tarjeta' });
    expect(otro.status).toBe(201);
  });
});

describe('Migración 015 · las compras ya hechas conservan sus condiciones', () => {
  it('re-ejecutarla sobre datos con el precio viejo del Integral no toca suscripciones ni pagos y no duplica planes', async () => {
    const integral = await idPlan('Plan Integral');
    const t = await comprar('Plan Integral');
    // Se recrea el estado previo a la migración: Integral a $240.000 y sin anuales.
    await query(`UPDATE plan SET precio = 240000 WHERE id_plan = $1`, [integral]);
    await query(`UPDATE pago SET valor = 240000 WHERE id_suscripcion = $1`, [t.idSuscripcion]);
    const foto = async () => ({
      sus: (await query('SELECT * FROM suscripcion ORDER BY id_suscripcion')).rows,
      pagos: (await query('SELECT id_pago, valor, estado FROM pago ORDER BY id_pago')).rows,
      ps: (await query('SELECT * FROM plan_servicio WHERE id_plan = $1 ORDER BY id_servicio', [integral])).rows,
      usos: (await resumen(t)).usos_por_servicio,
    });
    const antes = await foto();
    const sql = await readFile(new URL('../db/migrations/015_planes_anuales.sql', import.meta.url), 'utf8');
    await query(sql);
    await query(sql); // idempotente
    expect(await foto()).toEqual(antes);
    expect(Number((await query('SELECT precio FROM plan WHERE id_plan = $1', [integral])).rows[0].precio)).toBe(330000);
    const anuales = await query(`SELECT count(*)::int AS n FROM plan WHERE periodo = 'Anual'`);
    expect(anuales.rows[0].n).toBe(2);
    const sinDup = await query(`SELECT id_plan, id_servicio, count(*)::int AS n FROM plan_servicio GROUP BY 1,2 HAVING count(*) > 1`);
    expect(sinDup.rowCount).toBe(0);
  });

  it('un checkout pendiente conserva la vigencia con la que se creó aunque el plan cambie antes de aprobarse', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Pendiente', especie: 'Felino', sexo: 'H' });
    const id = await idPlan('Plan Básico');
    const c = await request(app).post('/api/v1/pagos/checkout').set(auth(token)).send({ id_mascota: m.body.id_mascota, id_plan: id, medio_pago: 'Tarjeta' });
    await query('UPDATE plan SET vigencia_dias = 77 WHERE id_plan = $1', [id]);
    try {
      await request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set(auth(token)).send({ resultado: 'aprobado' });
      const sus = (await request(app).get('/api/v1/suscripciones').set(auth(token))).body.find((s) => s.estado === 'Activa');
      expect(sus.vigencia_restante_dias).toBe(30);
    } finally {
      await query('UPDATE plan SET vigencia_dias = 30 WHERE id_plan = $1', [id]);
    }
  });
});
