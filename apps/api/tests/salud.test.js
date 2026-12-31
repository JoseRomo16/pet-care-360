import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import {
  app, registrarCliente, loginAdmin, loginClienteDemo, loginPersonal, llegaElDiaDe, agendar, futura } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { estadoVacuna } from '../src/modules/mascotas/mascotas.service.js';

afterAll(closePool);

// Specs: features/05-citas.md ("En camino", peso en tratamiento) y 02-mascotas.md (historial).
// Seed: servicio 2 = Vacunación (vet) · 3 = Baño (estilista) · personal 1 = Carlos · 2 = Diana.
const CARLOS = 'carlos.vet@vetsur.co';
const DIANA = 'diana.estetica@vetsur.co';
const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function clienteConMascota(nombre = 'Salud') {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token))
    .send({ nombre, especie: 'Canino', sexo: 'M', peso_kg: 10 });
  return { token, idMascota: m.body.id_mascota };
}

async function nuevaCita(token, idMascota, { servicio = 3, personal = 2, fecha, hora }) {
  const c = await agendar(token, {
    id_mascota: idMascota, id_servicio: servicio, id_personal: personal, fecha, hora_inicio: hora,
  });
  expect(c.status).toBe(201);
  return c.body.id_cita;
}

/** Cita Confirmada y movida a hoy (zona del negocio). */
async function citaConfirmadaHoy(token, idMascota, opts) {
  const id = await nuevaCita(token, idMascota, opts);
  const admin = await loginAdmin();
  await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
  await llegaElDiaDe(id);
  return id;
}

/** Cita Realizada hoy, con el profesional indicado. */
async function citaRealizada(token, idMascota, opts) {
  const id = await citaConfirmadaHoy(token, idMascota, opts);
  const admin = await loginAdmin();
  const r = await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(admin)).send({ estado: 'Realizada' });
  expect(r.status).toBe(200);
  return id;
}

