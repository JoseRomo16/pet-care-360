import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, llegaElDiaDe } from './helpers.js';
import { closePool } from '../src/config/db.js';

afterAll(closePool);

// Seed: servicio 1 = Consulta (requiere vet), servicio 3 = Baño (no), personal 1 = vet, 2 = estilista.
async function nuevaMascota(token) {
  const m = await request(app).post('/api/v1/mascotas').set('Authorization', `Bearer ${token}`)
    .send({ nombre: 'Citas', especie: 'Canino', sexo: 'M' });
  return m.body.id_mascota;
}

describe('Citas (RF-06, RF-07, RF-08, RF-12)', () => {
  it('CP-05 programa una cita (servicio sin veterinario)', async () => {
    const { token } = await registrarCliente();
    const idMascota = await nuevaMascota(token);
    const r = await request(app).post('/api/v1/citas').set('Authorization', `Bearer ${token}`)
      .send({ id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: '2027-01-15', hora_inicio: '09:00' });
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe('Programada');
    expect(r.body.hora_fin).toBe('10:00:00'); // 09:00 + 60 min del servicio
  });

  it('rechaza servicio que requiere veterinario con personal no veterinario (422)', async () => {
    const { token } = await registrarCliente();
    const idMascota = await nuevaMascota(token);
    const r = await request(app).post('/api/v1/citas').set('Authorization', `Bearer ${token}`)
      .send({ id_mascota: idMascota, id_servicio: 1, id_personal: 2, fecha: '2027-01-15', hora_inicio: '11:00' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('REQUIERE_VETERINARIO');
  });

  it('rechaza solapamiento de horario del mismo personal (422)', async () => {
    const { token } = await registrarCliente();
    const idMascota = await nuevaMascota(token);
    await request(app).post('/api/v1/citas').set('Authorization', `Bearer ${token}`)
      .send({ id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: '2027-02-01', hora_inicio: '08:00' });
    const r = await request(app).post('/api/v1/citas').set('Authorization', `Bearer ${token}`)
      .send({ id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: '2027-02-01', hora_inicio: '08:20' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CITA_SOLAPADA');
  });

  it('CP-06 y CP-07: realizar, registrar tratamiento y calificar', async () => {
    const { token } = await registrarCliente();
    const adminTok = await loginAdmin();
    const idMascota = await nuevaMascota(token);
    const cita = await request(app).post('/api/v1/citas').set('Authorization', `Bearer ${token}`)
      .send({ id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: '2027-03-01', hora_inicio: '14:00' });
    const id = cita.body.id_cita;

    // No se puede registrar tratamiento antes de Realizada
    const pronto = await request(app).post(`/api/v1/citas/${id}/tratamiento`)
      .set('Authorization', `Bearer ${adminTok}`).send({ tipo_tratamiento: 'Baño', descripcion: 'x' });
    expect(pronto.status).toBe(422);

    await request(app).patch(`/api/v1/citas/${id}/estado`).set('Authorization', `Bearer ${adminTok}`).send({ estado: 'Confirmada' });

    // Antes del día de la cita no se puede marcar Realizada
    const antes = await request(app).patch(`/api/v1/citas/${id}/estado`)
      .set('Authorization', `Bearer ${adminTok}`).send({ estado: 'Realizada' });
    expect(antes.status).toBe(422);
    expect(antes.body.error.code).toBe('FECHA_NO_ALCANZADA');

    await llegaElDiaDe(id);
    const real = await request(app).patch(`/api/v1/citas/${id}/estado`)
      .set('Authorization', `Bearer ${adminTok}`).send({ estado: 'Realizada' });
    expect(real.status).toBe(200);

    const trat = await request(app).post(`/api/v1/citas/${id}/tratamiento`)
      .set('Authorization', `Bearer ${adminTok}`).send({ tipo_tratamiento: 'Baño', descripcion: 'Baño completo' });
    expect(trat.status).toBe(201);

    const cal1 = await request(app).post(`/api/v1/citas/${id}/calificacion`)
      .set('Authorization', `Bearer ${token}`).send({ puntaje: 5, comentario: 'Excelente' });
    expect(cal1.status).toBe(201);

    const cal2 = await request(app).post(`/api/v1/citas/${id}/calificacion`)
      .set('Authorization', `Bearer ${token}`).send({ puntaje: 3 });
    expect(cal2.status).toBe(422);
    expect(cal2.body.error.code).toBe('YA_CALIFICADA');
  });

  it('transición de estado inválida (422)', async () => {
    const { token } = await registrarCliente();
    const adminTok = await loginAdmin();
    const idMascota = await nuevaMascota(token);
    const cita = await request(app).post('/api/v1/citas').set('Authorization', `Bearer ${token}`)
      .send({ id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: '2027-04-01', hora_inicio: '10:00' });
    // Programada -> Realizada no es válida (debe pasar por Confirmada)
    const r = await request(app).patch(`/api/v1/citas/${cita.body.id_cita}/estado`)
      .set('Authorization', `Bearer ${adminTok}`).send({ estado: 'Realizada' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('ESTADO_INVALIDO');
  });

  it('CP-08 un cliente no ve la cita de otro (404)', async () => {
    const a = await registrarCliente();
    const b = await registrarCliente();
    const idMascota = await nuevaMascota(a.token);
    const cita = await request(app).post('/api/v1/citas').set('Authorization', `Bearer ${a.token}`)
      .send({ id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: '2027-05-01', hora_inicio: '10:00' });
    const r = await request(app).get(`/api/v1/citas/${cita.body.id_cita}`)
      .set('Authorization', `Bearer ${b.token}`);
    expect(r.status).toBe(404);
  });
});
