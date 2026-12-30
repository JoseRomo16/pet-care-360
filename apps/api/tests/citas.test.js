import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, llegaElDiaDe, agendar, futura } from './helpers.js';
import { closePool } from '../src/config/db.js';
import { nombreFestivo } from '../src/utils/festivos.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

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
    const r = await agendar(token, { id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: futura('01-15'), hora_inicio: '09:00' });
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe('Programada');
    expect(r.body.hora_fin).toBe('10:00:00'); // 09:00 + 60 min del servicio
  });

  it('rechaza servicio que requiere veterinario con personal no veterinario (422)', async () => {
    const { token } = await registrarCliente();
    const idMascota = await nuevaMascota(token);
    const r = await agendar(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 2, fecha: futura('01-15'), hora_inicio: '11:00' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('REQUIERE_VETERINARIO');
  });

  it('festivos de Colombia: sin horarios (con motivo) y no se puede agendar', async () => {
    const { token } = await registrarCliente();
    const idMascota = await nuevaMascota(token);
    // La próxima Navidad (festivo fijo) y el primer día atendible que la sigue.
    const hoy = ahoraNegocio().fecha;
    const navidad = `${Number(hoy.slice(0, 4)) + (hoy.slice(5) < '12-25' ? 0 : 1)}-12-25`;
    let normal = navidad;
    do { normal = new Date(Date.parse(`${normal}T00:00:00Z`) + 86400000).toISOString().slice(0, 10); } while (nombreFestivo(normal));
    const disp = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=3&fecha=${navidad}`)
      .set('Authorization', `Bearer ${token}`);
    expect(disp.status).toBe(200);
    expect(disp.body.horarios).toEqual([]);
    expect(disp.body.motivo_sin_horarios).toBe('Festivo: Navidad');

    const habil = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=3&fecha=${normal}`)
      .set('Authorization', `Bearer ${token}`);
    expect(habil.body.horarios.length).toBeGreaterThan(0);
    expect(habil.body.motivo_sin_horarios).toBeNull();

    const r = await agendar(token, { id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: navidad, hora_inicio: '09:00' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('DIA_SIN_ATENCION');
  });

  it('el detalle de la cita expone la categoría del servicio', async () => {
    const { token } = await registrarCliente();
    const idMascota = await nuevaMascota(token);
    const c = await agendar(token, { id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: futura('01-20'), hora_inicio: '10:00' });
    const d = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set('Authorization', `Bearer ${token}`);
    expect(d.body.categoria).toBe('Estética');
  });

  it('rechaza solapamiento de horario del mismo personal (422)', async () => {
    const { token } = await registrarCliente();
    const idMascota = await nuevaMascota(token);
    await agendar(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: futura('02-01'), hora_inicio: '08:00' });
    const r = await agendar(token, { id_mascota: idMascota, id_servicio: 1, id_personal: 1, fecha: futura('02-01'), hora_inicio: '08:30' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CITA_SOLAPADA');
  });

  it('CP-06 y CP-07: realizar, registrar tratamiento y calificar', async () => {
    const { token } = await registrarCliente();
    const adminTok = await loginAdmin();
    const idMascota = await nuevaMascota(token);
    const cita = await agendar(token, { id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: futura('03-01'), hora_inicio: '14:00' });
    const id = cita.body.id_cita;

    // No se puede registrar tratamiento antes de Realizada
    const pronto = await request(app).post(`/api/v1/citas/${id}/tratamiento`)
      .set('Authorization', `Bearer ${adminTok}`).send({ tipo_tratamiento: 'Baño', descripcion: 'x' });
    expect(pronto.status).toBe(422);

    await request(app).patch(`/api/v1/citas/${id}/estado`).set('Authorization', `Bearer ${adminTok}`).send({ estado: 'Confirmada' });

    // Antes de la hora de inicio no se puede marcar Realizada
    const antes = await request(app).patch(`/api/v1/citas/${id}/estado`)
      .set('Authorization', `Bearer ${adminTok}`).send({ estado: 'Realizada' });
    expect(antes.status).toBe(422);
    expect(antes.body.error.code).toBe('VISITA_NO_INICIADA'); // desde la hora de inicio, no desde el día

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
    const cita = await agendar(token, { id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: futura('04-01'), hora_inicio: '10:00' });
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
    const cita = await agendar(a.token, { id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: futura('05-04'), hora_inicio: '10:00' });
    const r = await request(app).get(`/api/v1/citas/${cita.body.id_cita}`)
      .set('Authorization', `Bearer ${b.token}`);
    expect(r.status).toBe(404);
  });
});

describe('La visita segura: lo que el profesional necesita saber (QA P1-1, P1-2)', () => {
  const auth = (t) => ({ Authorization: `Bearer ${t}` });

  it('P1-1 el profesional y el administrador reciben alergias, sexo, edad y esterilización; el cliente no se las reenvía', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({
      nombre: 'Alergia', especie: 'Canino', sexo: 'H', fecha_nacimiento: '2020-03-10', esterilizado: true,
      condiciones_medicas: 'Alérgica a la penicilina' });
    const c = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, fecha: futura('06-01'), hora_inicio: '14:00' });
    const personal = await loginPersonal();
    const d = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set(auth(personal));
    expect(d.status).toBe(200);
    expect(d.body.mascota).toMatchObject({
      nombre: 'Alergia', condiciones_medicas: 'Alérgica a la penicilina', sexo: 'H', fecha_nacimiento: '2020-03-10', esterilizado: true });
    const admin = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set(auth(await loginAdmin()));
    expect(admin.body.mascota.condiciones_medicas).toBe('Alérgica a la penicilina');
    // El cliente ve su propia cita sin esos campos (ya los conoce y no hay por qué reenviarlos)
    const propia = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set(auth(token));
    expect(propia.body.mascota).not.toHaveProperty('condiciones_medicas');
    // Otro profesional (sin la cita) sigue recibiendo 404
    const otro = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set(auth(await loginPersonal('diana.estetica@vetsur.co')));
    expect(otro.status).toBe(404);
  });

  it('P1-1 la alergia sigue visible para el profesional aunque el cliente retire el consentimiento de datos de la mascota', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({
      nombre: 'Retiro', especie: 'Felino', sexo: 'M', condiciones_medicas: 'Asma felina' });
    const c = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, fecha: futura('06-02'), hora_inicio: '08:00' });
    const retiro = await request(app).delete('/api/v1/consentimientos/datos_mascota').set(auth(token));
    expect(retiro.status).toBeLessThan(300);
    const d = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set(auth(await loginPersonal()));
    expect(d.body.mascota.condiciones_medicas).toBe('Asma felina');
  });

  it('P1-1 sin condiciones registradas el campo llega vacío (la web escribe «Sin condiciones registradas»)', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Sana', especie: 'Canino', sexo: 'M' });
    const c = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, fecha: futura('06-03'), hora_inicio: '08:00' });
    const d = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set(auth(await loginPersonal()));
    expect(d.body.mascota.condiciones_medicas).toBeNull();
  });

  it('P1-2 la agenda se filtra por rango de fechas (desde/hasta) y solo trae las visitas del profesional', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Rango', especie: 'Canino', sexo: 'M' });
    const dentro = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, fecha: futura('07-10'), hora_inicio: '09:00' });
    const fuera = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, fecha: futura('07-25'), hora_inicio: '09:00' });
    const personal = await loginPersonal();
    const r = await request(app).get('/api/v1/citas').query({ desde: futura('07-05'), hasta: futura('07-18') }).set(auth(personal));
    expect(r.status).toBe(200);
    const ids = r.body.map((x) => x.id_cita);
    expect(ids).toContain(dentro.body.id_cita);
    expect(ids).not.toContain(fuera.body.id_cita);
    // «Por confirmar»: todas las Programadas sin importar la fecha
    const todas = await request(app).get('/api/v1/citas').query({ estado: 'Programada' }).set(auth(personal));
    expect(todas.body.map((x) => x.id_cita)).toEqual(expect.arrayContaining([dentro.body.id_cita, fuera.body.id_cita]));
    // La agenda de otro profesional no incluye estas visitas
    const diana = await request(app).get('/api/v1/citas').query({ desde: futura('07-05'), hasta: futura('07-30') }).set(auth(await loginPersonal('diana.estetica@vetsur.co')));
    expect(diana.body.map((x) => x.id_cita)).not.toContain(dentro.body.id_cita);
  });

  it('las políticas de tiempo viajan de la API (la web no repite los números)', async () => {
    const { token } = await registrarCliente();
    const r = await request(app).get('/api/v1/citas/politicas').set(auth(token));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      cancelar_antelacion_min: 120, reprogramar_antelacion_min: 120, no_atendida_espera_min: 15, politica_no_atendida_activa: true });
  });
});
