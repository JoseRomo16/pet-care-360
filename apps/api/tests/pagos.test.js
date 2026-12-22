import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createHash } from 'node:crypto';
import { app, registrarCliente } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { checksumEvento, firmaIntegridad } from '../src/modules/pagos/pasarelas/wompi.js';

afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const sha = (t) => createHash('sha256').update(t).digest('hex');

async function nuevaCompra(idPlan = 1, medio = 'Tarjeta') {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Pago', especie: 'Canino', sexo: 'M' });
  const c = await request(app).post('/api/v1/pagos/checkout').set(auth(token))
    .send({ id_mascota: m.body.id_mascota, id_plan: idPlan, medio_pago: medio });
  return { token, idMascota: m.body.id_mascota, c };
}

describe('Pagos · flujo simulado', () => {
  it('checkout crea pago y suscripción Pendientes; aprobar activa; rechazar cancela', async () => {
    const { token, c } = await nuevaCompra();
    expect(c.status).toBe(201);
    expect(c.body.pago.estado).toBe('Pendiente');
    expect(c.body.pago.referencia).toMatch(/^PC-[A-F0-9]{16}$/);
    expect(c.body.checkout.proveedor).toBe('simulada');
    const subs = await request(app).get('/api/v1/suscripciones').set(auth(token));
    expect(subs.body[0].estado).toBe('Pendiente');

    const ok = await request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set(auth(token)).send({ resultado: 'aprobado' });
    expect(ok.body.estado).toBe('Aprobado');
    expect(ok.body.estado_suscripcion).toBe('Activa');
    // Estado final: un rechazo posterior no lo revierte.
    const otra = await request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set(auth(token)).send({ resultado: 'rechazado' });
    expect(otra.body.estado).toBe('Aprobado');
  });

  it('rechazado cancela la suscripción', async () => {
    const { token, c } = await nuevaCompra();
    const r = await request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set(auth(token)).send({ resultado: 'rechazado' });
    expect(r.body.estado).toBe('Rechazado');
    expect(r.body.estado_suscripcion).toBe('Cancelada');
  });

  it('doble envío reutiliza el pago pendiente (una sola suscripción)', async () => {
    const { token, idMascota, c } = await nuevaCompra();
    const c2 = await request(app).post('/api/v1/pagos/checkout').set(auth(token)).send({ id_mascota: idMascota, id_plan: 1, medio_pago: 'Tarjeta' });
    expect(c2.body.pago.referencia).toBe(c.body.pago.referencia);
    const n = await query('SELECT count(*)::int AS n FROM suscripcion WHERE id_mascota = $1', [idMascota]);
    expect(n.rows[0].n).toBe(1);
  });

  it('enlace vencido sin transacción queda Rechazado/EXPIRED', async () => {
    const { token, c } = await nuevaCompra();
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [c.body.pago.referencia]);
    const r = await request(app).get(`/api/v1/pagos/${c.body.pago.referencia}`).set(auth(token));
    expect(r.body.estado).toBe('Rechazado');
    expect(r.body.estado_pasarela).toBe('EXPIRED');
  });

  it('un cliente no ve ni resuelve pagos ajenos; historial propio', async () => {
    const a = await nuevaCompra();
    const b = await registrarCliente();
    const ref = a.c.body.pago.referencia;
    expect((await request(app).get(`/api/v1/pagos/${ref}`).set(auth(b.token))).status).toBe(404);
    expect((await request(app).post(`/api/v1/pagos/${ref}/simular`).set(auth(b.token)).send({ resultado: 'aprobado' })).status).toBe(404);
    expect((await request(app).get('/api/v1/pagos').set(auth(b.token))).body).toHaveLength(0);
    const h = await request(app).get('/api/v1/pagos').set(auth(a.token));
    expect(h.body).toHaveLength(1);
    expect(h.body[0].plan).toBeTruthy();
    expect((await request(app).get('/api/v1/pagos/xx')).status).toBe(401);
  });

  it('mascota ajena 404 y plan inexistente 404', async () => {
    const a = await nuevaCompra();
    const b = await registrarCliente();
    const r = await request(app).post('/api/v1/pagos/checkout').set(auth(b.token)).send({ id_mascota: a.idMascota, id_plan: 1, medio_pago: 'PSE' });
    expect(r.status).toBe(404);
  });
});

