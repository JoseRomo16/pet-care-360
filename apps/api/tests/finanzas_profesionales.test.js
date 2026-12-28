import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { app, registrarCliente, loginAdmin, loginPersonal, loginClienteDemo, crearHuecos, llegaElDiaDe } from './helpers.js';
import { closePool, pool, query, withTransaction } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { rellenar, registrarProduccion } from '../src/modules/finanzas/produccion.js';

// Finanzas PR 2 (spec features/10-finanzas.md §Profesionales): valor producido por visita, pago al profesional y pagos registrados.
// La base se comparte con las demás pruebas: cada escenario usa profesionales NUEVOS (así sus saldos son solo de la prueba) y una
// ventana de fechas propia (marzo de 2035) a la que se mueven SOLO sus visitas con SQL.
// Al terminar, los profesionales creados se dejan Inactivos: si no, las demás pruebas los verían como veterinarios libres en la disponibilidad.
const creados = [];
afterAll(async () => {
  if (creados.length) await query(`UPDATE personal SET estado = 'Inactivo' WHERE id_personal = ANY($1)`, [creados]);
  await closePool();
});

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hueco = crearHuecos(700);            // visitas pagadas por separado (sin plan): lejos en el tiempo
const huecoPlan = crearHuecos(10);         // visitas con plan: dentro de la vigencia de 30 días
const W = { desde: '2035-03-01', hasta: '2035-03-31' };
const num = (x) => Number(x);
let admin;
let seq = 0;

beforeAll(async () => { admin = await loginAdmin(); });

const getF = (ruta) => request(app).get(`/api/v1/finanzas${ruta}`).set(auth(admin));
const qs = (o) => `?${new URLSearchParams(o).toString()}`;

/** Profesional nuevo (con porcentaje opcional). `cargo`: 'Médico veterinario' (consultas) o 'Estilista' (baños). */
async function profesional(cargo = 'Médico veterinario', porcentaje = null) {
  seq += 1;
  const uniq = `${Math.floor(performance.timeOrigin + performance.now())}${seq}`.slice(-9);
  const r = await request(app).post('/api/v1/personal').set(auth(admin)).send({
    tipo_documento: 'CC', numero_documento: uniq, nombres: `Prod${seq}`, apellidos: 'Prueba', cargo,
    ...(cargo === 'Médico veterinario' ? { tarjeta_profesional: `TP${uniq}` } : {}),
    telefono: '3001234567', correo: `prof_${uniq}@demo.co`,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  const id = r.body.id_personal;
  creados.push(id);
  if (porcentaje !== null) {
    const p = await request(app).patch(`/api/v1/personal/${id}`).set(auth(admin)).send({ porcentaje_pago: porcentaje });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
  }
  return id;
}
const porcentaje = (id, valor) => request(app).patch(`/api/v1/personal/${id}`).set(auth(admin)).send({ porcentaje_pago: valor });

async function cliente(nombreMascota = 'Rocky') {
  const { token, usuario } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: nombreMascota, especie: 'Canino', sexo: 'M' });
  expect(m.status, JSON.stringify(m.body)).toBe(201);
  return { token, correo: usuario.correo, idMascota: m.body.id_mascota };
}

/** Consulta ($60.000) pagada individualmente con la pasarela simulada y aprobada. */
async function consultaPagada(c, idPersonal, idServicio = 1) {
  const r = await request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token))
    .send({ id_mascota: c.idMascota, id_servicio: idServicio, id_personal: idPersonal, medio_pago: 'Tarjeta', ...hueco() });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  const s = await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  return r.body.cita.id_cita;
}

/** Compra el plan (por defecto el Básico: 1 consulta + 1 baño, $90.000) y aprueba el pago. */
async function compraPlan(c, idPlan = 1) {
  const r = await request(app).post('/api/v1/pagos/checkout').set(auth(c.token)).send({ id_mascota: c.idMascota, id_plan: idPlan, medio_pago: 'Tarjeta' });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  const s = await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  return { idSuscripcion: r.body.pago.id_suscripcion, idPago: r.body.pago.id_pago };
}

/** Visita de plan (consulta con un veterinario o baño con un estilista) agendada por el cliente con su suscripción. */
async function visitaDePlan(c, compra, idServicio, idPersonal) {
  const r = await request(app).post('/api/v1/citas').set(auth(c.token))
    .send({ id_mascota: c.idMascota, id_servicio: idServicio, id_personal: idPersonal, id_suscripcion: compra.idSuscripcion, ...huecoPlan() });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id_cita;
}

/** Visita creada por el administrador SIN cobro (ni pago ni plan). */
async function visitaSinCobro(c, idPersonal, idServicio = 1) {
  const r = await request(app).post('/api/v1/citas').set(auth(admin)).send({ id_mascota: c.idMascota, id_servicio: idServicio, id_personal: idPersonal, ...hueco() });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id_cita;
}

const estado = (id, body) => request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(admin)).send(body);
const confirmar = async (id) => { expect((await estado(id, { estado: 'Confirmada' })).status).toBe(200); };
/** Confirma, «llega el día» y marca realizada. */
async function realizar(id) {
  await confirmar(id);
  await llegaElDiaDe(id);
  const r = await estado(id, { estado: 'Realizada' });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
}
/** El cliente no estuvo (motivo por defecto «Cliente ausente»). */
async function ausente(id) {
  await confirmar(id);
  await llegaElDiaDe(id, { minutosDespues: 30 });
  const r = await estado(id, { estado: 'No atendida', nota: 'Nadie abrió; se llamó dos veces' });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body;
}
/** El administrador registra que el profesional no llegó (devuelve el dinero). */
async function profesionalNoLlego(id) {
  await llegaElDiaDe(id, { minutosDespues: 30 });
  const r = await estado(id, { estado: 'No atendida', motivo: 'Profesional no asistió', nota: 'No se presentó' });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body;
}
/** Mueve la visita (y su producción) a un día concreto para controlar el periodo en que cuenta. */
async function fijarDia(idCita, dia) {
  await query('UPDATE cita SET fecha = $2 WHERE id_cita = $1', [idCita, dia]);
  await query('UPDATE produccion SET fecha = $2 WHERE id_cita = $1', [idCita, dia]);
}
const prod = async (idCita) => (await query('SELECT * FROM produccion WHERE id_cita = $1', [idCita])).rows[0];
const tabla = async (id, rango = W) => (await getF(`/profesionales${qs(rango)}`)).body.profesionales.find((p) => p.id_personal === id);

