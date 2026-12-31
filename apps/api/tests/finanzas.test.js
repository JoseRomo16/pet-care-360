import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, loginClienteDemo, crearHuecos } from './helpers.js';
import { readFileSync } from 'node:fs';
import { closePool, pool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { celdaTexto, celdaNumero, aCsv } from '../src/modules/finanzas/csv.js';

// Finanzas PR 1 (spec features/10-finanzas.md): cuánto entró, cuánto se devolvió y quién compró cada plan.
// La base se comparte con las demás pruebas: cada escenario usa una ventana de fechas PROPIA (años lejanos) a la que se mueven
// solo SUS pagos con SQL, así que los totales de esa ventana son solo de la prueba y se pueden afirmar exactos.
afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const get = (ruta, token) => request(app).get(`/api/v1/finanzas${ruta}`).set(auth(token));
const hueco = crearHuecos(960);          // visitas pagadas por separado (sin plan): lejos en el tiempo
const huecoPlan = crearHuecos(12);       // visitas con plan: dentro de la vigencia de 30 días
const num = (x) => Number(x);

async function cliente(nombreMascota = 'Rocky') {
  const { token, usuario } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: nombreMascota, especie: 'Canino', sexo: 'M' });
  expect(m.status, JSON.stringify(m.body)).toBe(201);
  return { token, correo: usuario.correo, idMascota: m.body.id_mascota };
}

/** Consulta de Carlos pagada individualmente con la pasarela simulada. `resultado`: aprobado | rechazado | pendiente. */
async function pagoCita(c, resultado = 'aprobado') {
  const r = await request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token))
    .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', ...hueco() });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  if (resultado !== 'pendiente') {
    const s = await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado });
    expect(s.status, JSON.stringify(s.body)).toBe(200);
  }
  return { idPago: r.body.pago.id_pago, idCita: r.body.cita.id_cita, ref: r.body.pago.referencia };
}

/** Compra el plan 1 (Básico: 1 consulta + 1 baño, $90.000, 30 días) y aprueba el pago. */
async function compraPlan(c, idPlan = 1) {
  const r = await request(app).post('/api/v1/pagos/checkout').set(auth(c.token)).send({ id_mascota: c.idMascota, id_plan: idPlan, medio_pago: 'Tarjeta' });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  const s = await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  return { idPago: r.body.pago.id_pago, idSuscripcion: r.body.pago.id_suscripcion, ref: r.body.pago.referencia };
}

/** Mueve un pago a un instante concreto (hora de Bogotá, `-05`) para controlar el día en que cuenta. */
const fijarPago = (idPago, instante) => query(
  `UPDATE pago SET fecha_pago = $2::timestamptz, fecha_actualizacion = $2::timestamptz WHERE id_pago = $1`, [idPago, `${instante}-05`]);

/** Cancela la cita pagada (el cliente) y la administración marca la devolución como hecha; luego se fija cuándo se procesó. */
async function devolver(c, pago, admin, instante) {
  const can = await request(app).patch(`/api/v1/citas/${pago.idCita}/estado`).set(auth(c.token)).send({ estado: 'Cancelada' });
  expect(can.status, JSON.stringify(can.body)).toBe(200);
  const id = can.body.devolucion.id_devolucion;
  const ok = await request(app).patch(`/api/v1/devoluciones/${id}/devuelta`).set(auth(admin)).send({ nota: 'Devuelta por transferencia en la prueba' });
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  await query(`UPDATE devolucion SET fecha_proceso = $2::timestamptz WHERE id_devolucion = $1`, [id, `${instante}-05`]);
  return id;
}

describe('Finanzas · permisos y validación', () => {
  it('solo el Administrador: Cliente y Personal 403, sin sesión 401, en las cuatro rutas', async () => {
    const cli = (await loginClienteDemo()).token ?? (await loginClienteDemo());
    const per = await loginPersonal();
    for (const ruta of ['/resumen', '/movimientos', '/movimientos.csv', '/planes']) {
      expect((await get(ruta, cli)).status, `cliente ${ruta}`).toBe(403);
      expect((await get(ruta, per)).status, `personal ${ruta}`).toBe(403);
      expect((await request(app).get(`/api/v1/finanzas${ruta}`)).status, `anónimo ${ruta}`).toBe(401);
    }
  });

  it('un rango inválido o filtros desconocidos dan 400', async () => {
    const admin = await loginAdmin();
    for (const q of ['?desde=2034-06-10&hasta=2034-06-01', '?desde=2034-01-01&hasta=2035-06-01', '?desde=ayer', '?desde=2034-13-40', '?hasta=2034-02-30', '?otro=1']) {
      expect((await get(`/resumen${q}`, admin)).status, q).toBe(400);
      expect((await get(`/movimientos${q}`, admin)).status, q).toBe(400);
      expect((await get(`/movimientos.csv${q}`, admin)).status, q).toBe(400);
    }
    for (const q of ['?tipo=otro', '?origen=otro', '?medio_pago=Bitcoin', '?estado=Inventado', '?limit=101', '?limit=0', '?page=0', '?page=abc']) {
      expect((await get(`/movimientos${q}`, admin)).status, q).toBe(400);
    }
    for (const q of ['?estado=Pendiente', '?id_plan=0', '?vence_en_dias=-1', '?limit=500']) {
      expect((await get(`/planes${q}`, admin)).status, q).toBe(400);
    }
    // 366 días exactos sí; 367 no.
    expect((await get('/resumen?desde=2033-01-01&hasta=2033-12-31', admin)).status).toBe(200);
    expect((await get('/resumen?desde=2032-01-01&hasta=2032-12-31', admin)).status).toBe(200); // 2032 es bisiesto: 366 días
    expect((await get('/resumen?desde=2032-01-01&hasta=2033-01-01', admin)).status).toBe(400);
  });
});

