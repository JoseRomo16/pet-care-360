import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente } from './helpers.js';
import { closePool, query } from '../src/config/db.js';

afterAll(closePool);

describe('Seguridad', () => {
  it('todas las tablas de public tienen RLS activo (deny-all para la API REST de Supabase)', async () => {
    const r = await query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity ORDER BY 1`,
    );
    expect(r.rows.map((x) => x.tablename)).toEqual([]);
  });

  it('rechaza campos desconocidos en el cuerpo (anti mass-assignment)', async () => {
    const r = await request(app).post('/api/v1/auth/register').send({
      tipo_documento: 'CC', numero_documento: '770001', nombres: 'X', apellidos: 'Y',
      correo: `extra_${Date.now()}@demo.co`, telefono: '3001234567', direccion: 'z',
      ciudad: 'Pasto', contrasena: 'Secreta123', autoriza_datos: true, acepta_terminos: true, declara_mayor_edad: true,
      rol: 'Administrador', // <- intento de escalar privilegios
    });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('exige política de contraseña (letra + número, min 8)', async () => {
    const { res } = await registrarCliente({ contrasena: 'sololetras' });
    expect(res.status).toBe(400);
  });

  it('incluye cabeceras de seguridad y oculta X-Powered-By', async () => {
    const r = await request(app).get('/api/v1/health');
    expect(r.status).toBe(200);
    // /health siempre responde 200 y trae SOLO la cantidad de migraciones pendientes (null = no comprobada); el detalle está en
    // tests/migraciones.test.js.
    expect(r.body.status).toBe('ok');
    expect(r.body).toHaveProperty('migraciones_pendientes');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  it('no filtra el hash de contraseña en ninguna respuesta de usuario', async () => {
    const { usuario } = await registrarCliente();
    expect(usuario).not.toHaveProperty('contrasena_hash');
  });

  describe('Recuperación de contraseña (tokens de un solo uso y caducables)', () => {
    it('flujo completo: solicitar, restablecer y entrar con la nueva clave', async () => {
      const correo = `reset_${Date.now()}@demo.co`;
      await registrarCliente({ correo, contrasena: 'Vieja123x' });

      const forgot = await request(app).post('/api/v1/auth/forgot-password').send({ correo });
      expect(forgot.status).toBe(200);
      const token = forgot.body.token_dev; // expuesto solo fuera de producción
      expect(token).toBeTruthy();

      const reset = await request(app).post('/api/v1/auth/reset-password')
        .send({ token, contrasena: 'Nueva456y' });
      expect(reset.status).toBe(200);

      // La clave vieja ya no funciona; la nueva sí.
      const vieja = await request(app).post('/api/v1/auth/login').send({ correo, contrasena: 'Vieja123x' });
      expect(vieja.status).toBe(401);
      const nueva = await request(app).post('/api/v1/auth/login').send({ correo, contrasena: 'Nueva456y' });
      expect(nueva.status).toBe(200);
    });

    it('el token es de un solo uso (el segundo intento falla)', async () => {
      const correo = `reset2_${Date.now()}@demo.co`;
      await registrarCliente({ correo, contrasena: 'Vieja123x' });
      const { body } = await request(app).post('/api/v1/auth/forgot-password').send({ correo });
      const token = body.token_dev;
      await request(app).post('/api/v1/auth/reset-password').send({ token, contrasena: 'Nueva456y' });
      const segundo = await request(app).post('/api/v1/auth/reset-password').send({ token, contrasena: 'Otra789z' });
      expect(segundo.status).toBe(422);
      expect(segundo.body.error.code).toBe('TOKEN_INVALIDO');
    });

    it('no revela si el correo existe', async () => {
      const r = await request(app).post('/api/v1/auth/forgot-password').send({ correo: 'noexiste@demo.co' });
      expect(r.status).toBe(200);
      expect(r.body.token_dev).toBeFalsy();
    });

    it('rechaza un token inválido', async () => {
      const r = await request(app).post('/api/v1/auth/reset-password')
        .send({ token: 'x'.repeat(64), contrasena: 'Nueva456y' });
      expect(r.status).toBe(422);
    });
  });
});