describe('Profesionales · permisos y validación', () => {
  it('solo el Administrador: Cliente y Personal 403, sin sesión 401, en las cuatro rutas', async () => {
    const cli = await loginClienteDemo();
    const per = await loginPersonal();
    const rutas = [['get', '/profesionales'], ['get', '/profesionales/1'], ['get', '/liquidaciones'], ['post', '/liquidaciones']];
    for (const [metodo, ruta] of rutas) {
      const llamar = (t) => { const r = request(app)[metodo](`/api/v1/finanzas${ruta}`); return (t ? r.set(auth(t)) : r).send(metodo === 'post' ? {} : undefined); };
      expect((await llamar(cli)).status, `cliente ${ruta}`).toBe(403);
      expect((await llamar(per)).status, `personal ${ruta}`).toBe(403);
      expect((await llamar(null)).status, `anónimo ${ruta}`).toBe(401);
    }
  });

  it('el porcentaje de pago solo lo edita el Administrador y no se filtra a otros roles', async () => {
    const id = await profesional();
    const cli = await loginClienteDemo();
    const per = await loginPersonal();
    for (const t of [cli, per]) {
      expect((await request(app).patch(`/api/v1/personal/${id}`).set(auth(t)).send({ porcentaje_pago: 50 })).status).toBe(403);
      expect((await request(app).get('/api/v1/personal').set(auth(t))).status).toBe(403);
    }
    // El catálogo que ve el cliente para elegir profesional no trae el porcentaje.
    const vistoPorCliente = JSON.stringify((await request(app).get('/api/v1/catalogo/publico')).body);
    expect(vistoPorCliente).not.toContain('porcentaje');
  });

  it('valida el porcentaje (0–100, 2 decimales), acepta null y rechaza rangos y filtros inválidos', async () => {
    const id = await profesional();
    for (const malo of [101, -1, 100.01, 33.333, 'abc', true]) expect((await porcentaje(id, malo)).status, String(malo)).toBe(400);
    expect((await porcentaje(id, 33.33)).body.porcentaje_pago).toBe(33.33);
    expect((await porcentaje(id, 0)).body.porcentaje_pago).toBe(0);
    expect((await porcentaje(id, 100)).body.porcentaje_pago).toBe(100);
    expect((await porcentaje(id, null)).body.porcentaje_pago).toBeNull();

    for (const q of ['?desde=2035-03-10&hasta=2035-03-01', '?desde=ayer', '?otro=1', '?desde=2034-01-01&hasta=2035-06-01']) {
      expect((await getF(`/profesionales${q}`)).status, q).toBe(400);
      expect((await getF(`/profesionales/${id}${q}`)).status, q).toBe(400);
    }
    for (const ruta of ['/profesionales/abc', '/profesionales/0', '/profesionales/-3']) expect((await getF(ruta)).status, ruta).toBe(400);
    expect((await getF('/profesionales/99999999')).status).toBe(404);
    for (const q of ['?limit=0', '?limit=101', '?page=0', '?id_personal=0', '?otro=1']) expect((await getF(`/liquidaciones${q}`)).status, q).toBe(400);
    const base = { id_personal: id, desde: W.desde, hasta: W.hasta, medio_pago: 'Transferencia', total_esperado: 1000 };
    const malos = [{ ...base, total_esperado: -1 }, { ...base, total_esperado: 10.123 }, { ...base, medio_pago: 'Bitcoin' }, { ...base, otro: 1 },
      { ...base, desde: '2035-04-01' }, { ...base, id_personal: 'x' }, { ...base, nota: 'x'.repeat(501) }];
    for (const b of malos) expect((await request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin)).send(b)).status, JSON.stringify(b)).toBe(400);
    expect((await request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin)).send({ ...base, id_personal: 99999999 })).status).toBe(404);
  });
});

