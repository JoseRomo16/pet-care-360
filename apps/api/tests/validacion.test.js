import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, futura } from './helpers.js';
import { closePool } from '../src/config/db.js';

afterAll(closePool);
const auth = (t) => ({ Authorization: `Bearer ${t}` });

// QA P1-3: los mensajes de validación llegaban en inglés («Too big: expected string to have <=255 characters»).
describe('Mensajes de validación en español, con el campo por su nombre legible', () => {
  async function cliente() {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Val', especie: 'Canino', sexo: 'M' });
    return { token, idMascota: m.body.id_mascota };
  }

  it('«Indicaciones» de más de 255 caracteres: «Máximo 255 caracteres», nombrando el campo', async () => {
    const c = await cliente();
    const base = { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, fecha: futura('01-14'), hora_inicio: '09:00', observaciones: 'x'.repeat(300) };
    for (const [ruta, extra] of [['/api/v1/pagos/checkout-cita', { medio_pago: 'Tarjeta' }], ['/api/v1/citas', {}]]) {
      const r = await request(app).post(ruta).set(auth(c.token)).send({ ...base, ...extra });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
      expect(r.body.error.details).toEqual([{ campo: 'observaciones', etiqueta: 'Indicaciones', mensaje: 'Máximo 255 caracteres' }]);
      expect(JSON.stringify(r.body)).not.toMatch(/Too big|expected string|Invalid input/);
    }
  });

  it('campos que faltan, tipos erróneos y valores fuera de lista también salen en español', async () => {
    const c = await cliente();
    const r = await request(app).post('/api/v1/citas').set(auth(c.token))
      .send({ id_mascota: 'abc', id_servicio: 1, fecha: 'ayer', hora_inicio: '9' });
    expect(r.status).toBe(400);
    const por = Object.fromEntries(r.body.error.details.map((d) => [d.campo, d.mensaje]));
    expect(por.id_mascota).toBe('Escribe un número');
    expect(por.id_personal).toBe('Este campo es obligatorio');
    expect(por.fecha).toBe('Fecha no válida (AAAA-MM-DD)');
    expect(por.hora_inicio).toBe('Formato HH:MM'); // los mensajes escritos a mano en el esquema se respetan
    const e = await request(app).patch('/api/v1/citas/1/estado').set(auth(c.token)).send({ estado: 'Inventada' });
    expect(e.body.error.details[0].mensaje).toBe('Elige una opción válida');
    const extra = await request(app).post('/api/v1/mascotas').set(auth(c.token)).send({ nombre: 'X', especie: 'Canino', sexo: 'M', inventado: 1 });
    expect(extra.status).toBe(400);
    expect(JSON.stringify(extra.body)).not.toMatch(/Unrecognized|unrecognized/);
  });
});

// QA ronda A: entradas hostiles que acababan en 500 o en datos basura.
describe('Entradas hostiles responden con un error del cliente, no con 500', () => {
  it('JSON mal formado: 400 en español, sin el mensaje interno del analizador', async () => {
    const r = await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{"correo": ');
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('JSON_INVALIDO');
    expect(JSON.stringify(r.body)).not.toMatch(/Unexpected|position/);
  });

  it('cuerpo de más de 100 kb: 413', async () => {
    const r = await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json')
      .send(JSON.stringify({ correo: 'a@b.co', contrasena: 'x'.repeat(200_000) }));
    expect(r.status).toBe(413);
  });

  it('un id fuera del rango de enteros de PostgreSQL es 400 (antes 500)', async () => {
    const { token } = await registrarCliente();
    for (const ruta of ['/api/v1/citas/99999999999999', '/api/v1/mascotas/99999999999999']) {
      const r = await request(app).get(ruta).set(auth(token));
      expect(r.status).toBe(400);
    }
  });

  it('el nombre de la mascota no puede ser solo espacios', async () => {
    const { token } = await registrarCliente();
    const r = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: '   ', especie: 'Canino', sexo: 'M' });
    expect(r.status).toBe(400);
    const ok = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: '  Toby  ', especie: 'Canino', sexo: 'M' });
    expect(ok.status).toBe(201);
    expect(ok.body.nombre).toBe('Toby');
  });
});
