import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, llegaElDiaDe, agendar, futura, diaAtendible } from './helpers.js';
import { closePool, query } from '../src/config/db.js';

afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('Calificaciones para el administrador (QA B11)', () => {
  it('lista el resumen por profesional y los comentarios; solo el administrador', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Calif', especie: 'Canino', sexo: 'M' });
    const c = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: 3, id_personal: 2, fecha: futura('09-01'), hora_inicio: '09:00' });
    expect(c.status).toBe(201);
    const id = c.body.id_cita;
    const admin = await loginAdmin();
    await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
    await llegaElDiaDe(id);
    await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(admin)).send({ estado: 'Realizada' });
    const cal = await request(app).post(`/api/v1/citas/${id}/calificacion`).set(auth(token)).send({ puntaje: 4, comentario: 'Muy amable QA' });
    expect(cal.status).toBe(201);

    const r = await request(app).get('/api/v1/personal/calificaciones').set(auth(admin));
    expect(r.status).toBe(200);
    expect(r.body.total).toBeGreaterThanOrEqual(1);
    const diana = r.body.profesionales.find((p) => p.id_personal === 2);
    expect(diana.total).toBeGreaterThanOrEqual(1);
    expect(diana.promedio).toBeGreaterThanOrEqual(1);
    const item = r.body.calificaciones.find((x) => x.id_cita === id);
    expect(item).toMatchObject({ puntaje: 4, comentario: 'Muy amable QA', id_personal: 2, servicio: expect.any(String), mascota: 'Calif' });

    expect((await request(app).get('/api/v1/personal/calificaciones').set(auth(token))).status).toBe(403);
    expect((await request(app).get('/api/v1/personal/calificaciones').set(auth(await loginPersonal()))).status).toBe(403);
    expect((await request(app).get('/api/v1/personal/calificaciones')).status).toBe(401);
  });
});

describe('Servicios sin profesional (QA M6)', () => {
  it('marca atendible=false sin quitar el servicio, en el catálogo público y en /servicios', async () => {
    const { token } = await registrarCliente();
    const antes = await request(app).get('/api/v1/catalogo/publico');
    const bano = (r) => r.body.servicios.find((s) => s.id_servicio === 3);
    expect(bano(antes).atendible).toBe(true);

    await query(`UPDATE personal SET estado = 'Inactivo' WHERE cargo = 'Estilista'`);
    try {
      const pub = await request(app).get('/api/v1/catalogo/publico');
      expect(bano(pub).atendible).toBe(false); // sigue en la lista (precios de la portada)
      expect(pub.body.servicios.find((s) => s.id_servicio === 1).atendible).toBe(true);
      const lista = await request(app).get('/api/v1/servicios').set(auth(token));
      expect(lista.body.find((s) => s.id_servicio === 3).atendible).toBe(false);
      const disp = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=3&fecha=${futura('09-06')}`).set(auth(token));
      expect(disp.body.motivo_sin_horarios).toBe('Sin profesionales disponibles para este servicio');
    } finally {
      await query(`UPDATE personal SET estado = 'Disponible' WHERE cargo = 'Estilista'`);
    }
  });
});

/** El primer domingo atendible a partir de 130 días. */
function domingo() {
  let d = diaAtendible(130);
  for (let n = 130; new Date(`${d}T00:00:00Z`).getUTCDay() !== 0; n += 1) d = diaAtendible(n + 1);
  return d;
}

describe('Disponibilidad de hoy (QA B10)', () => {
  it('un domingo hábil sí tiene horarios (la jornada incluye domingos) y la fecha lejana no trae motivo', async () => {
    const { token } = await registrarCliente();
    const r = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=3&fecha=${domingo()}`).set(auth(token)); // domingo
    expect(r.body.horarios.length).toBeGreaterThan(0);
    expect(r.body.motivo_sin_horarios).toBeNull();
  });
});