describe('Finanzas · ingresos del periodo', () => {
  // Ventana propia: junio de 2034. Todo lo que se fija en ella es de esta prueba.
  const W = { desde: '2034-06-01', hasta: '2034-06-30' };
  let admin;
  let datos;

  async function escenario() {
    admin = await loginAdmin();
    const c1 = await cliente('=1+1');           // nombre de mascota con fórmula: debe salir neutralizado en el CSV
    const c2 = await cliente('Firulais');
    const c3 = await cliente('Pelusa');
    const plan = await compraPlan(c1);          // $90.000 de plan
    const cita = await pagoCita(c2);            // $60.000 a las 23:30 de Bogotá del día 9
    const devuelta = await pagoCita(c3);        // $60.000 del día 8 devuelto el día 10
    const pendiente = await pagoCita(await cliente('Pendi'), 'pendiente');
    const rechazada = await pagoCita(await cliente('Rechi'), 'rechazado');
    await fijarPago(plan.idPago, '2034-06-10 12:00');
    await fijarPago(cita.idPago, '2034-06-09 23:30');
    await fijarPago(devuelta.idPago, '2034-06-08 10:00');
    await fijarPago(pendiente.idPago, '2034-06-12 09:00');
    await fijarPago(rechazada.idPago, '2034-06-13 09:00');
    const idDev = await devolver(c3, devuelta, admin, '2034-06-10 09:00');
    datos = { plan, cita, devuelta, pendiente, rechazada, idDev, c1, c2, c3 };
    const valores = (await query('SELECT id_pago, valor FROM pago WHERE id_pago = ANY($1)', [[plan.idPago, cita.idPago, devuelta.idPago]])).rows;
    const v = (id) => num(valores.find((x) => x.id_pago === id).valor);
    datos.valorPlan = v(plan.idPago);
    datos.valorCita = v(cita.idPago);
    datos.valorDevuelta = v(devuelta.idPago);
  }

  it('suma pagos aprobados y reembolsados, resta lo devuelto y deja fuera pendientes y rechazados', async () => {
    await escenario();
    const r = await get(`/resumen?desde=${W.desde}&hasta=${W.hasta}`, admin);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const { valorPlan, valorCita, valorDevuelta } = datos;
    expect(r.body).toMatchObject({ desde: W.desde, hasta: W.hasta, modo_prueba: true, granularidad: 'dia' });
    // Bruto = plan + cita + la devuelta (su pago quedó «Reembolsado» y SIGUE sumando: la devolución la resta aparte).
    expect(r.body.totales).toMatchObject({
      bruto: valorPlan + valorCita + valorDevuelta, devoluciones: valorDevuelta, neto: valorPlan + valorCita, cantidad_pagos: 3,
    });
    expect((await query('SELECT estado FROM pago WHERE id_pago = $1', [datos.devuelta.idPago])).rows[0].estado).toBe('Reembolsado');
    // Planes + citas = bruto.
    expect(r.body.desglose.por_origen).toEqual({ plan: valorPlan, cita: valorCita + valorDevuelta });
    expect(r.body.desglose.por_origen.plan + r.body.desglose.por_origen.cita).toBe(r.body.totales.bruto);
    expect(r.body.desglose.por_medio).toEqual([{ medio_pago: 'Tarjeta', bruto: r.body.totales.bruto }]);
  });

  it('la serie trae un punto por día con ceros, el pago de las 23:30 cuenta el día 9 y la suma da el neto', async () => {
    const r = await get(`/resumen?desde=${W.desde}&hasta=${W.hasta}`, admin);
    const { valorPlan, valorCita, valorDevuelta } = datos;
    expect(r.body.serie).toHaveLength(30);
    expect(r.body.serie[0]).toEqual({ fecha: '2034-06-01', bruto: 0, devoluciones: 0, neto: 0 });
    const dia = (d) => r.body.serie.find((p) => p.fecha === d);
    expect(dia('2034-06-09')).toMatchObject({ bruto: valorCita, neto: valorCita }); // 23:30 de Bogotá es el 9 aunque en UTC ya sea el 10
    expect(dia('2034-06-10')).toMatchObject({ bruto: valorPlan, devoluciones: valorDevuelta, neto: valorPlan - valorDevuelta });
    expect(dia('2034-06-08')).toMatchObject({ bruto: valorDevuelta, devoluciones: 0, neto: valorDevuelta }); // ayer del reembolso: +, hoy: −
    expect(r.body.serie.reduce((a, p) => a + p.neto, 0)).toBe(r.body.totales.neto);
    expect(dia('2034-06-12').bruto).toBe(0); // pendiente
    expect(dia('2034-06-13').bruto).toBe(0); // rechazado
  });

  it('el periodo anterior es de igual duración y se calcula con las mismas reglas; mayor a 92 días agrupa por mes', async () => {
    const r = await get(`/resumen?desde=${W.desde}&hasta=${W.hasta}`, admin);
    expect(r.body.anterior).toMatchObject({ desde: '2034-05-02', hasta: '2034-05-31', bruto: 0, devoluciones: 0, neto: 0, cantidad_pagos: 0 });
    // Un periodo cuyo «anterior» es el de la prueba: junio queda como anterior de julio (31 días → 2034-06-01..2034-06-30 son 30; se usa 30).
    const jul = await get('/resumen?desde=2034-07-01&hasta=2034-07-30', admin);
    expect(jul.body.anterior).toMatchObject({ desde: '2034-06-01', hasta: '2034-06-30', bruto: datos.valorPlan + datos.valorCita + datos.valorDevuelta });
    expect(jul.body.totales.bruto).toBe(0);
    const largo = await get('/resumen?desde=2034-04-01&hasta=2034-07-31', admin);
    expect(largo.body.granularidad).toBe('mes');
    expect(largo.body.serie.map((p) => p.fecha)).toEqual(['2034-04-01', '2034-05-01', '2034-06-01', '2034-07-01']);
    expect(largo.body.serie[2].neto).toBe(datos.valorPlan + datos.valorCita);
    expect(largo.body.serie.reduce((a, p) => a + p.neto, 0)).toBe(largo.body.totales.neto);
  });

  it('«por devolver» cuenta las devoluciones sin procesar (no restan) y no depende del periodo', async () => {
    const antes = num((await get(`/resumen?desde=${W.desde}&hasta=${W.hasta}`, admin)).body.totales.por_devolver);
    const c = await cliente();
    const p = await pagoCita(c);
    await fijarPago(p.idPago, '2034-06-20 10:00');
    const can = await request(app).patch(`/api/v1/citas/${p.idCita}/estado`).set(auth(c.token)).send({ estado: 'Cancelada' });
    expect(can.body.devolucion.estado).toBe('Pendiente manual');
    const monto = num(can.body.devolucion.monto);
    const d1 = await get(`/resumen?desde=${W.desde}&hasta=${W.hasta}`, admin);
    const d2 = await get('/resumen?desde=2034-01-01&hasta=2034-01-31', admin); // otro periodo: la deuda es la misma
    expect(num(d1.body.totales.por_devolver)).toBe(antes + monto);
    expect(d2.body.totales.por_devolver).toBe(d1.body.totales.por_devolver);
    // No resta del neto de junio: sigue en bruto (el pago no cambió de estado) y sin devolución procesada de esa cita.
    expect(d1.body.totales.devoluciones).toBe(datos.valorDevuelta);
  });

  it('movimientos: pagos y devoluciones con signo, ordenados por fecha; sin filtro de estado solo lo que compone el neto', async () => {
    const r = await get(`/movimientos?desde=${W.desde}&hasta=${W.hasta}&limit=100`, admin);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.meta).toEqual({ page: 1, limit: 100, total: 5 }); // plan, cita, devuelta + su devolución + la del «por devolver» (pago del día 20)
    const fechas = r.body.data.map((m) => m.fecha);
    expect([...fechas].sort().reverse()).toEqual(fechas);
    const dev = r.body.data.find((m) => m.tipo === 'devolucion');
    expect(dev).toMatchObject({ origen: 'cita', concepto: 'Consulta general', mascota: 'Pelusa', medio_pago: 'Tarjeta', estado: 'Procesada', monto: -datos.valorDevuelta });
    const plan = r.body.data.find((m) => m.id_pago === datos.plan.idPago);
    expect(plan).toMatchObject({ tipo: 'pago', origen: 'plan', concepto: 'Plan Básico', mascota: '=1+1', estado: 'Aprobado', monto: datos.valorPlan, referencia: datos.plan.ref });
    expect(r.body.data.some((m) => m.estado === 'Pendiente' || m.estado === 'Rechazado')).toBe(false);
    // Lo que suman los movimientos de junio (menos el pago del día 20, que es de otra prueba de este archivo) = neto.
    const suma = r.body.data.filter((m) => m.fecha < '2034-06-20').reduce((a, m) => a + m.monto, 0);
    expect(suma).toBe(datos.valorPlan + datos.valorCita);
  });

  it('movimientos: filtros por tipo, origen, medio y estado; Pendiente y Rechazado solo al filtrarlos y sin sumar', async () => {
    const q = (extra) => get(`/movimientos?desde=${W.desde}&hasta=${W.hasta}&limit=100${extra}`, admin);
    expect((await q('&tipo=devolucion')).body.data.map((m) => m.tipo)).toEqual(['devolucion']);
    const pagos = (await q('&tipo=pago')).body.data;
    expect(pagos.length).toBe(4);
    expect(pagos.every((m) => m.tipo === 'pago')).toBe(true);
    expect((await q('&origen=plan')).body.data.map((m) => m.id_pago)).toEqual([datos.plan.idPago]);
    expect((await q('&medio_pago=PSE')).body.meta.total).toBe(0);
    expect((await q('&estado=Reembolsado')).body.data.map((m) => m.id_pago)).toEqual([datos.devuelta.idPago]);
    expect((await q('&estado=Procesada')).body.data.map((m) => m.tipo)).toEqual(['devolucion']);
    expect((await q('&tipo=devolucion&estado=Aprobado')).body.meta.total).toBe(0);
    const pen = (await q('&estado=Pendiente')).body.data;
    expect(pen.map((m) => m.id_pago)).toEqual([datos.pendiente.idPago]);
    expect(pen[0]).toMatchObject({ tipo: 'pago', estado: 'Pendiente', monto: 60000 });
    expect((await q('&estado=Rechazado')).body.data.map((m) => m.id_pago)).toEqual([datos.rechazada.idPago]);
  });

  it('movimientos: paginación con total exacto', async () => {
    const p1 = await get(`/movimientos?desde=${W.desde}&hasta=${W.hasta}&limit=2&page=1`, admin);
    const p3 = await get(`/movimientos?desde=${W.desde}&hasta=${W.hasta}&limit=2&page=3`, admin);
    expect(p1.body.meta).toEqual({ page: 1, limit: 2, total: 5 });
    expect(p1.body.data).toHaveLength(2);
    expect(p3.body.data).toHaveLength(1);
  });

  it('CSV: BOM, «;», fórmulas neutralizadas, sin datos de contacto y la suma de «Monto» = neto', async () => {
    const r = await get(`/movimientos.csv?desde=${W.desde}&hasta=2034-06-19`, admin);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/text\/csv; charset=utf-8/);
    expect(r.headers['content-disposition']).toContain('attachment; filename="movimientos_2034-06-01_2034-06-19.csv"');
    const texto = r.text;
    expect(texto.charCodeAt(0)).toBe(0xFEFF);
    const filas = texto.slice(1).trim().split('\r\n');
    expect(filas[0]).toBe('Fecha;Tipo;Origen;Concepto;Cliente;Mascota;Medio de pago;Estado;Referencia;Monto');
    expect(filas).toHaveLength(5); // encabezado + plan, cita, devuelta y su devolución
    expect(texto).toContain(';"\'=1+1";'); // la fórmula quedó como texto, entre comillas
    expect(texto).not.toMatch(/;"?=1\+1/);
    const monto = (f) => Number(f.split(';').at(-1));
    expect(filas.slice(1).reduce((a, f) => a + monto(f), 0)).toBe(datos.valorPlan + datos.valorCita);
    const resumen = await get(`/resumen?desde=${W.desde}&hasta=2034-06-19`, admin);
    expect(filas.slice(1).reduce((a, f) => a + monto(f), 0)).toBe(resumen.body.totales.neto);
    for (const sensible of ['documento', 'Documento', 'Teléfono', 'telefono', 'Dirección', 'direccion', 'Correo', 'correo', '@demo.co']) {
      expect(texto, sensible).not.toContain(sensible);
    }
  });

  it('CSV: más de 10.000 movimientos responde 422 y pide acotar el rango', async () => {
    const c = await cliente();
    const { idSuscripcion } = await compraPlan(c);
    try {
      await query(
        `INSERT INTO pago (id_suscripcion, valor, medio_pago, estado, referencia, es_prueba, fecha_pago)
         SELECT $1, 1000, 'Tarjeta', 'Aprobado', 'FIN-' || g, TRUE, '2035-01-15 12:00-05'::timestamptz FROM generate_series(1, 10001) g`, [idSuscripcion]);
      const r = await get('/movimientos.csv?desde=2035-01-01&hasta=2035-01-31', admin);
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('RANGO_DEMASIADO_GRANDE');
      expect(r.body.error.message).toContain('acota');
      // El JSON sí se pagina sin problema.
      expect((await get('/movimientos?desde=2035-01-01&hasta=2035-01-31&limit=1', admin)).body.meta.total).toBe(10001);
    } finally {
      await query(`DELETE FROM pago WHERE referencia LIKE 'FIN-%'`);
    }
  });

  it('modo real: no aparece ningún pago de prueba, y los reales sí; cada respuesta lo dice', async () => {
    const antes = env.pagos.modoPrueba;
    // La base es compartida y otros archivos (planes_modo) dejan pagos reales; el resumen de planes no filtra por
    // fechas. Se apartan mientras dura la prueba para poder afirmar exactamente lo que hay en modo real.
    const ajenos = (await query('UPDATE pago SET es_prueba = TRUE WHERE es_prueba = FALSE RETURNING id_pago')).rows.map((r) => r.id_pago);
    try {
      env.pagos.modoPrueba = false;
      const vacio = await get(`/resumen?desde=${W.desde}&hasta=${W.hasta}`, admin);
      expect(vacio.body.modo_prueba).toBe(false);
      expect(vacio.body.totales).toMatchObject({ bruto: 0, devoluciones: 0, neto: 0, cantidad_pagos: 0 });
      expect((await get(`/movimientos?desde=${W.desde}&hasta=${W.hasta}`, admin)).body.meta.total).toBe(0);
      expect(vacio.body.desglose).toEqual({ por_origen: { plan: 0, cita: 0 }, por_medio: [] });
      expect(vacio.body.serie.every((p) => p.bruto === 0 && p.neto === 0)).toBe(true);
      const planesReal = (await get('/planes?limit=100', admin)).body;
      expect(planesReal.modo_prueba).toBe(false);
      expect(planesReal.data.some((f) => f.id_suscripcion === datos.plan.idSuscripcion)).toBe(false); // compra de sandbox: oculta
      expect(planesReal.por_plan.find((p) => p.id_plan === 1)).toBeUndefined();
      // Un pago real (es_prueba = FALSE) de la ventana sí se ve, y la devolución de un pago de prueba no.
      await query('UPDATE pago SET es_prueba = FALSE WHERE id_pago = $1', [datos.plan.idPago]);
      const real = await get(`/resumen?desde=${W.desde}&hasta=${W.hasta}`, admin);
      expect(real.body.totales).toMatchObject({ bruto: datos.valorPlan, devoluciones: 0, neto: datos.valorPlan, cantidad_pagos: 1 });
      expect(real.body.desglose).toEqual({ por_origen: { plan: datos.valorPlan, cita: 0 }, por_medio: [{ medio_pago: 'Tarjeta', bruto: datos.valorPlan }] });
      const planesConReal = (await get('/planes?limit=100', admin)).body;
      expect(planesConReal.data.map((f) => f.id_suscripcion)).toEqual([datos.plan.idSuscripcion]);
      const mov = (await get(`/movimientos?desde=${W.desde}&hasta=${W.hasta}`, admin)).body;
      expect(mov.data.map((m) => m.id_pago)).toEqual([datos.plan.idPago]);
    } finally {
      env.pagos.modoPrueba = antes;
      await query('UPDATE pago SET es_prueba = TRUE WHERE id_pago = $1', [datos.plan.idPago]);
      await query('UPDATE pago SET es_prueba = FALSE WHERE id_pago = ANY($1)', [ajenos]);
    }
  });

  it('los pagos nuevos se marcan con el modo activo (es_prueba) al crear el checkout', async () => {
    const c = await cliente();
    const a = await pagoCita(c, 'pendiente');
    expect((await query('SELECT es_prueba FROM pago WHERE id_pago = $1', [a.idPago])).rows[0].es_prueba).toBe(true); // proveedor simulada
    const antes = env.pagos.modoPrueba;
    try {
      env.pagos.modoPrueba = false;
      const c2 = await cliente();
      const b = await compraPlan(c2);
      expect((await query('SELECT es_prueba FROM pago WHERE id_pago = $1', [b.idPago])).rows[0].es_prueba).toBe(false);
    } finally { env.pagos.modoPrueba = antes; }
  });
});

