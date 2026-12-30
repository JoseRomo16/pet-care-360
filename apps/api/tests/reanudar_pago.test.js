import { describe, it, expect, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, crearHuecos } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { procesarRecordatorios } from '../src/modules/notificaciones/notificaciones.service.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';

// «Ir a pagar»: el cliente salió de la pasarela sin pagar y vuelve a su pago pendiente. Con el proveedor WOMPI (llaves de
// prueba, sin llamadas reales: este flujo solo firma datos de checkout) y con la pasarela simulada.

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hueco = crearHuecos(1100); // rango propio (ver los demás archivos de pruebas)
const original = { proveedor: env.pagos.proveedor, wompi: { ...env.pagos.wompi } };

/** Activa el proveedor Wompi con llaves de prueba ficticias (la firma es local; no se llama a Wompi). */
function conWompi() {
  env.pagos.proveedor = 'wompi';
  Object.assign(env.pagos.wompi, { publicKey: 'pub_test_ficticia', privateKey: 'prv_test_ficticia', integritySecret: 'test_integrity_ficticio', eventsSecret: 'test_events_ficticio' });
}
afterEach(() => { env.pagos.proveedor = original.proveedor; Object.assign(env.pagos.wompi, original.wompi); vi.restoreAllMocks(); });

async function cliente() {
  const { token, usuario } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Retoma', especie: 'Canino', sexo: 'M' });
  return { token, correo: usuario.correo, idMascota: m.body.id_mascota };
}
const reservar = (c, extra = {}) => request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token)).send({
  id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', ...hueco(), ...extra });
const comprarPlan = (c) => request(app).post('/api/v1/pagos/checkout').set(auth(c.token)).send({ id_mascota: c.idMascota, id_plan: 1, medio_pago: 'Tarjeta' });
const continuar = (token, ref) => request(app).post(`/api/v1/pagos/${ref}/checkout`).set(auth(token));
const filas = async (sql, params) => (await query(sql, params)).rows;

describe('Retomar el pago de una compra sin terminar (POST /pagos/:referencia/checkout)', () => {
  it('cita: devuelve el checkout firmado del MISMO pago (sin crear otro pago ni otra cita)', async () => {
    conWompi();
    const c = await cliente();
    const r = await reservar(c);
    expect(r.status).toBe(201);
    const ref = r.body.pago.referencia;
    const antes = await filas('SELECT (SELECT count(*)::int FROM pago) AS pagos, (SELECT count(*)::int FROM cita) AS citas');
    const res = await continuar(c.token, ref);
    expect(res.status).toBe(200);
    expect(res.body.pago).toMatchObject({ referencia: ref, estado: 'Pendiente', tipo: 'cita', reanudable: true });
    expect(res.body.checkout).toMatchObject({ proveedor: 'wompi', url: 'https://checkout.wompi.co/p/', metodo: 'GET' });
    expect(res.body.checkout.params).toMatchObject({ reference: ref, currency: 'COP', 'amount-in-cents': String(Math.round(Number(res.body.pago.valor) * 100)) });
    expect(res.body.checkout.params['signature:integrity']).toMatch(/^[0-9a-f]{64}$/);
    expect(res.body.checkout.params['expiration-time']).toBe(new Date(res.body.pago.expira_en).toISOString());
    expect(res.body.checkout.params['redirect-url']).toContain(`/cliente/pagos/${ref}`);
    const despues = await filas('SELECT (SELECT count(*)::int FROM pago) AS pagos, (SELECT count(*)::int FROM cita) AS citas');
    expect(despues).toEqual(antes);
    // Idempotente: abrirlo dos veces da lo mismo
    const otra = await continuar(c.token, ref);
    expect(otra.status).toBe(200);
    expect(otra.body.checkout.params['signature:integrity']).toBe(res.body.checkout.params['signature:integrity']);
  });

  it('plan: también se retoma (mismo pago, misma suscripción pendiente)', async () => {
    conWompi();
    const c = await cliente();
    const compra = await comprarPlan(c);
    expect(compra.status).toBe(201);
    const ref = compra.body.pago.referencia;
    const res = await continuar(c.token, ref);
    expect(res.status).toBe(200);
    expect(res.body.pago).toMatchObject({ referencia: ref, tipo: 'plan', estado: 'Pendiente', reanudable: true });
    expect(res.body.checkout.params.reference).toBe(ref);
    expect((await filas('SELECT count(*)::int AS n FROM suscripcion WHERE id_mascota = $1', [c.idMascota]))[0].n).toBe(1);
  });

  it('el listado y el detalle del pago dicen si se puede continuar (reanudable)', async () => {
    conWompi();
    const c = await cliente();
    const r = await reservar(c);
    const ref = r.body.pago.referencia;
    const lista = await request(app).get('/api/v1/pagos').set(auth(c.token));
    expect(lista.body.find((p) => p.referencia === ref)).toMatchObject({ estado: 'Pendiente', reanudable: true });
    // Con una transacción asociada (p. ej. PSE en curso) ya no es reanudable
    await query(`UPDATE pago SET id_transaccion = 'tx-pse-1', estado_pasarela = 'PENDING' WHERE referencia = $1`, [ref]);
    const det = await request(app).get(`/api/v1/pagos/${ref}`).set(auth(c.token));
    expect(det.body).toMatchObject({ estado: 'Pendiente', id_transaccion: 'tx-pse-1', reanudable: false });
  });

  it('con una transacción en curso (PSE) NO se ofrece pagar de nuevo: 409 PAGO_EN_PROCESO', async () => {
    conWompi();
    const c = await cliente();
    const ref = (await reservar(c)).body.pago.referencia;
    await query(`UPDATE pago SET id_transaccion = 'tx-pse-2', estado_pasarela = 'PENDING' WHERE referencia = $1`, [ref]);
    const res = await continuar(c.token, ref);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PAGO_EN_PROCESO');
  });

  it('vencido: 422 PAGO_NO_PENDIENTE que lo explica, y el horario queda libre', async () => {
    conWompi();
    const c = await cliente();
    const r = await reservar(c);
    const ref = r.body.pago.referencia;
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [ref]);
    const res = await continuar(c.token, ref);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PAGO_NO_PENDIENTE');
    expect(res.body.error.message).toMatch(/venció/);
    expect((await filas('SELECT estado FROM cita WHERE id_cita = $1', [r.body.cita.id_cita]))[0].estado).toBe('Cancelada');
    expect((await filas('SELECT estado, estado_pasarela FROM pago WHERE referencia = $1', [ref]))[0]).toEqual({ estado: 'Rechazado', estado_pasarela: 'EXPIRED' });
  });

  it('un pago ya aprobado o rechazado no se retoma (422 PAGO_NO_PENDIENTE)', async () => {
    const c = await cliente();
    const aprobado = (await reservar(c)).body.pago.referencia;
    await request(app).post(`/api/v1/pagos/${aprobado}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
    const rechazado = (await reservar(c)).body.pago.referencia;
    await request(app).post(`/api/v1/pagos/${rechazado}/simular`).set(auth(c.token)).send({ resultado: 'rechazado' });
    for (const ref of [aprobado, rechazado]) {
      const res = await continuar(c.token, ref);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('PAGO_NO_PENDIENTE');
    }
  });

  it('el pago de otro cliente, una referencia que no existe o mal formada: 404; sin sesión: 401; profesional: 403', async () => {
    conWompi();
    const c = await cliente();
    const ajeno = await cliente();
    const ref = (await reservar(c)).body.pago.referencia;
    expect((await continuar(ajeno.token, ref)).status).toBe(404);
    expect((await continuar(c.token, 'PC-0000000000000000')).status).toBe(404);
    expect((await continuar(c.token, 'no-es-una-referencia')).status).toBe(404);
    expect((await request(app).post(`/api/v1/pagos/${ref}/checkout`)).status).toBe(401);
    const { loginPersonal } = await import('./helpers.js');
    expect((await continuar(await loginPersonal(), ref)).status).toBe(403);
    // El dueño sigue pudiendo retomarlo
    expect((await continuar(c.token, ref)).status).toBe(200);
  });

  it('con la pasarela simulada (desarrollo) también responde, sin URL de pago', async () => {
    const c = await cliente();
    const ref = (await reservar(c)).body.pago.referencia;
    const res = await continuar(c.token, ref);
    expect(res.status).toBe(200);
    expect(res.body.checkout).toMatchObject({ proveedor: 'simulada', url: null });
    expect(res.body.pago.reanudable).toBe(true);
  });

  it('un pago creado con otra pasarela que la activa no se retoma', async () => {
    const c = await cliente();
    const ref = (await reservar(c)).body.pago.referencia; // simulada
    conWompi(); // ahora la pasarela activa es Wompi
    const res = await continuar(c.token, ref);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PAGO_NO_PENDIENTE');
  });
});

describe('El motivo de una cancelación por pago no borra las indicaciones del cliente', () => {
  const INDICACIONES = 'Portón verde, tocar el timbre dos veces';
  const detalle = async (c, id) => (await request(app).get(`/api/v1/citas/${id}`).set(auth(c.token))).body;

  it('pago rechazado: indicaciones intactas, motivo aparte, y la API marca que nunca se programó', async () => {
    const c = await cliente();
    const r = await reservar(c, { observaciones: INDICACIONES });
    await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'rechazado' });
    const fila = (await filas('SELECT estado, observaciones, motivo_cancelacion FROM cita WHERE id_cita = $1', [r.body.cita.id_cita]))[0];
    expect(fila).toEqual({ estado: 'Cancelada', observaciones: INDICACIONES, motivo_cancelacion: 'Pago rechazado: horario liberado' });
    const d = await detalle(c, r.body.cita.id_cita);
    expect(d).toMatchObject({ estado: 'Cancelada', observaciones: INDICACIONES, motivo_cancelacion: 'Pago rechazado: horario liberado', cancelada_por_pago: true });
  });

  it('pago vencido (tarea programada): indicaciones intactas', async () => {
    const c = await cliente();
    const r = await reservar(c, { observaciones: INDICACIONES });
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r.body.pago.referencia]);
    await procesarRecordatorios({});
    const fila = (await filas('SELECT observaciones, motivo_cancelacion FROM cita WHERE id_cita = $1', [r.body.cita.id_cita]))[0];
    expect(fila).toEqual({ observaciones: INDICACIONES, motivo_cancelacion: 'Pago no completado a tiempo: horario liberado' });
  });

  it('aprobación tardía sin horario: indicaciones intactas; si el horario se recupera, el motivo del sistema desaparece', async () => {
    const c = await cliente();
    const tardio = (ref, cs) => aplicarResultado({ referencia: ref, estado: 'Aprobado', estado_pasarela: 'APPROVED', id_transaccion: `tx-${cs}`,
      monto_centavos: 6000000, moneda: 'COP', checksum: cs }, 'simulada');
    // a) el horario se recupera
    const r1 = await reservar(c, { observaciones: INDICACIONES });
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r1.body.pago.referencia]);
    await procesarRecordatorios({});
    expect(await tardio(r1.body.pago.referencia, 'reanudar-tardio-1')).toBe('aplicado');
    expect((await filas('SELECT estado, observaciones, motivo_cancelacion FROM cita WHERE id_cita = $1', [r1.body.cita.id_cita]))[0])
      .toEqual({ estado: 'Programada', observaciones: INDICACIONES, motivo_cancelacion: null });
    // b) otra persona tomó el horario
    const h = hueco();
    const r2 = await reservar(c, { ...h, observaciones: INDICACIONES });
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r2.body.pago.referencia]);
    await procesarRecordatorios({});
    expect((await reservar(await cliente(), h)).status).toBe(201);
    expect(await tardio(r2.body.pago.referencia, 'reanudar-tardio-2')).toBe('aplicado');
    const fila = (await filas('SELECT estado, observaciones, motivo_cancelacion FROM cita WHERE id_cita = $1', [r2.body.cita.id_cita]))[0];
    expect(fila.estado).toBe('Cancelada');
    expect(fila.observaciones).toBe(INDICACIONES);
    expect(fila.motivo_cancelacion).toMatch(/devolución pendiente/);
    expect((await detalle(c, r2.body.cita.id_cita)).cancelada_por_pago).toBe(true);
  });

  it('una cita cancelada por la persona NO se marca como cancelada por pago', async () => {
    const c = await cliente();
    const r = await reservar(c);
    await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
    const can = await request(app).patch(`/api/v1/citas/${r.body.cita.id_cita}/estado`).set(auth(c.token)).send({ estado: 'Cancelada' });
    expect(can.status).toBe(200);
    expect((await detalle(c, r.body.cita.id_cita)).cancelada_por_pago).toBe(false);
  });
});

describe('Un pago pendiente del otro modo (prueba frente a real) no abre Wompi', () => {
  const otroModo = (ref) => query('UPDATE pago SET es_prueba = $2 WHERE referencia = $1', [ref, !env.pagos.modoPrueba]);

  it('no se ofrece ni se retoma, y repetir la compra del plan crea un pago nuevo del modo activo', async () => {
    conWompi();
    const c = await cliente();
    const ref = (await comprarPlan(c)).body.pago.referencia;
    await otroModo(ref);
    const f = vi.spyOn(globalThis, 'fetch');
    const det = await request(app).get(`/api/v1/pagos/${ref}?id=tx-1`).set(auth(c.token));
    expect(det.body.reanudable).toBe(false);
    const r = await continuar(c.token, ref);
    expect([r.status, r.body.error.code]).toEqual([422, 'PAGO_NO_PENDIENTE']);
    expect(f).not.toHaveBeenCalled();
    const otra = await comprarPlan(c);
    expect(otra.status).toBe(201);
    expect(otra.body.pago.referencia).not.toBe(ref);
  });
});
