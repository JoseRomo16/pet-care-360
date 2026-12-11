import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginPersonal, llegaElDiaDe } from './helpers.js';
import { closePool } from '../src/config/db.js';

afterAll(closePool);

// Spec: specs/features/06-personal.md
// Seed: servicio 3 = Baño (sin veterinario) · personal 1 = Carlos (vet) · personal 2 = Diana (estilista).
const CARLOS = 'carlos.vet@vetsur.co';
const DIANA = 'diana.estetica@vetsur.co';
const auth = (t) => ({ Authorization: `Bearer ${t}` });

// Baño (3) lo atiende la estilista; a Carlos (veterinario) se le agenda una consulta (1).
async function citaPara(idPersonal, fecha, hora) {
  const idServicio = idPersonal === 1 ? 1 : 3;
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token))
    .send({ nombre: 'Agenda', especie: 'Felino', sexo: 'H' });
  const c = await request(app).post('/api/v1/citas').set(auth(token))
    .send({ id_mascota: m.body.id_mascota, id_servicio: idServicio, id_personal: idPersonal, fecha, hora_inicio: hora });
  expect(c.status).toBe(201);
  return c.body.id_cita;
}

describe('Personal (RF-07, RF-08 · CP-06, CP-08)', () => {
  it('inicia sesión con rol Personal', async () => {
    const r = await request(app).post('/api/v1/auth/login')
      .send({ correo: DIANA, contrasena: 'Personal123*' });
    expect(r.status).toBe(200);
    expect(r.body.usuario.rol).toBe('Personal');
    expect(r.body.usuario.contrasena_hash).toBeUndefined();
  });

  it('ve solo su agenda, aunque filtre por otro profesional', async () => {
    const deDiana = await citaPara(2, '2027-06-01', '09:00');
    const deCarlos = await citaPara(1, '2027-06-01', '09:00');
    const tok = await loginPersonal(DIANA);

    const r = await request(app).get('/api/v1/citas').set(auth(tok));
    expect(r.status).toBe(200);
    const ids = r.body.map((c) => c.id_cita);
    expect(ids).toContain(deDiana);
    expect(ids).not.toContain(deCarlos);
    expect(r.body.every((c) => c.id_personal === 2)).toBe(true);

    const filtrado = await request(app).get('/api/v1/citas?id_personal=1').set(auth(tok));
    expect(filtrado.body.every((c) => c.id_personal === 2)).toBe(true);
  });

  it('CP-06 el personal asignado realiza la cita y registra el tratamiento', async () => {
    const id = await citaPara(2, '2027-06-02', '10:00');
    const tok = await loginPersonal(DIANA);

    const pronto = await request(app).post(`/api/v1/citas/${id}/tratamiento`).set(auth(tok))
      .send({ tipo_tratamiento: 'Baño', descripcion: 'x' });
    expect(pronto.status).toBe(422);

    const conf = await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(tok)).send({ estado: 'Confirmada' });
    expect(conf.status).toBe(200);
    await llegaElDiaDe(id);
    const real = await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(tok)).send({ estado: 'Realizada' });
    expect(real.status).toBe(200);

    const trat = await request(app).post(`/api/v1/citas/${id}/tratamiento`).set(auth(tok))
      .send({ tipo_tratamiento: 'Baño', descripcion: 'Baño y corte de uñas' });
    expect(trat.status).toBe(201);
    expect(trat.body.id_cita).toBe(id);

    const det = await request(app).get(`/api/v1/citas/${id}`).set(auth(tok));
    expect(det.status).toBe(200);
    expect(det.body.tratamiento.descripcion).toBe('Baño y corte de uñas');
  });

  it('CP-08 no ve ni opera citas de otro profesional (404)', async () => {
    const deDiana = await citaPara(2, '2027-06-03', '11:00');
    const tok = await loginPersonal(CARLOS);

    const ver = await request(app).get(`/api/v1/citas/${deDiana}`).set(auth(tok));
    expect(ver.status).toBe(404);
    const estado = await request(app).patch(`/api/v1/citas/${deDiana}/estado`).set(auth(tok))
      .send({ estado: 'Confirmada' });
    expect(estado.status).toBe(404);
    const trat = await request(app).post(`/api/v1/citas/${deDiana}/tratamiento`).set(auth(tok))
      .send({ tipo_tratamiento: 'Baño', descripcion: 'x' });
    expect(trat.status).toBe(404);
  });

  it('no puede hacer acciones de cliente ni escribir el catálogo (403)', async () => {
    const tok = await loginPersonal(CARLOS);
    const cita = await request(app).post('/api/v1/citas').set(auth(tok))
      .send({ id_mascota: 1, id_servicio: 3, id_personal: 1, fecha: '2027-06-04', hora_inicio: '08:00' });
    expect(cita.status).toBe(403);
    expect((await request(app).get('/api/v1/mascotas').set(auth(tok))).status).toBe(403);
    expect((await request(app).get('/api/v1/suscripciones').set(auth(tok))).status).toBe(403);
    const plan = await request(app).post('/api/v1/planes').set(auth(tok))
      .send({ nombre: 'X', precio: 1, vigencia_dias: 30 });
    expect(plan.status).toBe(403);
    // Lectura del catálogo sí permitida.
    expect((await request(app).get('/api/v1/servicios').set(auth(tok))).status).toBe(200);
  });
});