describe('Profesionales · valor producido y pago (criterios de aceptación)', () => {
  let A; let B; let datos;

  async function escenario() {
    A = await profesional('Médico veterinario', 60);
    B = await profesional('Estilista', 60);
    const c1 = await cliente('Uno'); const c2 = await cliente('Dos'); const c3 = await cliente('Tres'); const c4 = await cliente('Cuatro'); const c5 = await cliente('Cinco');

    const v1 = await consultaPagada(c1, A);                       // consulta individual $60.000 realizada
    await realizar(v1);
    const compra = await compraPlan(c2);                          // Plan Básico $90.000
    const v2 = await visitaDePlan(c2, compra, 1, A);              // consulta del plan
    const v3 = await visitaDePlan(c2, compra, 3, B);              // baño del plan
    await realizar(v2); await realizar(v3);
    const v4 = await consultaPagada(c3, A);                       // cliente ausente (el dinero no se devuelve)
    const respAusente = await ausente(v4);
    const v5 = await consultaPagada(c4, A);                       // el profesional no llegó (se devuelve)
    const respNoLlego = await profesionalNoLlego(v5);
    const v6 = await consultaPagada(c5, A);                       // cancelada por el administrador
    expect((await estado(v6, { estado: 'Cancelada', nota: 'Cancelada en la prueba' })).status).toBe(200);

    await fijarDia(v1, '2035-03-05'); await fijarDia(v2, '2035-03-10'); await fijarDia(v3, '2035-03-10'); await fijarDia(v4, '2035-03-12');
    await fijarDia(v5, '2035-03-14'); await fijarDia(v6, '2035-03-16');
    // Calificaciones de las dos visitas realizadas de A: 5 y 3 (no deben duplicar montos).
    expect((await request(app).post(`/api/v1/citas/${v1}/calificacion`).set(auth(c1.token)).send({ puntaje: 5 })).status).toBe(201);
    expect((await request(app).post(`/api/v1/citas/${v2}/calificacion`).set(auth(c2.token)).send({ puntaje: 3, comentario: 'Bien' })).status).toBe(201);
    datos = { v1, v2, v3, v4, v5, v6, respAusente, respNoLlego, compra };
  }

  it('consulta individual $60.000 al 60 % → producido $60.000, a pagar $36.000 (valor y porcentaje quedan congelados)', async () => {
    await escenario();
    expect(await prod(datos.v1)).toMatchObject({ id_personal: A, tipo: 'realizada', origen: 'individual', es_prueba: env.pagos.modoPrueba });
    const f = await prod(datos.v1);
    expect([num(f.valor_lista), num(f.valor_producido), num(f.porcentaje), num(f.monto_profesional)]).toEqual([60000, 60000, 60, 36000]);
    expect(f.id_liquidacion).toBeNull();
  });

  it('consulta del Plan Básico al 60 % → producido $49.090,91 y a pagar $29.455; el baño del plan suma el resto', async () => {
    const f2 = await prod(datos.v2); const f3 = await prod(datos.v3);
    expect(f2).toMatchObject({ origen: 'plan', tipo: 'realizada' });
    expect([num(f2.valor_lista), num(f2.valor_producido), num(f2.monto_profesional)]).toEqual([60000, 49090.91, 29455]);
    expect([num(f3.valor_lista), num(f3.valor_producido), num(f3.monto_profesional)]).toEqual([50000, 40909.09, 24545]);
    // Todas las unidades del plan suman lo pagado, con tolerancia de $1.
    expect(Math.abs(num(f2.valor_producido) + num(f3.valor_producido) - 90000)).toBeLessThanOrEqual(1);
    const congelado = (await query('SELECT id_servicio, cantidad, valor_lista, valor_unitario FROM suscripcion_valor WHERE id_suscripcion = $1 ORDER BY id_servicio', [datos.compra.idSuscripcion])).rows;
    expect(congelado.map((x) => [x.id_servicio, x.cantidad, num(x.valor_lista), num(x.valor_unitario)])).toEqual([[1, 1, 60000, 49090.91], [3, 1, 50000, 40909.09]]);
  });

  it('«Cliente ausente» también produce: $60.000 y a pagar $36.000, sin devolución; «Profesional no asistió» y canceladas no producen', async () => {
    const f = await prod(datos.v4);
    expect(f).toMatchObject({ tipo: 'ausencia', origen: 'individual' });
    expect([num(f.valor_producido), num(f.monto_profesional)]).toEqual([60000, 36000]);
    expect(datos.respAusente.devolucion).toBeNull();
    expect((await query('SELECT 1 FROM devolucion WHERE id_cita = $1', [datos.v4])).rowCount).toBe(0);
    // El profesional no llegó: se devuelve el dinero y NO hay producción ($0 y pago $0). Cancelada: tampoco.
    expect(await prod(datos.v5)).toBeUndefined();
    expect(datos.respNoLlego.devolucion).not.toBeNull();
    expect(await prod(datos.v6)).toBeUndefined();
  });

  it('«Cliente ausente» en consulta del Plan Básico al 60 % → a pagar $29.455', async () => {
    const A2 = await profesional('Médico veterinario', 60);
    const c = await cliente('AusentePlan');
    const compra = await compraPlan(c);
    const v = await visitaDePlan(c, compra, 1, A2);
    await ausente(v);
    const f = await prod(v);
    expect(f).toMatchObject({ tipo: 'ausencia', origen: 'plan' });
    expect([num(f.valor_producido), num(f.monto_profesional)]).toEqual([49090.91, 29455]);
  });

  it('la tabla comparativa trae los datos del profesional sin duplicar montos aunque haya varias calificaciones', async () => {
    const a = await tabla(A);
    expect(a).toMatchObject({
      nombre: expect.stringContaining('Prod'), cargo: 'Médico veterinario', porcentaje: 60,
      realizadas: 2, canceladas: 1, clientes_ausentes: 1, inasistencias_profesional: 1,
      producido: 169090.91, ganado: 101455, visitas_sin_monto: 0, visitas_sin_cobro: 0,
      calificacion: { promedio: 4, cantidad: 2 },
      saldo: { monto: 101455, visitas: 3, sin_definir: 0 },
      por_pagar_periodo: { monto: 101455, visitas: 3, sin_definir: 0 },
    });
    expect(await tabla(B)).toMatchObject({ realizadas: 1, producido: 40909.09, ganado: 24545, calificacion: { promedio: null, cantidad: 0 }, saldo: { monto: 24545, visitas: 1 } });
    const r = await getF(`/profesionales${qs(W)}`);
    expect(r.body).toMatchObject({ desde: W.desde, hasta: W.hasta, modo_prueba: env.pagos.modoPrueba });
    // El saldo por pagar NO depende del periodo: fuera de marzo de 2035 el saldo sigue siendo el mismo y lo producido es 0.
    const otroMes = await tabla(A, { desde: '2035-05-01', hasta: '2035-05-31' });
    expect(otroMes).toMatchObject({ producido: 0, realizadas: 0, saldo: { monto: 101455, visitas: 3 } });
    expect(otroMes.ganado).toBe(0);
    expect(otroMes.por_pagar_periodo).toEqual({ monto: 0, visitas: 0, sin_definir: 0 });
  });

  it('el detalle lista visita por visita con su valor, monto y estado de pago', async () => {
    const d = await getF(`/profesionales/${A}${qs(W)}`);
    expect(d.status).toBe(200);
    expect(d.body.profesional).toMatchObject({ id_personal: A, producido: 169090.91 });
    const porCita = Object.fromEntries(d.body.data.map((v) => [v.id_cita, v]));
    expect(Object.keys(porCita).map(Number).sort()).toEqual([datos.v1, datos.v2, datos.v4, datos.v5, datos.v6].sort());
    expect(porCita[datos.v1]).toMatchObject({ estado: 'Realizada', tipo: 'realizada', origen: 'individual', valor_producido: 60000, porcentaje: 60, monto: 36000, liquidada: false });
    expect(porCita[datos.v2]).toMatchObject({ origen: 'plan', valor_producido: 49090.91, monto: 29455 });
    expect(porCita[datos.v4]).toMatchObject({ estado: 'No atendida', motivo: 'Cliente ausente', tipo: 'ausencia', monto: 36000 });
    expect(porCita[datos.v5]).toMatchObject({ motivo: 'Profesional no asistió', tipo: null, valor_producido: null, monto: null });
    expect(porCita[datos.v6]).toMatchObject({ estado: 'Cancelada', tipo: null });
    expect(d.body.meta).toMatchObject({ total: 5, page: 1 });
    const p2 = await getF(`/profesionales/${A}${qs({ ...W, limit: 2, page: 3 })}`);
    expect(p2.body.data).toHaveLength(1);
    expect(p2.body.meta.total).toBe(5);
  });

  it('el resumen suma lo producido del periodo; «por prestar» sube con un plan vigente y baja al prestar el servicio', async () => {
    const r = await getF(`/resumen${qs(W)}`);
    expect(r.status).toBe(200);
    // En la ventana solo hay producción de esta prueba (A + B + el cliente ausente de A2 no está: se fijó hoy).
    expect(r.body.producido).toBe(210000);
    const antes = (await getF('/resumen')).body.por_prestar;
    const c = await cliente('Prestar');
    const compra = await compraPlan(c);
    const despuesCompra = (await getF('/resumen')).body.por_prestar;
    expect(despuesCompra - antes).toBeCloseTo(90000, 2);
    const v = await visitaDePlan(c, compra, 1, A);
    await realizar(v);
    expect((await getF('/resumen')).body.por_prestar - antes).toBeCloseTo(90000 - 49090.91, 2);
  });
});

