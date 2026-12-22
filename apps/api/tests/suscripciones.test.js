import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente } from './helpers.js';
import { closePool } from '../src/config/db.js';

afterAll(closePool);

async function conMascota(token) {
  const m = await request(app).post('/api/v1/mascotas').set('Authorization', `Bearer ${token}`)
    .send({ nombre: 'Sub', especie: 'Canino', sexo: 'M' });
  return m.body.id_mascota;
}

/** Compra un plan por el flujo de pasarela (simulada) y la aprueba. */
async function contratar(token, id_mascota, id_plan, medio_pago = 'Tarjeta') {
  const c = await request(app).post('/api/v1/pagos/checkout').set('Authorization', `Bearer ${token}`)
    .send({ id_mascota, id_plan, medio_pago });
  if (c.status !== 201) return c;
  return request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set('Authorization', `Bearer ${token}`)
    .send({ resultado: 'aprobado' });
}

describe('Suscripciones y pago (RF-05, RF-11)', () => {
  it('CP-04 contrata un plan creando suscripción y pago (transacción)', async () => {
    const { token } = await registrarCliente();
    const idMascota = await conMascota(token);
    const r = await contratar(token, idMascota, 1);
    expect(r.status).toBe(200);
    expect(r.body.estado_suscripcion).toBe('Activa');
    expect(r.body.estado).toBe('Aprobado');
    expect(Number(r.body.valor)).toBe(90000);
    // fecha_fin = inicio + 30 días
    const ini = new Date(r.body.fecha_inicio);
    const fin = new Date(r.body.fecha_fin);
    const dias = Math.round((fin - ini) / 86400000);
    expect(dias).toBe(30);
  });

  it('no permite contratar sobre una mascota ajena (404)', async () => {
    const a = await registrarCliente();
    const b = await registrarCliente();
    const idMascotaA = await conMascota(a.token);
    const r = await contratar(b.token, idMascotaA, 1, 'PSE');
    expect(r.status).toBe(404);
  });

  it('lista las suscripciones del usuario', async () => {
    const { token } = await registrarCliente();
    const idMascota = await conMascota(token);
    await contratar(token, idMascota, 2, 'Efectivo');
    const r = await request(app).get('/api/v1/suscripciones').set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(200);
    expect(r.body).toHaveLength(1);
    expect(r.body[0].plan).toBe('Plan Integral');
  });
});