describe('Finanzas · planes vendidos', () => {
  it('una fila por compra con su estado efectivo y sus usos: cancelar devuelve el uso, «Cliente ausente» lo conserva', async () => {
    const admin = await loginAdmin();
    const c = await cliente('Plan1');
    const compra = await compraPlan(c);
    const agendar = async (idServicio) => {
      const r = await request(app).post('/api/v1/citas').set(auth(c.token))
        .send({ id_mascota: c.idMascota, id_servicio: idServicio, id_personal: idServicio === 1 ? 1 : 2, id_suscripcion: compra.idSuscripcion, ...huecoPlan() });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return r.body.id_cita;
    };
    const fila = async () => (await get('/planes?limit=100', admin)).body.data.find((f) => f.id_suscripcion === compra.idSuscripcion);

    expect(await fila()).toMatchObject({
      plan: 'Plan Básico', cliente: expect.stringContaining('Test'), mascota: 'Plan1', valor_pagado: 90000, estado_efectivo: 'Vigente',
      usos_incluidos: 2, usos_usados: 0, usos_restantes: 2,
    });
    const f0 = await fila();
    expect(f0.vigencia_restante_dias).toBeGreaterThanOrEqual(29);
    expect(f0.fecha_fin > f0.fecha_inicio).toBe(true);

    // Una consulta con el plan consume el uso; cancelarla lo devuelve.
    const consulta = await agendar(1);
    expect(await fila()).toMatchObject({ usos_usados: 1, usos_restantes: 1, estado_efectivo: 'Vigente' });
    expect((await request(app).patch(`/api/v1/citas/${consulta}/estado`).set(auth(c.token)).send({ estado: 'Cancelada' })).status).toBe(200);
    expect(await fila()).toMatchObject({ usos_usados: 0, usos_restantes: 2 });

    // «Cliente ausente» sin excepción conserva el uso consumido.
    const ausente = await agendar(1);
    await query(`UPDATE cita SET estado = 'No atendida', motivo_no_atendida = 'Cliente ausente', excepcion_devolucion = FALSE WHERE id_cita = $1`, [ausente]);
    expect(await fila()).toMatchObject({ usos_usados: 1, usos_restantes: 1 });
    // Con excepción autorizada, el uso vuelve.
    await query(`UPDATE cita SET excepcion_devolucion = TRUE WHERE id_cita = $1`, [ausente]);
    expect(await fila()).toMatchObject({ usos_usados: 0, usos_restantes: 2 });
    await query(`UPDATE cita SET excepcion_devolucion = FALSE WHERE id_cita = $1`, [ausente]);

    // Al gastar el baño también, queda «Agotado» (un plan agotado no «vence» aunque le queden días).
    await agendar(3);
    expect(await fila()).toMatchObject({ usos_usados: 2, usos_restantes: 0, estado_efectivo: 'Agotado' });
  });

  it('filtra por estado efectivo antes de paginar (total exacto), por plan y por vencimiento; por_plan suma ventas e ingresos', async () => {
    const admin = await loginAdmin();
    const base = (await get('/planes?limit=100', admin)).body;
    const vendidosAntes = base.por_plan.find((p) => p.id_plan === 1) ?? { cantidad: 0, ingresos: 0 };

    const c = await cliente('Plan2');
    const compra = await compraPlan(c);
    const despues = await get('/planes?limit=100', admin);
    const x = despues.body.por_plan.find((p) => p.id_plan === 1);
    expect(x).toMatchObject({ plan: 'Plan Básico', cantidad: vendidosAntes.cantidad + 1, ingresos: vendidosAntes.ingresos + 90000 });
    expect(despues.body.por_plan.every((p, i, a) => i === 0 || a[i - 1].ingresos >= p.ingresos)).toBe(true);

    // Estado efectivo: el filtro se aplica antes de paginar; el total no depende de la página.
    const todas = async (extra) => {
      const filas = [];
      let total = 0;
      for (let page = 1; page <= 50; page += 1) {
        const r = await get(`/planes?limit=100&page=${page}${extra}`, admin);
        expect(r.status, JSON.stringify(r.body)).toBe(200);
        total = r.body.meta.total;
        filas.push(...r.body.data);
        if (filas.length >= total) break;
      }
      return { filas, total };
    };
    const vig = await todas('&estado=Vigente');
    expect(vig.filas.length).toBe(vig.total);
    expect(vig.filas.every((f) => f.estado_efectivo === 'Vigente')).toBe(true);
    expect(vig.filas.some((f) => f.id_suscripcion === compra.idSuscripcion)).toBe(true);
    const una = await get('/planes?limit=1&page=1&estado=Vigente', admin);
    expect(una.body.data).toHaveLength(1);
    expect(una.body.meta).toEqual({ page: 1, limit: 1, total: vig.total });
    expect((await todas('&estado=Agotado')).filas.every((f) => f.estado_efectivo === 'Agotado')).toBe(true);
    expect((await todas('&id_plan=2')).filas.every((f) => f.id_plan === 2)).toBe(true);

    // Un plan vencido por fecha pasa a «Vencido» y sale de «Vigente».
    await query(`UPDATE suscripcion SET fecha_inicio = (now() AT TIME ZONE 'America/Bogota')::date - 40, fecha_fin = (now() AT TIME ZONE 'America/Bogota')::date - 1 WHERE id_suscripcion = $1`, [compra.idSuscripcion]);
    expect((await todas('&estado=Vencido')).filas.some((f) => f.id_suscripcion === compra.idSuscripcion)).toBe(true);
    expect((await todas('&estado=Vigente')).filas.some((f) => f.id_suscripcion === compra.idSuscripcion)).toBe(false);
    // Por vencer: solo vigentes con ≤ N días.
    await query(`UPDATE suscripcion SET fecha_inicio = (now() AT TIME ZONE 'America/Bogota')::date - 25, fecha_fin = (now() AT TIME ZONE 'America/Bogota')::date + 5 WHERE id_suscripcion = $1`, [compra.idSuscripcion]);
    expect((await todas('&vence_en_dias=7')).filas.some((f) => f.id_suscripcion === compra.idSuscripcion)).toBe(true);
    expect((await todas('&vence_en_dias=3')).filas.some((f) => f.id_suscripcion === compra.idSuscripcion)).toBe(false);
  });

  it('no lista compras sin pago aprobado ni las de otro modo (la suscripción de pruebas de agendar() no aparece)', async () => {
    const admin = await loginAdmin();
    const c = await cliente('SinPago');
    const r = await request(app).post('/api/v1/pagos/checkout').set(auth(c.token)).send({ id_mascota: c.idMascota, id_plan: 1, medio_pago: 'Tarjeta' }); // queda Pendiente
    expect(r.status).toBe(201);
    // Una suscripción «Activa» sin ningún pago tampoco es una venta.
    const sinPago = (await query(`INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
      VALUES ($1, 2, CURRENT_DATE, CURRENT_DATE + 30, 'Activa') RETURNING id_suscripcion`, [c.idMascota])).rows[0].id_suscripcion;
    const filas = (await get('/planes?limit=100', admin)).body.data;
    expect(filas.some((f) => f.id_suscripcion === r.body.pago.id_suscripcion)).toBe(false);
    expect(filas.some((f) => f.id_suscripcion === sinPago)).toBe(false);
  });
});