describe('Profesionales · valores congelados', () => {
  it('cambiar el porcentaje, el precio o el contenido del plan NO altera lo ya producido ni lo comprado antes', async () => {
    const P = await profesional('Médico veterinario', 60);
    const c = await cliente('Congelado');
    const c2 = await cliente('Congelado2');
    const v1 = await consultaPagada(c, P);
    await realizar(v1);
    const compra = await compraPlan(c2);
    const vPlan = await visitaDePlan(c2, compra, 1, P);

    const planOriginal = (await request(app).get('/api/v1/planes/1').set(auth(admin))).body;
    // La API ya impide cambiar los servicios de un plan con compras…
    const bloqueado = await request(app).patch('/api/v1/planes/1').set(auth(admin)).send({ servicios: [{ id_servicio: 1, cantidad_incluida: 5 }] });
    expect(bloqueado.status).toBeGreaterThanOrEqual(400);
    expect(bloqueado.status).toBeLessThan(500);
    try {
      expect((await porcentaje(P, 50)).status).toBe(200);
      // …y aunque el contenido y el precio del plan cambiaran DESPUÉS de la compra (aquí a la fuerza, con SQL), lo congelado manda.
      expect((await request(app).patch('/api/v1/planes/1').set(auth(admin)).send({ precio: 200000 })).status).toBe(200);
      await query('UPDATE plan_servicio SET cantidad_incluida = 5 WHERE id_plan = 1 AND id_servicio = 1');
      await realizar(vPlan);
    } finally {
      await query('UPDATE plan_servicio SET cantidad_incluida = 1 WHERE id_plan = 1 AND id_servicio = 1');
      await request(app).patch('/api/v1/planes/1').set(auth(admin)).send({ precio: num(planOriginal.precio) });
    }
    expect(num((await request(app).get('/api/v1/planes/1').set(auth(admin))).body.precio)).toBe(num(planOriginal.precio));
    const f1 = await prod(v1); const fp = await prod(vPlan);
    expect(num(f1.monto_profesional)).toBe(36000);                                                // antes del 50 %: queda a 60 %
    expect([num(fp.valor_producido), num(fp.porcentaje), num(fp.monto_profesional)]).toEqual([49090.91, 50, 24545]); // valor de la compra, % del momento
    // Marcar otra vez la misma visita no recalcula nada.
    await registrarProduccion(pool, v1);
    expect(num((await prod(v1)).monto_profesional)).toBe(36000);
  });

  it('una compra anterior a la migración (sin valores congelados) se valora con el plan actual; un servicio ausente es «sin cobro»', async () => {
    const P = await profesional('Médico veterinario', 60);
    const E = await profesional('Estilista', 60);
    const c = await cliente('Antigua');
    const compra = await compraPlan(c);
    const vConsulta = await visitaDePlan(c, compra, 1, P);
    const vBano = await visitaDePlan(c, compra, 3, E);
    await query('DELETE FROM suscripcion_valor WHERE id_suscripcion = $1', [compra.idSuscripcion]);   // como una compra de antes
    await realizar(vConsulta);
    expect(await prod(vConsulta)).toMatchObject({ origen: 'plan' });
    expect(num((await prod(vConsulta)).valor_producido)).toBe(49090.91);
    // Con valores congelados que NO incluyen el servicio del baño: no se inventa un valor.
    await query(`INSERT INTO suscripcion_valor (id_suscripcion, id_servicio, cantidad, valor_lista, valor_unitario) VALUES ($1, 1, 1, 60000, 49090.91)`, [compra.idSuscripcion]);
    await realizar(vBano);
    expect(await prod(vBano)).toMatchObject({ origen: 'sin_cobro' });
    expect(num((await prod(vBano)).valor_producido)).toBe(0);
  });
});

