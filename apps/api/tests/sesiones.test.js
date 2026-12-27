import { describe, it, expect, afterAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, loginAdmin, registrarCliente } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { limpiarCacheSesiones } from '../src/utils/sesiones.js';

afterAll(closePool);
afterEach(() => { vi.useRealTimers(); limpiarCacheSesiones(); });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const me = (t) => request(app).get('/api/v1/auth/me').set(auth(t));
const decodificar = (t) => jwt.decode(t);

describe('Sesiones revocables (sesion_version) y rol fresco', () => {
  it('el token lleva sv y el rol viene de la base de datos', async () => {
    const { token } = await registrarCliente();
    expect(decodificar(token).sv).toBe(0);
    expect((await me(token)).status).toBe(200);
  });

  it('cambiar la contraseña revoca los tokens anteriores y entrega uno nuevo que sirve', async () => {
    const { token, usuario } = await registrarCliente();
    const r = await request(app).post('/api/v1/perfil/contrasena').set(auth(token))
      .send({ actual: 'Secreta123', nueva: 'Nueva456y' });
    expect(r.status).toBe(200);
    expect(decodificar(r.body.token).sv).toBe(1);

    const viejo = await me(token);
    expect(viejo.status).toBe(401);
    expect(viejo.body.error.code).toBe('SESION_REVOCADA');
    expect((await me(r.body.token)).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/login').send({ correo: usuario.correo, contrasena: 'Nueva456y' })).status).toBe(200);
  });

  it('restablecer la contraseña revoca las sesiones abiertas', async () => {
    const { token, usuario } = await registrarCliente();
    const f = await request(app).post('/api/v1/auth/forgot-password').send({ correo: usuario.correo });
    const r = await request(app).post('/api/v1/auth/reset-password').send({ token: f.body.token_dev, contrasena: 'Restab789z' });
    expect(r.status).toBe(200);
    expect((await me(token)).body.error.code).toBe('SESION_REVOCADA');
  });

  it('desactivar al profesional bloquea su token, y reactivarlo no lo resucita', async () => {
    const admin = await loginAdmin();
    const dia = `${Date.now()}`.slice(-9);
    const c = await request(app).post('/api/v1/personal').set(auth(admin)).send({
      numero_documento: dia, nombres: 'Baja', apellidos: 'Prueba', cargo: 'Cuidador', telefono: '3001234567',
      correo: `baja_${dia}@demo.co`, cuenta: { direccion: 'Calle 1', ciudad: 'Pasto', autoriza_datos: true },
    });
    await request(app).post('/api/v1/auth/activar').send({ token: c.body.token_dev, contrasena: 'ClavePropia9' });
    const l = await request(app).post('/api/v1/auth/login').send({ correo: `baja_${dia}@demo.co`, contrasena: 'ClavePropia9' });
    expect((await me(l.body.token)).status).toBe(200);

    await request(app).patch(`/api/v1/personal/${c.body.id_personal}`).set(auth(admin)).send({ estado: 'Inactivo' });
    expect((await me(l.body.token)).body.error.code).toBe('SESION_REVOCADA');

    await request(app).patch(`/api/v1/personal/${c.body.id_personal}`).set(auth(admin)).send({ estado: 'Disponible' });
    expect((await me(l.body.token)).status).toBe(401); // el token viejo sigue muerto
    const otra = await request(app).post('/api/v1/auth/login').send({ correo: `baja_${dia}@demo.co`, contrasena: 'ClavePropia9' });
    expect((await me(otra.body.token)).status).toBe(200);
  });

  it('guardar la ficha sin desactivar no cierra la sesión del profesional', async () => {
    const admin = await loginAdmin();
    const l = await request(app).post('/api/v1/auth/login').send({ correo: 'diana.estetica@vetsur.co', contrasena: 'Personal123*' });
    const antes = decodificar(l.body.token).sv;
    await request(app).patch('/api/v1/personal/2').set(auth(admin)).send({ estado: 'Disponible', zona_cobertura: 'Norte' });
    expect((await me(l.body.token)).status).toBe(200);
    expect(decodificar(l.body.token).sv).toBe(antes);
  });

  it('rechaza a un usuario inactivo o inexistente en cuanto vence la caché', async () => {
    const { token, usuario } = await registrarCliente();
    expect((await me(token)).status).toBe(200);
    await query("UPDATE usuario SET estado = 'Inactivo' WHERE id_usuario = $1", [usuario.id_usuario]);
    limpiarCacheSesiones(); // equivale a que pase el TTL
    expect((await me(token)).body.error.code).toBe('SESION_REVOCADA');
  });

  it('un cambio de rol en la base se refleja al vencer el TTL (y no antes)', async () => {
    const { token, usuario } = await registrarCliente();
    const admin = (t) => request(app).get('/api/v1/personal').set(auth(t));
    expect((await admin(token)).status).toBe(403); // queda en caché como Cliente

    await query("UPDATE usuario SET rol = 'Administrador' WHERE id_usuario = $1", [usuario.id_usuario]);
    expect((await admin(token)).status).toBe(403); // dentro del TTL: sigue el rol cacheado

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + env.sesionCacheTtlMs + 1000);
    expect((await admin(token)).status).toBe(200); // vencida la caché, rol nuevo
  });

  it('acepta tokens anteriores al cambio (sin sv) mientras la versión sea 0', async () => {
    const { usuario } = await registrarCliente();
    const legado = jwt.sign({ sub: usuario.id_usuario, rol: 'Cliente' }, env.jwtSecret, { expiresIn: '1h' });
    expect((await me(legado)).status).toBe(200);
  });
});