function sumarDias(n) {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
  const [y, m, d] = hoy.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

describe('En camino con llegada estimada (spec 05)', () => {
  it('el profesional asignado avisa y actualiza la llegada; el cliente la ve', async () => {
    const { token, idMascota } = await clienteConMascota();
    const id = await citaConfirmadaHoy(token, idMascota, { fecha: futura('09-01'), hora: '09:00' });
    const diana = await loginPersonal(DIANA);

    const r = await request(app).post(`/api/v1/citas/${id}/en-camino`).set(auth(diana)).send({ minutos: 15 });
    expect(r.status).toBe(200);
    expect(r.body.id_cita).toBe(id);
    expect(r.body.mascota.nombre).toBe('Salud');       // misma forma que GET /citas/:id
    expect(r.body.personal.nombre).toBe('Diana Rojas');
    const desde = new Date(r.body.en_camino_desde).getTime();
    const llegada = new Date(r.body.llegada_estimada).getTime();
    expect(llegada - desde).toBe(15 * 60 * 1000);

    const otra = await request(app).post(`/api/v1/citas/${id}/en-camino`).set(auth(diana)).send({ minutos: 40 });
    expect(otra.status).toBe(200);
    expect(new Date(otra.body.llegada_estimada).getTime() - new Date(otra.body.en_camino_desde).getTime())
      .toBe(40 * 60 * 1000);

    const det = await request(app).get(`/api/v1/citas/${id}`).set(auth(token));
    expect(det.body.llegada_estimada).toBe(otra.body.llegada_estimada);
    const lista = await request(app).get(`/api/v1/citas?id_mascota=${idMascota}`).set(auth(token));
    expect(lista.body[0].en_camino_desde).toBe(otra.body.en_camino_desde);
    expect(lista.body[0].llegada_estimada).toBe(otra.body.llegada_estimada);

    // Al cerrar la cita se limpia el aviso.
    const real = await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(diana)).send({ estado: 'Realizada' });
    expect(real.status).toBe(200);
    expect(real.body.en_camino_desde).toBeNull();
    expect(real.body.llegada_estimada).toBeNull();
  });

  it('solo el Personal asignado: otro profesional 404, cliente y admin 403', async () => {
    const { token, idMascota } = await clienteConMascota();
    const id = await citaConfirmadaHoy(token, idMascota, { fecha: futura('09-02'), hora: '09:00' });
    const carlos = await loginPersonal(CARLOS);
    const admin = await loginAdmin();

    expect((await request(app).post(`/api/v1/citas/${id}/en-camino`).set(auth(carlos)).send({ minutos: 10 })).status).toBe(404);
    expect((await request(app).post(`/api/v1/citas/${id}/en-camino`).set(auth(token)).send({ minutos: 10 })).status).toBe(403);
    expect((await request(app).post(`/api/v1/citas/${id}/en-camino`).set(auth(admin)).send({ minutos: 10 })).status).toBe(403);
  });

  it('exige cita Confirmada (ESTADO_INVALIDO), del día de hoy (FECHA_NO_ES_HOY) y minutos 5..120', async () => {
    const { token, idMascota } = await clienteConMascota();
    const diana = await loginPersonal(DIANA);
    const admin = await loginAdmin();

    const programada = await nuevaCita(token, idMascota, { fecha: futura('09-03'), hora: '09:00' });
    await llegaElDiaDe(programada);
    const r1 = await request(app).post(`/api/v1/citas/${programada}/en-camino`).set(auth(diana)).send({ minutos: 10 });
    expect(r1.status).toBe(422);
    expect(r1.body.error.code).toBe('ESTADO_INVALIDO');

    const otra = await nuevaCita(token, idMascota, { fecha: futura('09-04'), hora: '09:00' });
    await request(app).patch(`/api/v1/citas/${otra}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
    const r2 = await request(app).post(`/api/v1/citas/${otra}/en-camino`).set(auth(diana)).send({ minutos: 10 });
    expect(r2.status).toBe(422);
    expect(r2.body.error.code).toBe('FECHA_NO_ES_HOY');

    for (const minutos of [4, 121, 10.5, '10']) {
      const r = await request(app).post(`/api/v1/citas/${otra}/en-camino`).set(auth(diana)).send({ minutos });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('Peso en el tratamiento (spec 05)', () => {
  it('registrar peso_kg actualiza el peso de la mascota', async () => {
    const { token, idMascota } = await clienteConMascota();
    const id = await citaRealizada(token, idMascota, { fecha: futura('09-05'), hora: '09:00' });
    const diana = await loginPersonal(DIANA);

    const t = await request(app).post(`/api/v1/citas/${id}/tratamiento`).set(auth(diana))
      .send({ tipo_tratamiento: 'Baño', descripcion: 'Baño y pesaje', peso_kg: 11.35 });
    expect(t.status).toBe(201);
    expect(Number(t.body.peso_kg)).toBe(11.35);

    const m = await request(app).get(`/api/v1/mascotas/${idMascota}`).set(auth(token));
    expect(Number(m.body.peso_kg)).toBe(11.35);
  });

  it('valida peso_kg (positivo, máx. 200, 2 decimales)', async () => {
    const { token, idMascota } = await clienteConMascota();
    const id = await citaRealizada(token, idMascota, { fecha: futura('09-06'), hora: '09:00' });
    const diana = await loginPersonal(DIANA);
    for (const peso_kg of [0, -1, 201, 12.345]) {
      const r = await request(app).post(`/api/v1/citas/${id}/tratamiento`).set(auth(diana))
        .send({ tipo_tratamiento: 'Baño', descripcion: 'x', peso_kg });
      expect(r.status).toBe(400);
    }
    const m = await request(app).get(`/api/v1/mascotas/${idMascota}`).set(auth(token));
    expect(Number(m.body.peso_kg)).toBe(10);
  });
});

describe('Historial de salud de la mascota (spec 02)', () => {
  it('el dueño ve tratamientos, curva de peso y vacunas del seed (Firulais)', async () => {
    const tok = await loginClienteDemo();
    const r = await request(app).get('/api/v1/mascotas/1/historial').set(auth(tok));
    expect(r.status).toBe(200);

    const fechas = r.body.tratamientos.map((t) => t.fecha);
    expect([...fechas].sort().reverse()).toEqual(fechas); // descendente
    expect(r.body.tratamientos[0]).toMatchObject({
      servicio: 'Consulta general', categoria: 'Salud', profesional: 'Carlos Martínez', peso_kg: 12.5,
    });
    expect(r.body.pesos.map((p) => p.peso_kg)).toEqual([11.8, 12.1, 12.5]);

    expect(r.body.vacunas).toEqual([
      expect.objectContaining({ nombre: 'Vacuna múltiple', estado: 'Vencida', proxima: sumarDias(-10) }),
      expect.objectContaining({ nombre: 'Vacuna antirrábica', estado: 'Por vencer', proxima: sumarDias(20) }),
    ]);
    expect(r.body.vacunas[1].aplicada).toBe(sumarDias(-345));
  });

  it('acceso: admin y personal que la atendió sí; otro personal y otro cliente 404', async () => {
    const admin = await loginAdmin();
    const carlos = await loginPersonal(CARLOS);
    const diana = await loginPersonal(DIANA);
    const otro = await registrarCliente();
    expect((await request(app).get('/api/v1/mascotas/1/historial').set(auth(admin))).status).toBe(200);
    expect((await request(app).get('/api/v1/mascotas/1/historial').set(auth(carlos))).status).toBe(200);
    expect((await request(app).get('/api/v1/mascotas/1/historial').set(auth(diana))).status).toBe(404);
    expect((await request(app).get('/api/v1/mascotas/1/historial').set(auth(otro.token))).status).toBe(404);
    expect((await request(app).get('/api/v1/mascotas/999999/historial').set(auth(admin))).status).toBe(404);
    // Las demás rutas de mascotas siguen siendo solo de Cliente.
    expect((await request(app).get('/api/v1/mascotas/1').set(auth(carlos))).status).toBe(403);
  });

  it('conserva solo la última aplicación por vacuna (por tipo o por servicio)', async () => {
    const { token, idMascota } = await clienteConMascota('Vacunas');
    const carlos = await loginPersonal(CARLOS);
    const antigua = await citaRealizada(token, idMascota, { servicio: 2, personal: 1, fecha: futura('09-07'), hora: '08:00' });
    const reciente = await citaRealizada(token, idMascota, { servicio: 2, personal: 1, fecha: futura('09-08'), hora: '10:00' });
    const sinRefuerzo = await citaRealizada(token, idMascota, { servicio: 2, personal: 1, fecha: futura('09-09'), hora: '12:00' });

    // El próximo control debe ser posterior a su visita: la antigua se fecha hace un mes para que el suyo pueda estar ya vencido.
    await query('UPDATE cita SET fecha = $2 WHERE id_cita = $1', [antigua, sumarDias(-30)]);

    await request(app).post(`/api/v1/citas/${antigua}/tratamiento`).set(auth(carlos))
      .send({ tipo_tratamiento: 'Vacuna antirrábica', descripcion: 'x', proximo_control: sumarDias(-5) });
    await request(app).post(`/api/v1/citas/${reciente}/tratamiento`).set(auth(carlos))
      .send({ tipo_tratamiento: 'Vacuna antirrábica', descripcion: 'x', proximo_control: sumarDias(200), peso_kg: 9.5 });
    // Servicio Vacunación con otro tipo: el nombre se toma de medicamentos.
    await request(app).post(`/api/v1/citas/${sinRefuerzo}/tratamiento`).set(auth(carlos))
      .send({ tipo_tratamiento: 'Aplicación', descripcion: 'x', medicamentos: 'Bordetella' });

    const r = await request(app).get(`/api/v1/mascotas/${idMascota}/historial`).set(auth(token));
    expect(r.status).toBe(200);
    expect(r.body.tratamientos).toHaveLength(3);
    expect(r.body.pesos).toEqual([expect.objectContaining({ peso_kg: 9.5 })]);
    expect(r.body.vacunas).toHaveLength(2);
    expect(r.body.vacunas).toEqual([
      expect.objectContaining({ nombre: 'Vacuna antirrábica', estado: 'Al día', proxima: sumarDias(200) }),
      expect.objectContaining({ nombre: 'Bordetella', estado: 'Sin refuerzo', proxima: null }),
    ]);
  });

  it('clasifica el estado del refuerzo respecto a hoy', () => {
    const hoy = '2026-12-11';
    expect(estadoVacuna(null, hoy)).toBe('Sin refuerzo');
    expect(estadoVacuna('2026-12-10', hoy)).toBe('Vencida');
    expect(estadoVacuna('2026-12-11', hoy)).toBe('Por vencer');
    expect(estadoVacuna('2027-01-10', hoy)).toBe('Por vencer'); // hoy + 30
    expect(estadoVacuna('2027-01-11', hoy)).toBe('Al día');
  });
});