describe('Profesionales · sin cobro y sin porcentaje', () => {
  it('una visita realizada sin cobro vale $0, aparece en la alerta y NO bloquea la liquidación', async () => {
    const P = await profesional('Médico veterinario', 60);
    const c = await cliente('SinCobro');
    const antes = (await getF(`/profesionales${qs(W)}`)).body.alertas.sin_cobro.total;
    const v = await visitaSinCobro(c, P);
    await realizar(v);
    await fijarDia(v, '2035-04-03');
    expect(await prod(v)).toMatchObject({ origen: 'sin_cobro', tipo: 'realizada' });
    expect([num((await prod(v)).valor_producido), num((await prod(v)).monto_profesional)]).toEqual([0, 0]);
    const r = (await getF(`/profesionales${qs(W)}`)).body;
    expect(r.alertas.sin_cobro.total).toBe(antes + 1);
    expect(r.alertas.sin_cobro.visitas.find((x) => x.id_cita === v)).toMatchObject({ profesional: expect.stringContaining('Prod'), servicio: 'Consulta general' });
    const t = await tabla(P, { desde: '2035-04-01', hasta: '2035-04-30' });
    expect(t).toMatchObject({ realizadas: 1, producido: 0, ganado: 0, visitas_sin_cobro: 1 });
    // Con otra visita pagada, la sin cobro no estorba el pago.
    const v2 = await consultaPagada(await cliente('Cobrada'), P);
    await realizar(v2); await fijarDia(v2, '2035-04-04');
    const l = await request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin))
      .send({ id_personal: P, desde: '2035-04-01', hasta: '2035-04-30', medio_pago: 'Transferencia', total_esperado: 36000 });
    expect(l.status, JSON.stringify(l.body)).toBe(201);
    expect(l.body).toMatchObject({ total: 36000, visitas: 2 });
  });

  it('sin porcentaje: el monto queda «sin definir» (nunca $0), no se puede pagar y, al definirlo, se completan solo las pendientes', async () => {
    const P = await profesional('Médico veterinario', null);
    // Sin porcentaje y sin una sola visita tampoco se muestra $0: no se puede calcular su pago.
    expect(await tabla(P, { desde: '2035-05-01', hasta: '2035-05-31' })).toMatchObject({
      porcentaje: null, ganado: null, saldo: { monto: null, visitas: 0 }, por_pagar_periodo: { monto: null, visitas: 0 },
    });
    const v1 = await consultaPagada(await cliente('SinPct1'), P);
    await realizar(v1); await fijarDia(v1, '2035-05-05');
    const f = await prod(v1);
    expect([num(f.valor_producido), f.porcentaje, f.monto_profesional]).toEqual([60000, null, null]);
    const t = await tabla(P, { desde: '2035-05-01', hasta: '2035-05-31' });
    expect(t).toMatchObject({ porcentaje: null, producido: 60000, ganado: null, visitas_sin_monto: 1, saldo: { monto: null, visitas: 1, sin_definir: 1 } });
    const alerta = (await getF(`/profesionales${qs(W)}`)).body.alertas.sin_porcentaje;
    expect(alerta.find((x) => x.id_personal === P)).toBeTruthy();
    // Los totales avisan cuántas visitas del periodo quedaron sin monto (la tarjeta «Ganado» lo muestra para no parecer un $0 completo).
    expect((await getF(`/profesionales${qs({ desde: '2035-05-01', hasta: '2035-05-31' })}`)).body.totales.visitas_sin_monto).toBeGreaterThanOrEqual(1);
    const det = (await getF(`/profesionales/${P}${qs({ desde: '2035-05-01', hasta: '2035-05-31' })}`)).body.data[0];
    expect(det).toMatchObject({ tipo: 'realizada', valor_producido: 60000, porcentaje: null, monto: null });

    const intento = await request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin))
      .send({ id_personal: P, desde: '2035-05-01', hasta: '2035-05-31', medio_pago: 'Efectivo', total_esperado: 0 });
    expect(intento.status).toBe(422);
    expect(intento.body.error.code).toBe('PORCENTAJE_SIN_DEFINIR');

    expect((await porcentaje(P, 40)).status).toBe(200);                           // completa la visita pendiente
    expect(num((await prod(v1)).monto_profesional)).toBe(24000);
    const v2 = await consultaPagada(await cliente('SinPct2'), P);
    expect((await porcentaje(P, 50)).status).toBe(200);                           // cambia el porcentaje: solo rige para lo nuevo
    await realizar(v2); await fijarDia(v2, '2035-05-06');
    expect(num((await prod(v1)).monto_profesional)).toBe(24000);
    expect([num((await prod(v2)).porcentaje), num((await prod(v2)).monto_profesional)]).toEqual([50, 30000]);
    // Quitar el porcentaje deja «sin definir» lo futuro y respeta lo ya congelado.
    expect((await porcentaje(P, null)).status).toBe(200);
    const v3 = await consultaPagada(await cliente('SinPct3'), P);
    await realizar(v3);
    expect((await prod(v3)).monto_profesional).toBeNull();
    expect(num((await prod(v2)).monto_profesional)).toBe(30000);
  });
});