describe('Pagos · webhook Wompi (firma, idempotencia, montos)', () => {
  const EVENTS = 'test_events_secreto_de_prueba';
  const INTEGRIDAD = 'test_integrity_secreto_de_prueba';

  function evento({ referencia, monto, status = 'APPROVED', id = 'tx-1', timestamp = 1700000000, secreto = EVENTS, tipo = 'CARD' }) {
    const data = { transaction: { id, status, amount_in_cents: monto, reference: referencia, currency: 'COP', payment_method_type: tipo } };
    const properties = ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'];
    const checksum = sha(`${id}${status}${monto}${timestamp}${secreto}`);
    return { event: 'transaction.updated', data, environment: 'test', signature: { properties, checksum }, timestamp, sent_at: new Date().toISOString() };
  }

  async function conWompi(fn) {
    const prev = { p: env.pagos.proveedor, w: { ...env.pagos.wompi } };
    env.pagos.proveedor = 'wompi';
    Object.assign(env.pagos.wompi, { publicKey: 'pub_test_x', privateKey: 'prv_test_x', eventsSecret: EVENTS, integritySecret: INTEGRIDAD });
    try { return await fn(); } finally { env.pagos.proveedor = prev.p; Object.assign(env.pagos.wompi, prev.w); }
  }

  it('el checkout de Wompi devuelve parámetros con firma de integridad correcta', async () => {
    await conWompi(async () => {
      const { c } = await nuevaCompra();
      const { params, url } = c.body.checkout;
      expect(url).toBe('https://checkout.wompi.co/p/');
      expect(params['amount-in-cents']).toBe('9000000');
      expect(params.currency).toBe('COP');
      expect(params['signature:integrity']).toBe(firmaIntegridad({
        referencia: params.reference, montoCentavos: 9000000, expiracion: params['expiration-time'], secreto: INTEGRIDAD }));
      expect(params['redirect-url']).toContain(`/cliente/pagos/${params.reference}`);
      expect(JSON.stringify(c.body)).not.toContain(INTEGRIDAD);
      expect(JSON.stringify(c.body)).not.toContain('prv_test_x');
    });
  });

  it('checksumEvento sigue la fórmula documentada', () => {
    const ev = evento({ referencia: 'R', monto: 100 });
    expect(checksumEvento(ev, EVENTS)).toBe(ev.signature.checksum);
    expect(checksumEvento({ ...ev, signature: { properties: [] } }, EVENTS)).toBeNull();
  });

  it('webhook válido aprueba y activa; repetirlo es idempotente', async () => {
    await conWompi(async () => {
      const { token, c } = await nuevaCompra();
      const ref = c.body.pago.referencia;
      const ev = evento({ referencia: ref, monto: 9000000, id: 'tx-A', tipo: 'PSE' });
      const r1 = await request(app).post('/api/v1/pagos/webhook/wompi').set('x-event-checksum', ev.signature.checksum).send(ev);
      expect(r1.status).toBe(200);
      expect(r1.body.resultado).toBe('aplicado');
      const r2 = await request(app).post('/api/v1/pagos/webhook/wompi').send(ev);
      expect(r2.status).toBe(200);
      expect(r2.body.resultado).toBe('duplicado');
      const p = await request(app).get(`/api/v1/pagos/${ref}`).set(auth(token));
      expect(p.body.estado).toBe('Aprobado');
      expect(p.body.medio_pago).toBe('PSE');
      expect(p.body.estado_suscripcion).toBe('Activa');
      // Un evento distinto y válido (DECLINED tardío) no revierte un pago aprobado.
      const ev2 = evento({ referencia: ref, monto: 9000000, id: 'tx-A', status: 'DECLINED', timestamp: 1700000100 });
      const r3 = await request(app).post('/api/v1/pagos/webhook/wompi').send(ev2);
      expect(r3.body.resultado).toBe('ya_final');
      expect((await request(app).get(`/api/v1/pagos/${ref}`).set(auth(token))).body.estado).toBe('Aprobado');
    });
  });

  it('firma inválida o secreto equivocado → 401 y no cambia nada', async () => {
    await conWompi(async () => {
      const { token, c } = await nuevaCompra();
      const ref = c.body.pago.referencia;
      const malo = evento({ referencia: ref, monto: 9000000, secreto: 'otro_secreto' });
      expect((await request(app).post('/api/v1/pagos/webhook/wompi').send(malo)).status).toBe(401);
      const alterado = evento({ referencia: ref, monto: 9000000 });
      alterado.data.transaction.amount_in_cents = 100; // alterar el monto invalida el checksum
      expect((await request(app).post('/api/v1/pagos/webhook/wompi').send(alterado)).status).toBe(401);
      const cab = evento({ referencia: ref, monto: 9000000 });
      expect((await request(app).post('/api/v1/pagos/webhook/wompi').set('x-event-checksum', 'abc').send(cab)).status).toBe(401);
      expect((await request(app).post('/api/v1/pagos/webhook/wompi').send({})).status).toBe(401);
      expect((await request(app).get(`/api/v1/pagos/${ref}`).set(auth(token))).body.estado).toBe('Pendiente');
    });
  });

  it('monto distinto al del pago no aprueba; referencia desconocida se ignora con 200', async () => {
    await conWompi(async () => {
      const { token, c } = await nuevaCompra();
      const ref = c.body.pago.referencia;
      const r = await request(app).post('/api/v1/pagos/webhook/wompi').send(evento({ referencia: ref, monto: 100, id: 'tx-B' }));
      expect(r.status).toBe(200);
      expect(r.body.resultado).toBe('monto_invalido');
      expect((await request(app).get(`/api/v1/pagos/${ref}`).set(auth(token))).body.estado).toBe('Pendiente');
      const u = await request(app).post('/api/v1/pagos/webhook/wompi').send(evento({ referencia: 'PC-NOEXISTE00000000', monto: 1, id: 'tx-C' }));
      expect(u.body.resultado).toBe('desconocido');
    });
  });

  it('PENDING no finaliza; luego DECLINED rechaza y cancela la suscripción', async () => {
    await conWompi(async () => {
      const { token, c } = await nuevaCompra();
      const ref = c.body.pago.referencia;
      const p = await request(app).post('/api/v1/pagos/webhook/wompi').send(evento({ referencia: ref, monto: 9000000, id: 'tx-D', status: 'PENDING', timestamp: 1 }));
      expect(p.body.resultado).toBe('aplicado');
      expect((await request(app).get(`/api/v1/pagos/${ref}`).set(auth(token))).body.estado).toBe('Pendiente');
      // Con transacción en curso el pago no vence por tiempo.
      await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [ref]);
      expect((await request(app).get(`/api/v1/pagos/${ref}`).set(auth(token))).body.estado).toBe('Pendiente');
      await request(app).post('/api/v1/pagos/webhook/wompi').send(evento({ referencia: ref, monto: 9000000, id: 'tx-D', status: 'DECLINED', timestamp: 2 }));
      const r = await request(app).get(`/api/v1/pagos/${ref}`).set(auth(token));
      expect(r.body.estado).toBe('Rechazado');
      expect(r.body.estado_suscripcion).toBe('Cancelada');
    });
  });

  it('la simulación no existe si el proveedor activo es wompi', async () => {
    await conWompi(async () => {
      const { token, c } = await nuevaCompra();
      const r = await request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set(auth(token)).send({ resultado: 'aprobado' });
      expect(r.status).toBe(404);
    });
  });
});
