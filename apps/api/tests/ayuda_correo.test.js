import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';

// Un fallo del correo NUNCA deshace ni bloquea lo guardado: la solicitud y la respuesta quedan en la bandeja, y el aviso fallido
// se «libera» (no queda marcado como enviado) para poder reintentarse.
vi.mock('../src/mail/transporte.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, enviarCorreo: vi.fn(async () => false) };
});
const { default: request } = await import('supertest');
const { app, registrarCliente, loginAdmin } = await import('./helpers.js');
const { closePool, query } = await import('../src/config/db.js');
const { env } = await import('../src/config/env.js');
const { enviarCorreo } = await import('../src/mail/transporte.js');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
let previoCorreo;
beforeAll(() => { previoCorreo = env.soporte.correo; env.soporte.correo = 'soporte.prueba@example.test'; });
afterAll(async () => { env.soporte.correo = previoCorreo; await closePool(); });

describe('«Necesito ayuda» con el correo caído', () => {
  it('la solicitud y la respuesta se guardan igual, y los avisos que fallaron quedan liberados', async () => {
    const admin = await loginAdmin();
    const { token } = await registrarCliente();
    vi.mocked(enviarCorreo).mockClear();
    const r = await request(app).post('/api/v1/ayuda/solicitudes').set(auth(token))
      .send({ clave: randomUUID(), categoria: 'cuenta', asunto: 'Con el correo caído', mensaje: 'Esto debe quedar guardado aunque falle el correo.' });
    expect(r.status).toBe(201);
    const id = r.body.id_solicitud;
    expect(enviarCorreo).toHaveBeenCalled(); // se intentó (confirmación y aviso a soporte)
    expect((await request(app).get(`/api/v1/ayuda/solicitudes/${id}`).set(auth(admin))).body.mensajes).toHaveLength(1);
    const reclamos = async () => (await query(`SELECT count(*)::int AS n FROM notificacion_enviada WHERE tipo LIKE 'ayuda_%' AND id_entidad = $1`, [id])).rows[0].n;
    expect(await reclamos()).toBe(0); // un aviso que no salió no queda marcado como enviado

    const resp = await request(app).post(`/api/v1/ayuda/solicitudes/${id}/mensajes`).set(auth(admin)).send({ texto: 'Respuesta que no pudo avisarse por correo.' });
    expect(resp.status).toBe(201);
    expect(resp.body.estado).toBe('Respondida');
    expect(await reclamos()).toBe(0);
    // La persona la ve en la app aunque el correo no llegó.
    const vista = await request(app).get(`/api/v1/ayuda/solicitudes/${id}`).set(auth(token));
    expect(vista.body).toMatchObject({ estado: 'Respondida', respuesta_nueva: true });
    expect(vista.body.mensajes.at(-1).texto).toBe('Respuesta que no pudo avisarse por correo.');
  });
});
