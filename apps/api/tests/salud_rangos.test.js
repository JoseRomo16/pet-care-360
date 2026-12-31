// A2 (auditoría QA/UX): no se aceptan datos de salud imposibles; lo que ya estaba guardado se puede leer y corregir.
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, llegaElDiaDe, agendar, crearHuecos, conSesionesLargas, congelarAhora } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hueco = crearHuecos(1900);

beforeAll(async () => { await conSesionesLargas(); });
afterAll(closePool);

const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const hoy = () => ahoraNegocio().fecha;
/** El mismo día de hoy, `anos` años atrás. */
const haceAnos = (anos, base = hoy()) => `${Number(base.slice(0, 4)) - anos}${base.slice(4)}`;

const base = { nombre: 'Rango', especie: 'Felino', sexo: 'H' };
const crear = (token, extra) => request(app).post('/api/v1/mascotas').set(auth(token)).send({ ...base, ...extra });
const editar = (token, id, cambios) => request(app).patch(`/api/v1/mascotas/${id}`).set(auth(token)).send(cambios);

function esperarCampo(r, campo) {
  expect(r.status, JSON.stringify(r.body)).toBe(400);
  expect(r.body.error.code).toBe('VALIDATION_ERROR');
  expect(r.body.error.details.map((d) => d.campo)).toContain(campo);
}

describe('A2 · peso de la mascota', () => {
  it('la ficha acepta hasta 200 kg y rechaza más (al crear y al editar), igual que la visita', async () => {
    const { token } = await registrarCliente();
    for (const peso_kg of [200.01, 450, 900]) esperarCampo(await crear(token, { peso_kg }), 'peso_kg');
    const ok = await crear(token, { peso_kg: 200 });
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    esperarCampo(await editar(token, ok.body.id_mascota, { peso_kg: 201 }), 'peso_kg');
  });

  it('el mínimo es mayor que 0: también lo que se guardaría como 0,00', async () => {
    const { token } = await registrarCliente();
    for (const peso_kg of [0, -1, 0.001]) esperarCampo(await crear(token, { peso_kg }), 'peso_kg');
    expect((await crear(token, { peso_kg: 0.01 })).status).toBe(201);
  });
});

describe('A2 · fecha de nacimiento', () => {
  it('rechaza una fecha futura o de hace más de 40 años (al crear y al editar)', async () => {
    const { token } = await registrarCliente();
    for (const fecha_nacimiento of [sumarDias(hoy(), 1), '2099-01-01', '1800-01-01', sumarDias(haceAnos(40), -1)]) {
      esperarCampo(await crear(token, { fecha_nacimiento }), 'fecha_nacimiento');
    }
    const m = await crear(token, { fecha_nacimiento: hoy() });
    expect(m.status, JSON.stringify(m.body)).toBe(201);
    expect((await editar(token, m.body.id_mascota, { fecha_nacimiento: haceAnos(40) })).status).toBe(200);
    esperarCampo(await editar(token, m.body.id_mascota, { fecha_nacimiento: sumarDias(hoy(), 1) }), 'fecha_nacimiento');
  });

  it('«hoy» es el día de Bogotá, no el de UTC', async () => {
    const { token } = await registrarCliente();
    // 11:00 p. m. en Bogotá: en UTC ya es mañana.
    const restaurar = await congelarAhora('23:00');
    try {
      esperarCampo(await crear(token, { fecha_nacimiento: sumarDias(hoy(), 1) }), 'fecha_nacimiento');
      expect((await crear(token, { fecha_nacimiento: hoy() })).status).toBe(201);
    } finally { restaurar(); }
  });
});

describe('A2 · un registro antiguo fuera de rango', () => {
  it('se lee, se editan otros campos sin enviar el dato viejo y se corrige', async () => {
    const { token } = await registrarCliente();
    const id = (await crear(token, {})).body.id_mascota;
    await query(`UPDATE mascota SET peso_kg = 450, fecha_nacimiento = '2030-05-01' WHERE id_mascota = $1`, [id]);

    const leer = await request(app).get(`/api/v1/mascotas/${id}`).set(auth(token));
    expect(leer.status).toBe(200);
    expect(Number(leer.body.peso_kg)).toBe(450);
    expect(String(leer.body.fecha_nacimiento).slice(0, 10)).toBe('2030-05-01');
    expect((await request(app).get('/api/v1/mascotas').set(auth(token))).status).toBe(200);
    expect((await request(app).get(`/api/v1/mascotas/${id}/historial`).set(auth(token))).status).toBe(200);

    const otro = await editar(token, id, { color: 'Gris' });
    expect(otro.status, JSON.stringify(otro.body)).toBe(200);
    const fix = await editar(token, id, { peso_kg: 4.5, fecha_nacimiento: '2020-05-01' });
    expect(fix.status, JSON.stringify(fix.body)).toBe(200);
    expect(Number(fix.body.peso_kg)).toBe(4.5);
  });
});

describe('A2 · próximo control', () => {
  it('debe ser posterior a la fecha de la visita; si no, no se guarda nada', async () => {
    const { token } = await registrarCliente();
    const idMascota = (await crear(token, { peso_kg: 4 })).body.id_mascota;
    const c = await agendar(token, { id_mascota: idMascota, id_servicio: 2, id_personal: 1, ...hueco() });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    const id = c.body.id_cita;
    const admin = await loginAdmin();
    await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
    await llegaElDiaDe(id);
    expect((await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(admin)).send({ estado: 'Realizada' })).status).toBe(200);
    // La visita fue hace 10 días: lo que cuenta es su fecha, no «hoy».
    const fechaCita = sumarDias(hoy(), -10);
    await query('UPDATE cita SET fecha = $2 WHERE id_cita = $1', [id, fechaCita]);

    const carlos = await loginPersonal();
    const registrar = (proximo_control) => request(app).post(`/api/v1/citas/${id}/tratamiento`).set(auth(carlos))
      .send({ tipo_tratamiento: 'Vacuna antirrábica', descripcion: 'x', peso_kg: 5, proximo_control });
    for (const fecha of ['2020-01-01', sumarDias(fechaCita, -1), fechaCita]) esperarCampo(await registrar(fecha), 'proximo_control');
    expect((await query('SELECT 1 FROM tratamiento WHERE id_cita = $1', [id])).rowCount).toBe(0);
    expect(Number((await query('SELECT peso_kg FROM mascota WHERE id_mascota = $1', [idMascota])).rows[0].peso_kg)).toBe(4);

    const ok = await registrar(sumarDias(fechaCita, 1));
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
  });
});
