import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();

export async function loginAdmin() {
  const r = await request(app).post('/api/v1/auth/login')
    .send({ correo: 'admin@petcare360.co', contrasena: 'Admin123*' });
  return r.body.token;
}

export async function loginClienteDemo() {
  const r = await request(app).post('/api/v1/auth/login')
    .send({ correo: 'cliente@demo.co', contrasena: 'Cliente123*' });
  await aceptarConsentimientos(r.body.token);
  return r.body.token;
}

/** Acepta los tres consentimientos vigentes (el demo del seed no los tiene registrados). */
export async function aceptarConsentimientos(token, tipos = ['terminos', 'datos_personales', 'datos_mascota']) {
  await request(app).post('/api/v1/consentimientos').set('Authorization', `Bearer ${token}`)
    .send({ tipos, origen: 'perfil' });
}

// Seed: carlos.vet (id_personal 1, veterinario) · diana.estetica (id_personal 2, estilista).
export async function loginPersonal(correo = 'carlos.vet@vetsur.co') {
  const r = await request(app).post('/api/v1/auth/login')
    .send({ correo, contrasena: 'Personal123*' });
  return r.body.token;
}

let seq = 0;
/** Registra un cliente nuevo con datos únicos y devuelve { token, usuario }. */
export async function registrarCliente(overrides = {}, opciones = {}) {
  seq += 1;
  const uniq = `${Date.now()}${seq}`.slice(-9);
  const body = {
    tipo_documento: 'CC',
    numero_documento: uniq,
    nombres: 'Test',
    apellidos: 'Cliente',
    correo: `cli_${uniq}@demo.co`,
    telefono: '3001234567',
    direccion: 'Calle Falsa 123',
    ciudad: 'Pasto',
    contrasena: 'Secreta123',
    autoriza_datos: true,
    acepta_terminos: true,
    declara_mayor_edad: true,
    ...overrides,
  };
  const r = await request(app).post('/api/v1/auth/register').send(body);
  // El registro deja la cuenta sin activar: se activa con el enlace y se inicia sesión.
  let token;
  if (r.body.token_dev) {
    await request(app).post('/api/v1/auth/activar').send({ token: r.body.token_dev, contrasena: body.contrasena });
    const login = await request(app).post('/api/v1/auth/login')
      .send({ correo: body.correo, contrasena: body.contrasena });
    token = login.body.token;
    // Quien prueba mascotas necesita el consentimiento de salud (se pide al crear la primera).
    if (token && opciones.conConsentimientoMascota !== false) await aceptarConsentimientos(token, ['datos_mascota']);
  }
  return { res: r, token, usuario: r.body.usuario };
}

/**
 * Simula que llegó el día de la cita: la API no deja crear citas en el pasado, así que las pruebas mueven la
 * fecha directamente en la base (hoy, en la zona del negocio). La hora de inicio se fija en 00:00 (ya pasada
 * a cualquier hora del día) para que «Realizada» —que se permite desde la hora de inicio— no dependa de la
 * hora en que corre la prueba. Con `minutosDespues` la visita empezó hace esos minutos (para «No atendida»).
 */
export async function llegaElDiaDe(idCita, { minutosDespues = null } = {}) {
  const { query } = await import('../src/config/db.js');
  const { ahoraNegocio, aHHMM } = await import('../src/utils/tiempo.js');
  const ahora = ahoraNegocio();
  if (minutosDespues == null) {
    await query(`UPDATE cita SET fecha = $1, hora_inicio = '00:00', hora_fin = '00:30' WHERE id_cita = $2`, [ahora.fecha, idCita]);
    return;
  }
  // Empezó hace `minutosDespues` minutos (si es muy temprano, ayer a la misma hora: sigue siendo «hace N minutos» de sobra).
  const ini = ahora.minutos - minutosDespues;
  if (ini >= 0) {
    await query('UPDATE cita SET fecha = $1, hora_inicio = $3, hora_fin = $4 WHERE id_cita = $2',
      [ahora.fecha, idCita, aHHMM(ini), aHHMM(Math.min(ini + 30, 1439))]);
  } else {
    await query(`UPDATE cita SET fecha = ($1::date - 1), hora_inicio = '00:00', hora_fin = '00:30' WHERE id_cita = $2`, [ahora.fecha, idCita]);
  }
}

/**
 * Fija la hora «ahora» (zona del negocio) para la API: solo congela `Date` (los temporizadores siguen reales).
 * `hhmm` es la hora de Bogotá de HOY. Devuelve una función que restaura el reloj.
 */
export async function congelarAhora(hhmm) {
  const { vi } = await import('vitest');
  const { ahoraNegocio } = await import('../src/utils/tiempo.js');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${ahoraNegocio().fecha}T${hhmm}:00-05:00`));
  return () => vi.useRealTimers();
}

/**
 * Agenda una cita como cliente usando un plan de pruebas. Sin plan, `POST /citas` del cliente exige pago
 * (PAGO_REQUERIDO): las pruebas que no se ocupan del cobro piden una suscripción «Activa» de un plan
 * inactivo con unidades de sobra. Devuelve la respuesta de `POST /api/v1/citas`.
 */
export async function agendar(token, body) {
  const { query } = await import('../src/config/db.js');
  let plan = (await query(`SELECT id_plan FROM plan WHERE nombre = 'Plan de pruebas (inactivo)'`)).rows[0];
  if (!plan) {
    plan = (await query(
      `INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, estado)
       VALUES ('Plan de pruebas (inactivo)', 'Solo para pruebas', 1000, 36500, 'Inactivo') RETURNING id_plan`)).rows[0];
    await query(`INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida)
                 SELECT $1, id_servicio, 100000 FROM servicio`, [plan.id_plan]);
  }
  let sus = (await query(
    `SELECT id_suscripcion FROM suscripcion WHERE id_mascota = $1 AND id_plan = $2`, [body.id_mascota, plan.id_plan])).rows[0];
  if (!sus) {
    sus = (await query(
      `INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
       VALUES ($1, $2, (NOW() AT TIME ZONE 'America/Bogota')::date, '2999-12-31', 'Activa') RETURNING id_suscripcion`, [body.id_mascota, plan.id_plan])).rows[0];
  }
  return request(app).post('/api/v1/citas').set('Authorization', `Bearer ${token}`)
    .send({ ...body, id_suscripcion: sus.id_suscripcion });
}