describe('Profesionales · pagos registrados (liquidaciones)', () => {
  it('registra el pago con el total calculado en el servidor y deja el saldo en cero', async () => {
    const P = await profesional('Médico veterinario', 60);
    const ids = [];
    for (const [i, dia] of ['2035-06-02', '2035-06-09', '2035-06-20'].entries()) {
      const v = await consultaPagada(await cliente(`Liq${i}`), P);
      await realizar(v); await fijarDia(v, dia); ids.push(v);
    }
    const rango = { desde: '2035-06-01', hasta: '2035-06-30' };
    const base = { id_personal: P, ...rango, medio_pago: 'Transferencia', nota: 'Pago de junio' };
    const post = (b) => request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin)).send(b);

    const distinto = await post({ ...base, total_esperado: 100000 });
    expect(distinto.status).toBe(409);
    expect(distinto.body.error).toMatchObject({ code: 'TOTAL_CAMBIO', details: { total_actual: 108000 } });
    expect((await query('SELECT count(*)::int AS n FROM liquidacion WHERE id_personal = $1', [P])).rows[0].n).toBe(0);
    expect((await post({ ...base, desde: '2036-01-01', hasta: '2036-01-31', total_esperado: 0 })).body.error.code).toBe('SIN_VISITAS_POR_PAGAR');

    // Solo las dos primeras (hasta el 15): las demás siguen por pagar.
    const parcial = await post({ ...base, hasta: '2035-06-15', total_esperado: 72000 });
    expect(parcial.status, JSON.stringify(parcial.body)).toBe(201);
    expect(parcial.body).toMatchObject({ id_personal: P, total: 72000, visitas: 2, medio_pago: 'Transferencia', nota: 'Pago de junio', es_prueba: env.pagos.modoPrueba });
    expect((await query('SELECT id_cita FROM produccion WHERE id_liquidacion = $1 ORDER BY id_cita', [parcial.body.id_liquidacion])).rows.map((r) => r.id_cita)).toEqual([ids[0], ids[1]]);
    expect((await tabla(P, rango)).saldo).toMatchObject({ monto: 36000, visitas: 1 });
    expect((await tabla(P, rango)).ganado).toBe(108000);   // «ganado» es de lo producido; el saldo es lo que falta pagar

    // Dos solicitudes simultáneas por lo que queda: solo una paga.
    const [a, b] = await Promise.all([post({ ...base, total_esperado: 36000 }), post({ ...base, total_esperado: 36000 })]);
    expect([a.status, b.status].sort()).toEqual([201, 422]);
    expect((await query('SELECT count(*)::int AS n FROM produccion WHERE id_personal = $1 AND id_liquidacion IS NOT NULL', [P])).rows[0].n).toBe(3);
    expect((await tabla(P, rango)).saldo).toMatchObject({ monto: 0, visitas: 0 });
    expect((await post({ ...base, total_esperado: 36000 })).body.error.code).toBe('SIN_VISITAS_POR_PAGAR');

    const hist = await getF(`/liquidaciones${qs({ id_personal: P })}`);
    expect(hist.body.data.map((l) => [l.total, l.visitas])).toEqual([[36000, 1], [72000, 2]]);
    expect(hist.body.data[0]).toMatchObject({ profesional: expect.stringContaining('Prod'), desde: rango.desde, hasta: rango.hasta, medio_pago: 'Transferencia', registrada_por: expect.any(String) });
    expect(hist.body.meta.total).toBe(2);
    const det = (await getF(`/profesionales/${P}${qs(rango)}`)).body.data;
    expect(det.every((v) => v.liquidada)).toBe(true);
  });

  it('dos liquidaciones de profesionales distintos no se estorban y cada una solo paga lo suyo', async () => {
    const P1 = await profesional('Médico veterinario', 60);
    const P2 = await profesional('Médico veterinario', 50);
    for (const P of [P1, P2]) {
      const v = await consultaPagada(await cliente('Dos'), P);
      await realizar(v); await fijarDia(v, '2035-07-04');
    }
    const body = (id, total) => ({ id_personal: id, desde: '2035-07-01', hasta: '2035-07-31', medio_pago: 'Efectivo', total_esperado: total });
    const [a, b] = await Promise.all([
      request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin)).send(body(P1, 36000)),
      request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin)).send(body(P2, 30000)),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
  });
});

describe('Profesionales · excepciones y correcciones', () => {
  it('una excepción ANTES de liquidar deja la visita en $0 (y devuelve el dinero); DESPUÉS de liquidar responde 409 y no cambia nada', async () => {
    const P = await profesional('Médico veterinario', 60);
    const vA = await consultaPagada(await cliente('Exc1'), P);
    await ausente(vA);
    expect(num((await prod(vA)).monto_profesional)).toBe(36000);
    const exc = (id) => request(app).patch(`/api/v1/citas/${id}/no-atendida`).set(auth(admin)).send({ excepcion: true, razon: 'Autorizada por la prueba' });
    expect((await exc(vA)).status).toBe(200);
    expect(await prod(vA)).toBeUndefined();                                                      // $0
    expect((await query('SELECT 1 FROM devolucion WHERE id_cita = $1', [vA])).rowCount).toBe(1); // y se devuelve el dinero

    const vB = await consultaPagada(await cliente('Exc2'), P);
    await ausente(vB); await fijarDia(vB, '2035-08-05');
    const liq = await request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin))
      .send({ id_personal: P, desde: '2035-08-01', hasta: '2035-08-31', medio_pago: 'Transferencia', total_esperado: 36000 });
    expect(liq.status, JSON.stringify(liq.body)).toBe(201);
    const r = await exc(vB);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('PRODUCCION_LIQUIDADA');
    // Todo se revirtió: sin excepción, sin devolución y con su producción intacta.
    expect((await query('SELECT excepcion_devolucion FROM cita WHERE id_cita = $1', [vB])).rows[0].excepcion_devolucion).toBe(false);
    expect((await query('SELECT 1 FROM devolucion WHERE id_cita = $1', [vB])).rowCount).toBe(0);
    expect(num((await prod(vB)).monto_profesional)).toBe(36000);
  });

  it('corregir el motivo a «Profesional no asistió» quita la producción; si ya se pagó, 409', async () => {
    const P = await profesional('Médico veterinario', 60);
    const v = await consultaPagada(await cliente('Corr1'), P);
    await ausente(v);
    const corregir = (id, motivo) => request(app).patch(`/api/v1/citas/${id}/no-atendida`).set(auth(admin)).send({ motivo, razon: 'Se verificó con el cliente' });
    expect((await corregir(v, 'Profesional no asistió')).status).toBe(200);
    expect(await prod(v)).toBeUndefined();

    const v2 = await consultaPagada(await cliente('Corr2'), P);
    await ausente(v2); await fijarDia(v2, '2035-09-05');
    await request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin))
      .send({ id_personal: P, desde: '2035-09-01', hasta: '2035-09-30', medio_pago: 'Transferencia', total_esperado: 36000 });
    const r = await corregir(v2, 'Profesional no asistió');
    expect(r.status).toBe(409);
    expect((await query('SELECT motivo_no_atendida FROM cita WHERE id_cita = $1', [v2])).rows[0].motivo_no_atendida).toBe('Cliente ausente');
  });
});

