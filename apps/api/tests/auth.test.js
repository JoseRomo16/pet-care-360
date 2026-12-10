import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginClienteDemo } from './helpers.js';
import { closePool } from '../src/config/db.js';

afterAll(closePool);

describe('Auth (RF-01, RF-02)', () => {
  it('CP-01 registra un cliente con autorización de datos', async () => {
    const { res, usuario, token } = await registrarCliente();
    expect(res.status).toBe(201);
    expect(token).toBeTruthy();
    expect(usuario.rol).toBe('Cliente');
    expect(usuario).not.toHaveProperty('contrasena_hash');
  });

  it('rechaza el registro sin consentimiento (422)', async () => {
    const { res } = await registrarCliente({ autoriza_datos: false });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CONSENTIMIENTO_REQUERIDO');
  });

  it('rechaza correo duplicado (409)', async () => {
    const correo = `dup_${Date.now()}@demo.co`;
    await registrarCliente({ correo });
    const { res } = await registrarCliente({ correo });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICTO');
  });

  it('CP-02 inicia sesión con credenciales válidas', async () => {
    const r = await request(app).post('/api/v1/auth/login')
      .send({ correo: 'cliente@demo.co', contrasena: 'Cliente123*' });
    expect(r.status).toBe(200);
    expect(r.body.token).toBeTruthy();
    expect(r.body.usuario.correo).toBe('cliente@demo.co');
  });

  it('rechaza contraseña incorrecta (401)', async () => {
    const r = await request(app).post('/api/v1/auth/login')
      .send({ correo: 'cliente@demo.co', contrasena: 'mala' });
    expect(r.status).toBe(401);
  });

  it('GET /auth/me requiere token', async () => {
    const sin = await request(app).get('/api/v1/auth/me');
    expect(sin.status).toBe(401);
    const token = await loginClienteDemo();
    const con = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    expect(con.status).toBe(200);
    expect(con.body.correo).toBe('cliente@demo.co');
  });
});
