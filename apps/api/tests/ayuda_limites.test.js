import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';

// Límite REAL por IP del formulario «Necesito ayuda» (middleware/rateLimit.js → ayudaLimiter). En pruebas los límites se relajan,
// salvo que AYUDA_LIMITE_IP_MAX esté puesta a propósito: así esta prueba ejercita el limitador cableado en la ruta, no uno de juguete.
vi.hoisted(() => { process.env.AYUDA_LIMITE_IP_MAX = '3'; });
const { default: request } = await import('supertest');
const { app, registrarCliente, loginAdmin } = await import('./helpers.js');
const { closePool, query } = await import('../src/config/db.js');
const { env } = await import('../src/config/env.js');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const nueva = (token, o = {}) => request(app).post('/api/v1/ayuda/solicitudes').set(auth(token))
  .send({ clave: randomUUID(), categoria: 'otro', asunto: 'Prueba del límite', mensaje: 'Mensaje de prueba del límite por IP.', ...o });

let previoCorreo;
beforeAll(() => { previoCorreo = env.soporte.correo; env.soporte.correo = 'soporte.prueba@example.test'; Object.assign(env.ayuda, { maxAbiertas: 1000, maxNuevasDia: 1000 }); });
afterAll(async () => { env.soporte.correo = previoCorreo; await closePool(); });

describe('Límite por IP de «Necesito ayuda» (AYUDA_LIMITE_IP_MAX)', () => {
  it('toma el valor de la variable', () => {
    expect(env.ayuda.ipMax).toBe(3);
  });

  it('a la 4.ª petición de envío responde 429 con el correo de soporte, sin guardar nada, y lo ya guardado no se pierde', async () => {
    const { token, usuario } = await registrarCliente();
    const guardadas = [];
    for (let i = 0; i < 3; i += 1) {
      const r = await nueva(token, { asunto: `Límite IP ${i}` });
      expect(r.status).toBe(201);
      guardadas.push(r.body.id_solicitud);
    }
    const lo_escrito = { asunto: 'No debe guardarse', mensaje: 'Esto llega cuando ya se alcanzó el límite por IP.' };
    const bloqueada = await nueva(token, lo_escrito);
    expect(bloqueada.status).toBe(429);
    expect(bloqueada.body.error).toMatchObject({ code: 'DEMASIADAS_PETICIONES', details: { correo_soporte: 'soporte.prueba@example.test' } });
    expect(bloqueada.body.error.message).toContain('no se pierde');
    expect((await query('SELECT count(*)::int AS n FROM soporte_solicitud WHERE id_usuario = $1', [usuario.id_usuario])).rows[0].n).toBe(3);
    expect((await query('SELECT count(*)::int AS n FROM soporte_solicitud WHERE asunto = $1', [lo_escrito.asunto])).rows[0].n).toBe(0);

    // También cuenta responder (es otro envío), pero leer y cerrar no.
    expect((await request(app).post(`/api/v1/ayuda/solicitudes/${guardadas[0]}/mensajes`).set(auth(token)).send({ texto: 'Otra cosa' })).status).toBe(429);
    expect((await request(app).get(`/api/v1/ayuda/solicitudes/${guardadas[0]}`).set(auth(token))).status).toBe(200);
    expect((await request(app).get('/api/v1/ayuda/solicitudes').set(auth(token))).status).toBe(200);
    expect((await request(app).post(`/api/v1/ayuda/solicitudes/${guardadas[0]}/cerrar`).set(auth(token))).status).toBe(200);
  });

  it('el administrador no cuenta: puede responder todas las que quiera aunque la IP ya esté al límite', async () => {
    const admin = await loginAdmin();
    const { token } = await registrarCliente();
    const id = (await query('SELECT id_solicitud FROM soporte_solicitud ORDER BY id_solicitud DESC LIMIT 1')).rows[0].id_solicitud;
    for (let i = 0; i < 6; i += 1) {
      const r = await request(app).post(`/api/v1/ayuda/solicitudes/${id}/mensajes`).set(auth(admin)).send({ texto: `Respuesta número ${i}` });
      expect(r.status, `respuesta ${i}`).toBe(201);
    }
    expect(token).toBeTruthy();
  });
});
