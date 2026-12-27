import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal } from './helpers.js';
import { closePool } from '../src/config/db.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

afterAll(closePool);

// Spec: specs/features/07-soporte-frontend.md
// Seed: servicio 1 = Consulta (requiere vet, 40 min) · 3 = Baño (60 min) · personal 1 = Carlos (vet) · 2 = Diana.
const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function clienteConMascota() {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token))
    .send({ nombre: 'Soporte', especie: 'Canino', sexo: 'H' });
  return { token, idMascota: m.body.id_mascota };
}

function ayer() {
  const d = new Date(`${ahoraNegocio().fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

describe('Disponibilidad de horarios (spec 07 §1)', () => {
  it('lista horarios de la jornada y deja de ofrecer uno ya agendado', async () => {
    const { token, idMascota } = await clienteConMascota();
    const fecha = '2027-08-02';
    const r1 = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=1&fecha=${fecha}`).set(auth(token));
    expect(r1.status).toBe(200);
    expect(r1.body.duracion_min).toBe(40);
    expect(r1.body.horarios[0]).toMatchObject({ hora_inicio: '08:00', hora_fin: '08:40', disponible: true });
    // Servicio con veterinario: siempre asigna al médico veterinario (id 1).
    expect(r1.body.horarios.filter((h) => h.disponible).every((h) => h.id_personal === 1)).toBe(true);
    const ultimo = r1.body.horarios.at(-1);
    expect(ultimo.hora_fin <= '18:00').toBe(true);

    const slot = r1.body.horarios.find((h) => h.hora_inicio === '10:00');
    const cita = await request(app).post('/api/v1/citas').set(auth(token)).send({
      id_mascota: idMascota, id_servicio: 1, id_personal: slot.id_personal, fecha, hora_inicio: '10:00',
    });
    expect(cita.status).toBe(201);

    const r2 = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=1&fecha=${fecha}`).set(auth(token));
    expect(r2.body.horarios.find((h) => h.hora_inicio === '10:00').disponible).toBe(false);
    // 09:30 + 40 min se cruza con 10:00 → tampoco libre para el único veterinario.
    expect(r2.body.horarios.find((h) => h.hora_inicio === '09:30').disponible).toBe(false);
  });

  it('reparte la carga entre profesionales elegibles', async () => {
    // Segunda estilista activa para que haya a quién repartir el baño.
    const admin = await loginAdmin();
    const uniq = String(Date.now()).slice(-7);
    await request(app).post('/api/v1/personal').set(auth(admin)).send({
      numero_documento: `77${uniq}`, nombres: 'Sara', apellidos: 'Lima', cargo: 'Estilista',
      telefono: '3101112244', correo: `s_${uniq}@vetsur.co`,
    });
    const { token, idMascota } = await clienteConMascota();
    const fecha = '2027-08-03';
    const r1 = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=3&fecha=${fecha}`).set(auth(token));
    const primero = r1.body.horarios.find((h) => h.hora_inicio === '08:00').id_personal;
    await request(app).post('/api/v1/citas').set(auth(token)).send({
      id_mascota: idMascota, id_servicio: 3, id_personal: primero, fecha, hora_inicio: '08:00',
    });
    const r2 = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=3&fecha=${fecha}`).set(auth(token));
    expect(r2.body.horarios.find((h) => h.hora_inicio === '14:00').id_personal).not.toBe(primero);
  });

  it('el baño solo lo atienden estilistas (422 REQUIERE_ESTILISTA)', async () => {
    const { token, idMascota } = await clienteConMascota();
    const r = await request(app).get('/api/v1/citas/disponibilidad?id_servicio=3&fecha=2027-08-07').set(auth(token));
    expect(r.status).toBe(200);
    expect(r.body.horarios.length).toBeGreaterThan(0);
    expect(r.body.horarios.some((h) => h.id_personal === 1)).toBe(false);
    const c = await request(app).post('/api/v1/citas').set(auth(token)).send({
      id_mascota: idMascota, id_servicio: 3, id_personal: 1, fecha: '2027-08-07', hora_inicio: '09:00',
    });
    expect(c.status).toBe(422);
    expect(c.body.error.code).toBe('REQUIERE_ESTILISTA');
  });

  it('rechaza fechas pasadas en disponibilidad y al agendar (422 FECHA_INVALIDA)', async () => {
    const { token, idMascota } = await clienteConMascota();
    const r = await request(app).get(`/api/v1/citas/disponibilidad?id_servicio=3&fecha=${ayer()}`).set(auth(token));
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('FECHA_INVALIDA');
    const c = await request(app).post('/api/v1/citas').set(auth(token)).send({
      id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: ayer(), hora_inicio: '10:00',
    });
    expect(c.status).toBe(422);
    expect(c.body.error.code).toBe('FECHA_INVALIDA');
  });

  it('el Personal no consulta disponibilidad (403)', async () => {
    const tok = await loginPersonal();
    const r = await request(app).get('/api/v1/citas/disponibilidad?id_servicio=3&fecha=2027-08-04').set(auth(tok));
    expect(r.status).toBe(403);
  });
});

describe('Lectura enriquecida de citas (spec 07 §2)', () => {
  it('el listado trae personal y especie, filtra por mascota, y solo Personal/Admin ven el contacto', async () => {
    const { token, idMascota } = await clienteConMascota();
    const c = await request(app).post('/api/v1/citas').set(auth(token)).send({
      id_mascota: idMascota, id_servicio: 3, id_personal: 2, fecha: '2027-08-05', hora_inicio: '15:00',
    });
    const lista = await request(app).get(`/api/v1/citas?id_mascota=${idMascota}`).set(auth(token));
    expect(lista.body).toHaveLength(1);
    expect(lista.body[0]).toMatchObject({ personal: 'Diana Rojas', especie: 'Canino', fecha: '2027-08-05' });

    const delCliente = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set(auth(token));
    expect(delCliente.body.mascota.nombre).toBe('Soporte');
    expect(delCliente.body.personal.nombre).toBe('Diana Rojas');
    expect(delCliente.body.cliente).toBeUndefined();

    const tokDiana = await loginPersonal('diana.estetica@vetsur.co');
    const delPersonal = await request(app).get(`/api/v1/citas/${c.body.id_cita}`).set(auth(tokDiana));
    expect(delPersonal.body.cliente.telefono).toBe('3001234567');
  });
});

describe('Gestión de personal (spec 07 §3)', () => {
  it('el Admin crea un profesional con cuenta, que inicia sesión; al inactivarlo ya no puede', async () => {
    const admin = await loginAdmin();
    const uniq = String(Date.now()).slice(-8);
    const correo = `pro_${uniq}@vetsur.co`;
    const r = await request(app).post('/api/v1/personal').set(auth(admin)).send({
      numero_documento: `77${uniq}`, nombres: 'Sara', apellidos: 'Luna', cargo: 'Cuidador',
      telefono: '3109998877', correo, zona_cobertura: 'Sur',
      cuenta: { direccion: 'Cll 1', ciudad: 'Pasto', autoriza_datos: true },
    });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ cargo: 'Cuidador', estado: 'Disponible', tiene_cuenta: true, activacion_pendiente: true });
    // La cuenta se activa con el enlace del correo, donde el profesional elige su contraseña.
    const act = await request(app).post('/api/v1/auth/activar').send({ token: r.body.token_dev, contrasena: 'Cuida1234' });
    expect(act.status).toBe(200);

    const login = await request(app).post('/api/v1/auth/login').send({ correo, contrasena: 'Cuida1234' });
    expect(login.status).toBe(200);
    expect(login.body.usuario.rol).toBe('Personal');

    const inact = await request(app).patch(`/api/v1/personal/${r.body.id_personal}`).set(auth(admin))
      .send({ estado: 'Inactivo' });
    expect(inact.body.estado).toBe('Inactivo');
    const login2 = await request(app).post('/api/v1/auth/login').send({ correo, contrasena: 'Cuida1234' });
    expect(login2.status).toBe(401);

    const lista = await request(app).get('/api/v1/personal').set(auth(admin));
    expect(lista.body.some((p) => p.id_personal === r.body.id_personal)).toBe(true);
  });

  it('exige tarjeta para veterinarios, consentimiento y documento único', async () => {
    const admin = await loginAdmin();
    const base = { numero_documento: '1085100001', nombres: 'X', apellidos: 'Y', telefono: '3100000000',
      correo: 'otro@vetsur.co' };
    const sinTarjeta = await request(app).post('/api/v1/personal').set(auth(admin))
      .send({ ...base, cargo: 'Médico veterinario' });
    expect(sinTarjeta.status).toBe(400);
    const dup = await request(app).post('/api/v1/personal').set(auth(admin)).send({ ...base, cargo: 'Auxiliar' });
    expect(dup.status).toBe(409);
    const sinConsent = await request(app).post('/api/v1/personal').set(auth(admin)).send({
      ...base, numero_documento: '5550001', correo: 'nuevo1@vetsur.co', cargo: 'Auxiliar',
      cuenta: { direccion: 'Cll 1', ciudad: 'Pasto', autoriza_datos: false },
    });
    expect(sinConsent.status).toBe(422);
  });

  it('no se agenda con un profesional inactivo (422) y el Cliente no gestiona personal (403)', async () => {
    const admin = await loginAdmin();
    const uniq = String(Date.now()).slice(-7);
    const p = await request(app).post('/api/v1/personal').set(auth(admin)).send({
      numero_documento: `66${uniq}`, nombres: 'Tomas', apellidos: 'Paz', cargo: 'Estilista',
      telefono: '3101112233', correo: `t_${uniq}@vetsur.co`,
    });
    await request(app).patch(`/api/v1/personal/${p.body.id_personal}`).set(auth(admin)).send({ estado: 'Inactivo' });
    const { token, idMascota } = await clienteConMascota();
    const c = await request(app).post('/api/v1/citas').set(auth(token)).send({
      id_mascota: idMascota, id_servicio: 3, id_personal: p.body.id_personal, fecha: '2027-08-06', hora_inicio: '09:00',
    });
    expect(c.status).toBe(422);
    expect(c.body.error.code).toBe('PERSONAL_NO_DISPONIBLE');
    expect((await request(app).get('/api/v1/personal').set(auth(token))).status).toBe(403);
  });
});

describe('Catálogo completo y perfil (spec 07 §4–§5)', () => {
  it('el Admin ve planes inactivos con ?todos=true; el Cliente no', async () => {
    const admin = await loginAdmin();
    const plan = await request(app).post('/api/v1/planes').set(auth(admin))
      .send({ nombre: `Temporal ${Date.now()}`, descripcion: 'x', precio: 1000, vigencia_dias: 30 });
    await request(app).patch(`/api/v1/planes/${plan.body.id_plan}`).set(auth(admin)).send({ estado: 'Inactivo' });
    const todos = await request(app).get('/api/v1/planes?todos=true').set(auth(admin));
    expect(todos.body.some((p) => p.id_plan === plan.body.id_plan)).toBe(true);
    const { token } = await registrarCliente();
    const cli = await request(app).get('/api/v1/planes?todos=true').set(auth(token));
    expect(cli.body.some((p) => p.id_plan === plan.body.id_plan)).toBe(false);
  });

  it('PATCH /auth/me cambia datos de contacto y rechaza campos protegidos', async () => {
    const { token } = await registrarCliente();
    const r = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ telefono: '3159990000' });
    expect(r.status).toBe(200);
    expect(r.body.telefono).toBe('3159990000');
    expect(r.body.contrasena_hash).toBeUndefined();
    const rol = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ rol: 'Administrador' });
    expect(rol.status).toBe(400);
  });
});
