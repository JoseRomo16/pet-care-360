import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente } from './helpers.js';
import { closePool } from '../src/config/db.js';

afterAll(closePool);

describe('Mascotas (RF-03)', () => {
  it('CP-03 registra una mascota del cliente autenticado', async () => {
    const { token } = await registrarCliente();
    const r = await request(app).post('/api/v1/mascotas')
      .set('Authorization', `Bearer ${token}`)
      .send({ nombre: 'Rocky', especie: 'Canino', sexo: 'M' });
    expect(r.status).toBe(201);
    expect(r.body.nombre).toBe('Rocky');
    expect(r.body.estado).toBe('Activa');
  });

  it('solo lista las mascotas propias', async () => {
    const a = await registrarCliente();
    const b = await registrarCliente();
    await request(app).post('/api/v1/mascotas').set('Authorization', `Bearer ${a.token}`)
      .send({ nombre: 'DeA', especie: 'Canino', sexo: 'M' });
    const lista = await request(app).get('/api/v1/mascotas').set('Authorization', `Bearer ${b.token}`);
    expect(lista.status).toBe(200);
    expect(lista.body).toHaveLength(0);
  });

  it('CP-08 un cliente no accede a la mascota de otro (404)', async () => {
    const a = await registrarCliente();
    const b = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set('Authorization', `Bearer ${a.token}`)
      .send({ nombre: 'Secreto', especie: 'Felino', sexo: 'H' });
    const r = await request(app).get(`/api/v1/mascotas/${m.body.id_mascota}`)
      .set('Authorization', `Bearer ${b.token}`);
    expect(r.status).toBe(404);
  });

  it('valida la especie (400)', async () => {
    const { token } = await registrarCliente();
    const r = await request(app).post('/api/v1/mascotas').set('Authorization', `Bearer ${token}`)
      .send({ nombre: 'X', especie: 'Dragón', sexo: 'M' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('da de baja (lógica) la mascota', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set('Authorization', `Bearer ${token}`)
      .send({ nombre: 'Baja', especie: 'Otro', sexo: 'H' });
    const del = await request(app).delete(`/api/v1/mascotas/${m.body.id_mascota}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);
    const get = await request(app).get(`/api/v1/mascotas/${m.body.id_mascota}`)
      .set('Authorization', `Bearer ${token}`);
    expect(get.body.estado).toBe('Inactiva');
  });
});