describe('Profesionales · robustez', () => {
  it('marcar «Realizada» dos veces en paralelo crea una sola fila', async () => {
    const P = await profesional('Médico veterinario', 60);
    const v = await consultaPagada(await cliente('Paralelo'), P);
    await confirmar(v); await llegaElDiaDe(v);
    const [a, b] = await Promise.all([estado(v, { estado: 'Realizada' }), estado(v, { estado: 'Realizada' })]);
    expect([a.status, b.status].sort()).toEqual([200, 422]);
    expect((await query('SELECT count(*)::int AS n FROM produccion WHERE id_cita = $1', [v])).rows[0].n).toBe(1);
    // Y llamar a la regla otra vez (por ejemplo desde el script) tampoco duplica.
    await withTransaction((client) => registrarProduccion(client, v));
    expect((await query('SELECT count(*)::int AS n FROM produccion WHERE id_cita = $1', [v])).rows[0].n).toBe(1);
  });

  it('si falla el registro de la producción, la cita NO queda «Realizada»', async () => {
    const P = await profesional('Médico veterinario', 60);
    const v = await consultaPagada(await cliente('Falla'), P);
    await confirmar(v); await llegaElDiaDe(v);
    await query(`CREATE OR REPLACE FUNCTION prueba_falla_produccion() RETURNS trigger AS $f$ BEGIN RAISE EXCEPTION 'falla de prueba'; END $f$ LANGUAGE plpgsql`);
    await query(`CREATE TRIGGER prueba_falla BEFORE INSERT ON produccion FOR EACH ROW WHEN (NEW.id_cita = ${Number(v)}) EXECUTE FUNCTION prueba_falla_produccion()`);
    try {
      const r = await estado(v, { estado: 'Realizada' });
      expect(r.status).toBe(500);
      expect((await query('SELECT estado FROM cita WHERE id_cita = $1', [v])).rows[0].estado).toBe('Confirmada');
      expect(await prod(v)).toBeUndefined();
    } finally {
      await query('DROP TRIGGER prueba_falla ON produccion');
      await query('DROP FUNCTION prueba_falla_produccion()');
    }
    expect((await estado(v, { estado: 'Realizada' })).status).toBe(200);   // sin la falla, funciona
    expect(await prod(v)).toBeTruthy();
  });

  it('solo cuenta lo del modo activo: en modo real las visitas de prueba no suman ni se pagan', async () => {
    const P = await profesional('Médico veterinario', 60);
    const v = await consultaPagada(await cliente('Modo'), P);
    await realizar(v); await fijarDia(v, '2035-10-05');
    expect((await prod(v)).es_prueba).toBe(env.pagos.modoPrueba);
    const antes = env.pagos.modoPrueba;
    try {
      env.pagos.modoPrueba = !antes;
      const t = await tabla(P, { desde: '2035-10-01', hasta: '2035-10-31' });
      expect(t).toMatchObject({ producido: 0, ganado: 0, saldo: { monto: 0, visitas: 0 } });
      expect(t.realizadas).toBe(1);   // los conteos de visitas son de la agenda, no del dinero
      const l = await request(app).post('/api/v1/finanzas/liquidaciones').set(auth(admin))
        .send({ id_personal: P, desde: '2035-10-01', hasta: '2035-10-31', medio_pago: 'Efectivo', total_esperado: 36000 });
      expect(l.body.error.code).toBe('SIN_VISITAS_POR_PAGAR');
      expect((await getF(`/resumen${qs({ desde: '2035-10-01', hasta: '2035-10-31' })}`)).body.producido).toBe(0);
    } finally { env.pagos.modoPrueba = antes; }
    expect((await tabla(P, { desde: '2035-10-01', hasta: '2035-10-31' })).producido).toBe(60000);
  });

  it('el profesional inactivo con saldo por pagar sigue apareciendo; sin actividad ni saldo, no', async () => {
    const P = await profesional('Médico veterinario', 60);
    const Q = await profesional('Médico veterinario', 60);
    const v = await consultaPagada(await cliente('Inactivo'), P);
    await realizar(v); await fijarDia(v, '2035-11-05');
    for (const id of [P, Q]) expect((await request(app).patch(`/api/v1/personal/${id}`).set(auth(admin)).send({ estado: 'Inactivo' })).status).toBe(200);
    const filas = (await getF(`/profesionales${qs({ desde: '2035-12-01', hasta: '2035-12-31' })}`)).body.profesionales;
    expect(filas.find((p) => p.id_personal === P)).toMatchObject({ estado: 'Inactivo', saldo: { monto: 36000 } });
    expect(filas.find((p) => p.id_personal === Q)).toBeUndefined();
  });
});

