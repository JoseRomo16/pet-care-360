import request from 'supertest';
import { createApp } from '../src/app.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';
import { nombreFestivo } from '../src/utils/festivos.js';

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
  // Reloj REAL (performance): con el reloj congelado Date.now() no avanza, y dos archivos congelados a la misma hora repetirían
  // el mismo documento y correo en la base compartida.
  const uniq = `${Math.floor(performance.timeOrigin + performance.now())}${seq}`.slice(-9);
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

const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/**
 * Huecos únicos (fecha + hora de inicio) para pruebas que reservan con el calendario REAL, sin congelar el reloj. Cada archivo
 * usa su propio rango (`desdeDias` a partir de hoy, en la zona del negocio), salta festivos y deja 2 horas entre inicios del
 * mismo día: la visita más larga dura 60 min y entre dos visitas del mismo profesional se exige un traslado de 30, así que
 * ningún hueco choca con otro aunque sea del mismo profesional. Siempre quedan a más de 2 horas de ahora (anticipación).
 */
export function crearHuecos(desdeDias) {
  const dias = [];
  let cursor = sumarDias(ahoraNegocio().fecha, desdeDias);
  const dia = (k) => {
    while (dias.length <= k) {
      while (nombreFestivo(cursor)) cursor = sumarDias(cursor, 1);
      dias.push(cursor);
      cursor = sumarDias(cursor, 1);
    }
    return dias[k];
  };
  let n = 0;
  return () => {
    const i = n++;
    return { fecha: dia(Math.floor(i / 5)), hora_inicio: `${String(8 + 2 * (i % 5)).padStart(2, '0')}:00` };
  };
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
 * `hhmm` es la hora de Bogotá de HOY o, con `fecha` ('YYYY-MM-DD'), de ese día de calendario del negocio. Con una fecha
 * futura, crea las sesiones ANTES de congelar y con un JWT de larga vida (ver `conSesionesLargas`): el token vence según el reloj.
 * Devuelve una función que restaura el reloj.
 */
export async function congelarAhora(hhmm, fecha = null) {
  const { vi } = await import('vitest');
  const { ahoraNegocio } = await import('../src/utils/tiempo.js');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${fecha ?? ahoraNegocio().fecha}T${hhmm}:00-05:00`));
  return () => vi.useRealTimers();
}

/** Primer día de calendario del negocio (YYYY-MM-DD) que se atiende (no festivo) a `desdeDias` días de hoy o después. */
export function diaAtendible(desdeDias) {
  let d = sumarDias(ahoraNegocio().fecha, desdeDias);
  while (nombreFestivo(d)) d = sumarDias(d, 1);
  return d;
}

/**
 * Fecha futura estable para pruebas que antes escribían un día fijo: `futura('06-01')`. Cuenta días ATENDIBLES desde dentro de 120
 * días según la posición de 'MM-DD' en un año no bisiesto, así que conserva el orden, dos valores distintos nunca dan el mismo
 * día, nunca cae en festivo y no caduca.
 */
export function futura(mesDia) {
  const posicion = (Date.parse(`2001-${mesDia}T00:00:00Z`) - Date.parse('2001-01-01T00:00:00Z')) / 86400000;
  let dia = sumarDias(ahoraNegocio().fecha, 120);
  for (let n = 0; ; dia = sumarDias(dia, 1)) {
    if (nombreFestivo(dia)) continue;
    if (n === posicion) return dia;
    n += 1;
  }
}

/** JWT de `dias` días (60 por defecto) mientras dura el bloque de pruebas: así un reloj congelado en días futuros no vence las sesiones. */
export async function conSesionesLargas(dias = 60) {
  const { env } = await import('../src/config/env.js');
  const antes = env.jwtExpires;
  env.jwtExpires = `${dias}d`;
  return () => { env.jwtExpires = antes; };
}

/**
 * Un plan solo sirve si tiene un pago aprobado en el modo activo: el de las suscripciones insertadas a mano.
 * Con fecha del año 2000 para que no entre en ningún periodo de Finanzas.
 */
export async function pagoDePlan(idSuscripcion) {
  const { query } = await import('../src/config/db.js');
  await query(
    `INSERT INTO pago (id_suscripcion, valor, medio_pago, estado, es_prueba, fecha_pago)
     VALUES ($1, 1000, 'Otro', 'Aprobado', TRUE, '2000-01-01T12:00:00Z')`, [idSuscripcion]);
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
    await pagoDePlan(sus.id_suscripcion);
  }
  return request(app).post('/api/v1/citas').set('Authorization', `Bearer ${token}`)
    .send({ ...body, id_suscripcion: sus.id_suscripcion });
}
