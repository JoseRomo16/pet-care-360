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

describe('Suscripciones y pago (RF-05, RF-11)', () => {
  it('CP-04 contrata un plan creando suscripción y pago (transacción)', async () => {
    const { token } = await registrarCliente();
    const idMascota = await conMascota(token);
    const r = await request(app).post('/api/v1/suscripciones').set('Authorization', `Bearer ${token}`)
      .send({ id_mascota: idMascota, id_plan: 1, medio_pago: 'Tarjeta' });
    expect(r.status).toBe(201);
    expect(r.body.suscripcion.estado).toBe('Activa');
    expect(r.body.pago.estado).toBe('Aprobado');
    expect(Number(r.body.pago.valor)).toBe(90000);
    // fecha_fin = inicio + 30 días
    const ini = new Date(r.body.suscripcion.fecha_inicio);
    const fin = new Date(r.body.suscripcion.fecha_fin);
    const dias = Math.round((fin - ini) / 86400000);
    expect(dias).toBe(30);
  });

  it('no permite contratar sobre una mascota ajena (404)', async () => {
    const a = await registrarCliente();
    const b = await registrarCliente();
    const idMascotaA = await conMascota(a.token);
    const r = await request(app).post('/api/v1/suscripciones').set('Authorization', `Bearer ${b.token}`)
      .send({ id_mascota: idMascotaA, id_plan: 1, medio_pago: 'PSE' });
    expect(r.status).toBe(404);
  });

  it('lista las suscripciones del usuario', async () => {
    const { token } = await registrarCliente();
    const idMascota = await conMascota(token);
    await request(app).post('/api/v1/suscripciones').set('Authorization', `Bearer ${token}`)
      .send({ id_mascota: idMascota, id_plan: 2, medio_pago: 'Efectivo' });
    const r = await request(app).get('/api/v1/suscripciones').set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(200);
    expect(r.body).toHaveLength(1);
    expect(r.body[0].plan).toBe('Plan Integral');
  });
});