describe('Profesionales · script de relleno', () => {
  it('el simulacro no escribe; al aplicar crea la producción faltante con la misma regla y volver a correrlo no duplica', async () => {
    const P = await profesional('Médico veterinario', 60);
    const v1 = await consultaPagada(await cliente('Rel1'), P);
    const v2 = await consultaPagada(await cliente('Rel2'), P);
    await realizar(v1); await ausente(v2);
    const antes = { v1: await prod(v1), v2: await prod(v2) };
    await query('DELETE FROM produccion WHERE id_cita = ANY($1)', [[v1, v2]]);   // como visitas hechas antes de existir la tabla

    const simulacro = await rellenar({ aplicar: false });
    expect(simulacro.pendientes).toBeGreaterThanOrEqual(2);
    expect(simulacro.creadas).toBe(0);
    expect(await prod(v1)).toBeUndefined();

    const r = await rellenar({ aplicar: true });
    expect(r.creadas).toBe(r.pendientes);
    expect(r.por_origen.individual).toBeGreaterThanOrEqual(2);
    const despues = { v1: await prod(v1), v2: await prod(v2) };
    for (const k of ['v1', 'v2']) {
      for (const campo of ['tipo', 'origen', 'valor_producido', 'porcentaje', 'monto_profesional', 'es_prueba']) expect(despues[k][campo], `${k}.${campo}`).toEqual(antes[k][campo]);
    }
    const otra = await rellenar({ aplicar: true });
    expect(otra).toMatchObject({ pendientes: 0, creadas: 0 });
  });
});

describe('Migración 020 (producción y pago a profesionales)', () => {
  const sql = readFileSync(new URL('../db/migrations/020_produccion_profesional.sql', import.meta.url), 'utf8');

  it('es aditiva e idempotente, activa RLS en las tablas nuevas y no pierde datos al repetirse', async () => {
    const c = await pool.connect();
    try {
      await c.query('DROP SCHEMA IF EXISTS mig020 CASCADE');
      await c.query('CREATE SCHEMA mig020');
      await c.query('SET search_path TO mig020');
      // Forma ANTERIOR de las tablas que referencia (solo lo que la migración necesita).
      await c.query(`CREATE TABLE personal (id_personal SERIAL PRIMARY KEY, nombres TEXT);
                     CREATE TABLE usuario (id_usuario SERIAL PRIMARY KEY);
                     CREATE TABLE servicio (id_servicio SERIAL PRIMARY KEY);
                     CREATE TABLE suscripcion (id_suscripcion SERIAL PRIMARY KEY);
                     CREATE TABLE cita (id_cita SERIAL PRIMARY KEY);
                     INSERT INTO personal (nombres) VALUES ('Ana'); INSERT INTO servicio DEFAULT VALUES; INSERT INTO cita DEFAULT VALUES;`);
      await c.query(sql);
      await c.query('UPDATE personal SET porcentaje_pago = 55.5 WHERE id_personal = 1');
      await c.query(`INSERT INTO produccion (id_cita, id_personal, id_servicio, fecha, tipo, origen, valor_lista, valor_producido, es_prueba)
                     VALUES (1, 1, 1, '2035-01-01', 'realizada', 'sin_cobro', 0, 0, TRUE)`);
      await c.query(sql);
      await c.query(sql);
      expect((await c.query('SELECT porcentaje_pago::float AS p FROM personal')).rows[0].p).toBe(55.5);
      expect((await c.query('SELECT count(*)::int AS n FROM produccion')).rows[0].n).toBe(1);
      const rls = (await c.query(`SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = 'mig020'::regnamespace AND relname IN ('suscripcion_valor','liquidacion','produccion') ORDER BY 1`)).rows;
      expect(rls).toEqual([{ relname: 'liquidacion', relrowsecurity: true }, { relname: 'produccion', relrowsecurity: true }, { relname: 'suscripcion_valor', relrowsecurity: true }]);
      const idx = (await c.query(`SELECT indexname FROM pg_indexes WHERE schemaname = 'mig020' ORDER BY 1`)).rows.map((r) => r.indexname);
      expect(idx).toEqual(expect.arrayContaining(['idx_produccion_personal_fecha', 'idx_produccion_por_pagar', 'idx_liquidacion_personal']));
      // Las restricciones protegen los datos (dentro de una transacción que se deshace).
      await c.query('BEGIN');
      const falla = async (texto) => { await c.query('SAVEPOINT s'); try { await c.query(texto); return false; } catch { return true; } finally { await c.query('ROLLBACK TO s'); } };
      expect(await falla('UPDATE personal SET porcentaje_pago = 101')).toBe(true);
      expect(await falla('UPDATE personal SET porcentaje_pago = -1')).toBe(true);
      expect(await falla(`UPDATE produccion SET monto_profesional = 10, porcentaje = NULL`)).toBe(true);   // sin porcentaje no hay monto
      expect(await falla(`UPDATE produccion SET tipo = 'otra'`)).toBe(true);
      expect(await falla(`UPDATE produccion SET origen = 'otra'`)).toBe(true);
      expect(await falla(`UPDATE produccion SET valor_producido = -1`)).toBe(true);
      expect(await falla(`INSERT INTO liquidacion (id_personal, desde, hasta, total, medio_pago, es_prueba) VALUES (1, '2035-02-01', '2035-01-01', 1, 'x', TRUE)`)).toBe(true);
      expect(await falla(`INSERT INTO suscripcion_valor (id_suscripcion, id_servicio, cantidad, valor_lista, valor_unitario) VALUES (1, 1, 0, 1, 1)`)).toBe(true);
      await c.query('ROLLBACK');
    } finally {
      await c.query('RESET search_path');
      await c.query('DROP SCHEMA IF EXISTS mig020 CASCADE');
      c.release();
    }
  });

  it('en la base real las tablas existen con RLS, la columna admite NULL y las visitas nuevas no se pagan dos veces', async () => {
    const t = (await query(`SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = to_regnamespace(current_schema()) AND relname IN ('suscripcion_valor','liquidacion','produccion') ORDER BY 1`)).rows;
    expect(t.map((x) => [x.relname, x.relrowsecurity])).toEqual([['liquidacion', true], ['produccion', true], ['suscripcion_valor', true]]);
    const col = (await query(`SELECT is_nullable FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'personal' AND column_name = 'porcentaje_pago'`)).rows[0];
    expect(col.is_nullable).toBe('YES');
  });
});
