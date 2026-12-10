import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, loginAdmin, loginClienteDemo } from './helpers.js';
import { closePool } from '../src/config/db.js';

afterAll(closePool);

describe('Catálogo (RF-04, RF-10)', () => {
  it('un cliente consulta los planes activos con sus servicios', async () => {
    const token = await loginClienteDemo();
    const r = await request(app).get('/api/v1/planes').set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(200);
    expect(r.body.length).toBeGreaterThanOrEqual(2);
    expect(Array.isArray(r.body[0].servicios)).toBe(true);
  });

  it('un cliente no puede crear planes (403)', async () => {
    const token = await loginClienteDemo();
    const r = await request(app).post('/api/v1/planes').set('Authorization', `Bearer ${token}`)
      .send({ nombre: 'Pirata', descripcion: 'x', precio: 1000, vigencia_dias: 30 });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('SIN_PERMISO');
  });

  it('el administrador crea un plan con servicios', async () => {
    const token = await loginAdmin();
    const r = await request(app).post('/api/v1/planes').set('Authorization', `Bearer ${token}`)
      .send({
        nombre: `Plan Test ${Date.now()}`,
        descripcion: 'Plan de prueba',
        precio: 120000,
        vigencia_dias: 60,
        servicios: [{ id_servicio: 1, cantidad_incluida: 2 }],
      });
    expect(r.status).toBe(201);
    expect(r.body.servicios).toHaveLength(1);
    expect(r.body.servicios[0].cantidad_incluida).toBe(2);
  });

  it('el administrador crea un servicio', async () => {
    const token = await loginAdmin();
    const r = await request(app).post('/api/v1/servicios').set('Authorization', `Bearer ${token}`)
      .send({ nombre: `Spa ${Date.now()}`, categoria: 'Relajación', duracion_min: 45, precio_base: 40000 });
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe('Activo');
  });
});