describe('CSV · neutralización de fórmulas', () => {
  // Textos hostiles: fórmulas al inicio, tras separadores, con espacios, comillas, apóstrofos, tabulación y saltos de línea en medio.
  const HOSTILES = [
    '=1+1', '+SUMA(A1)', '-2', '@usuario', ' =1+1', '  @x', '\tfila', '\rfila', '\n=1+1', '\t=cmd', '\r\n=x',
    'x,=1+1', 'a;+SUMA(A1)', 'a\t=1', 'a\n@b', 'a, -3', ',=1', ';@x',
    'a,"=1+1,b', '"=1+1', 'a,"\'=1', 'a;"@x', 'a, "=x', "a,'=1", 'a,\t"=1', '"",=1', '=HYPERLINK("x";"y")',
  ];
  /** Analizador RFC 4180 mínimo (comillas dobles y «""»), con el separador que se le indique. */
  const analizar = (texto, sep) => {
    const filas = []; let fila = []; let celda = ''; let comillas = false;
    for (let i = 0; i < texto.length; i += 1) {
      const c = texto[i];
      if (comillas) { if (c === '"' && texto[i + 1] === '"') { celda += '"'; i += 1; } else if (c === '"') comillas = false; else celda += c; }
      else if (c === '"' && celda === '') comillas = true;
      else if (c === sep) { fila.push(celda); celda = ''; }
      else if (c === '\r' && texto[i + 1] === '\n') { fila.push(celda); filas.push(fila); fila = []; celda = ''; i += 1; }
      else celda += c;
    }
    if (celda !== '' || fila.length) { fila.push(celda); filas.push(fila); }
    return filas;
  };
  /** Una celda es peligrosa si, sin espacios ni comillas dobles al inicio, empieza por = + - @ (un apóstrofo delante la vuelve texto). */
  const peligrosa = (celda) => /^[\s"]*[=+\-@]/.test(celda);

  it('con cualquier lector (RFC con «;» o «,», o partiendo a ciegas por «;» «,» tabulación o salto) ninguna celda queda como fórmula', () => {
    for (const hostil of HOSTILES) {
      const celda = celdaTexto(hostil);
      expect(celda.startsWith('"') && celda.endsWith('"'), JSON.stringify(hostil)).toBe(true);
      const fila = `${celdaTexto('Consulta')};${celda};${celdaNumero(-60000)}`;
      // Lector que respeta las comillas (Excel en español con «;», o configurado con «,»): la celda llega entera y no es fórmula.
      for (const sep of [';', ',']) {
        const [[...celdas]] = analizar(fila, sep);
        for (const c of celdas.flatMap((x) => x.split(/[,;\t\r\n]/)).filter((x) => x !== celdaNumero(-60000))) expect(peligrosa(c), `${JSON.stringify(hostil)} (sep ${sep}) → ${JSON.stringify(c)}`).toBe(false);
      }
      // Lector que ignora las comillas y parte a ciegas por cualquier separador.
      for (const pieza of fila.split(/[,;\t\r\n]/)) {
        if (pieza === celdaNumero(-60000)) continue; // el monto es un número a propósito
        expect(peligrosa(pieza), `${JSON.stringify(hostil)} → pieza ${JSON.stringify(pieza)}`).toBe(false);
      }
    }
  });

  it('el texto normal solo se entrecomilla; los caracteres de control se vuelven espacios; las comillas se duplican', () => {
    expect(celdaTexto('=1+1')).toBe('"\'=1+1"');
    expect(celdaTexto(' =1+1')).toBe('"\' =1+1"');
    expect(celdaTexto('x,=1+1')).toBe('"x,\'=1+1"');
    expect(celdaTexto('a,"=1+1,b')).toBe('"a,\'""=1+1,b"');
    expect(celdaTexto('a\n@b')).toBe('"a @b"');
    expect(celdaTexto('Rocky')).toBe('"Rocky"');
    expect(celdaTexto('Ana-María Pérez')).toBe('"Ana-María Pérez"');
    expect(celdaTexto('2 + 2')).toBe('"2 + 2"');
    expect(celdaTexto(null)).toBe('""');
    expect(celdaTexto('a;b')).toBe('"a;b"');
    expect(celdaTexto('dice "hola"')).toBe('"dice ""hola"""');
    // Encabezados propios sin comillas; las filas, con sus celdas ya preparadas.
    expect(aCsv(['A', 'B'], [[celdaTexto('1'), celdaNumero(2)]])).toBe('\uFEFFA;B\r\n"1";2\r\n');
  });
});

describe('Migración 019 (pagos de prueba)', () => {
  const sql = readFileSync(new URL('../db/migrations/019_pagos_prueba.sql', import.meta.url), 'utf8');

  it('lo que ya existía queda como prueba, lo nuevo nace real y volver a correrla no reclasifica nada', async () => {
    // Esquema temporal con la forma ANTERIOR de las tablas (sin la columna): no toca las tablas reales.
    const c = await pool.connect();
    try {
      await c.query('DROP SCHEMA IF EXISTS mig019 CASCADE');
      await c.query('CREATE SCHEMA mig019');
      await c.query('SET search_path TO mig019');
      await c.query('CREATE TABLE pago (id_pago SERIAL PRIMARY KEY, valor NUMERIC, fecha_pago TIMESTAMPTZ DEFAULT now())');
      await c.query('CREATE TABLE devolucion (id_devolucion SERIAL PRIMARY KEY, fecha_proceso TIMESTAMPTZ)');
      await c.query('INSERT INTO pago (valor) VALUES (90000), (60000)');

      await c.query(sql);
      const antes = (await c.query('SELECT id_pago, es_prueba FROM pago ORDER BY id_pago')).rows;
      expect(antes.map((p) => p.es_prueba)).toEqual([true, true]);               // lo que ya existía → prueba
      await c.query('INSERT INTO pago (valor) VALUES (30000)');
      expect((await c.query('SELECT es_prueba FROM pago WHERE valor = 30000')).rows[0].es_prueba).toBe(false); // lo nuevo → real por defecto

      // El propietario marca el primero como real; volver a correr la migración (idempotente) NO lo toca ni reclasifica el resto.
      await c.query('UPDATE pago SET es_prueba = FALSE WHERE id_pago = $1', [antes[0].id_pago]);
      await c.query(sql);
      await c.query(sql);
      const despues = (await c.query('SELECT valor::int AS valor, es_prueba FROM pago ORDER BY id_pago')).rows;
      expect(despues).toEqual([{ valor: 90000, es_prueba: false }, { valor: 60000, es_prueba: true }, { valor: 30000, es_prueba: false }]);
      const idx = (await c.query(`SELECT indexname FROM pg_indexes WHERE schemaname = 'mig019' ORDER BY 1`)).rows.map((r) => r.indexname);
      expect(idx).toEqual(expect.arrayContaining(['idx_pago_dia_bogota', 'idx_devolucion_dia_bogota']));
    } finally {
      await c.query('RESET search_path');
      await c.query('DROP SCHEMA IF EXISTS mig019 CASCADE');
      c.release();
    }
  });

  it('en la base real la columna existe, es obligatoria y su valor por defecto es FALSE', async () => {
    const col = (await query(`SELECT is_nullable, column_default FROM information_schema.columns
                               WHERE table_schema = current_schema() AND table_name = 'pago' AND column_name = 'es_prueba'`)).rows[0];
    expect(col).toEqual({ is_nullable: 'NO', column_default: 'false' });
  });
});
