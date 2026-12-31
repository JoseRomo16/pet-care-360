import { describe, it, expect, afterAll, beforeAll, afterEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, agendar, crearHuecos, congelarAhora } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { normalizarCiudad, buscarCiudad, listaLegible } from '../src/utils/ciudades.js';
import { nombreFestivo } from '../src/utils/festivos.js';

// Cobertura por ciudad (informe QA P1-4): solo se atiende en las ciudades de CIUDADES_COBERTURA (por defecto, Pasto).
// Fecha y hora: reloj congelado en la franja de 19:00 a 24:00 de Colombia (la de más riesgo para el desfase con UTC) y reservas
// a más de un año vista (para no pisar las fechas fijas de 2027 de otros archivos), así que la prueba no depende de la hora a la que corre.
afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hueco = crearHuecos(400);
let restaurarReloj;
beforeAll(async () => { restaurarReloj = await congelarAhora('21:30'); });
afterAll(() => restaurarReloj?.());
afterEach(() => { env.ciudadesCobertura = ['Pasto']; });

async function cliente(overrides = {}) {
  const { token, usuario } = await registrarCliente(overrides);
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Cobertura', especie: 'Canino', sexo: 'M' });
  expect(m.status, JSON.stringify(m.body)).toBe(201);
  return { token, usuario, idMascota: m.body.id_mascota };
}
const cuentaCita = async (idMascota) => (await query('SELECT count(*)::int AS n FROM cita WHERE id_mascota = $1', [idMascota])).rows[0].n;
const cuentaPagos = async (idMascota) => (await query(
  `SELECT count(*)::int AS n FROM pago p LEFT JOIN cita c ON c.id_cita = p.id_cita LEFT JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
    WHERE c.id_mascota = $1 OR s.id_mascota = $1`, [idMascota])).rows[0].n;
const checkoutCita = (c, extra = {}) => request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token))
  .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', ...hueco(), ...extra });

describe('Comparación de ciudades', () => {
  it('ignora mayúsculas, tildes y espacios, y devuelve el nombre oficial', () => {
    expect(normalizarCiudad('  PÁSTO ')).toBe('pasto');
    expect(normalizarCiudad('S a n  Juan\tde Pasto')).toBe('sanjuandepasto');
    for (const v of ['Pasto', 'pasto', ' PASTO ', 'Pástó', 'pas to']) expect(buscarCiudad(v, ['Pasto'])).toBe('Pasto');
    for (const v of ['Bogotá', 'Pastoral', '', '   ', null, undefined]) expect(buscarCiudad(v, ['Pasto'])).toBeNull();
    expect(buscarCiudad('ipiales', ['Pasto', 'Ipiales'])).toBe('Ipiales');
  });

  it('la lista se escribe en español natural', () => {
    expect(listaLegible(['Pasto'])).toBe('Pasto');
    expect(listaLegible(['Pasto', 'Ipiales'])).toBe('Pasto e Ipiales');
    expect(listaLegible(['Pasto', 'Cali'])).toBe('Pasto y Cali');
    expect(listaLegible(['Pasto', 'Cali', 'Tumaco'])).toBe('Pasto, Cali y Tumaco');
  });

  it('la web resuelve igual que la API (espejo en apps/web/src/lib/ciudades.ts)', async () => {
    const web = await import('../../web/src/lib/ciudades.ts');
    const listas = [['Pasto'], ['Pasto', 'Ipiales'], ['Pasto', 'Cali', 'Tumaco']];
    for (const lista of listas) {
      for (const v of ['Pasto', 'pasto ', ' PÁSTO', 'Ipiales', 'ipiales', 'Bogotá', '', 'Cali', 'tumaco ']) {
        expect(web.buscarCiudad(v, lista)).toBe(buscarCiudad(v, lista));
        expect(web.normalizarCiudad(v)).toBe(normalizarCiudad(v));
      }
      expect(web.listaLegible(lista)).toBe(listaLegible(lista));
    }
  });
});

describe('GET /configuracion', () => {
  it('es público y entrega ciudades, anticipación, traslado y festivos', async () => {
    const r = await request(app).get('/api/v1/configuracion');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ciudades: ['Pasto'], cita_antelacion_min: 120, cita_traslado_min: 30, festivos: expect.any(Array) });
    expect(r.headers['cache-control']).toMatch(/max-age/);
  });

  it('los festivos son los mismos con los que se rechaza agendar, de este año y el siguiente', async () => {
    const { festivos } = (await request(app).get('/api/v1/configuracion')).body;
    const anio = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric' }).format(new Date()));
    expect(new Set(festivos.map((f) => Number(f.fecha.slice(0, 4))))).toEqual(new Set([anio, anio + 1]));
    for (const f of festivos) expect(f.nombre).toBe(nombreFestivo(f.fecha));
    expect(festivos).toContainEqual({ fecha: `${anio + 1}-01-01`, nombre: 'Año Nuevo' });
  });

  it('refleja las variables de entorno (agregar una ciudad no requiere código)', async () => {
    env.ciudadesCobertura = ['Pasto', 'Ipiales'];
    expect((await request(app).get('/api/v1/configuracion')).body.ciudades).toEqual(['Pasto', 'Ipiales']);
  });
});

describe('Agendar con plan (POST /citas)', () => {
  it('fuera de cobertura → 422 y no se crea la cita ni se consume el plan', async () => {
    const c = await cliente();
    const r = await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, ...hueco(), ciudad_atencion: 'Bogotá' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CIUDAD_SIN_COBERTURA');
    expect(r.body.error.message).toMatch(/^Por ahora solo atendemos en Pasto/);
    expect(await cuentaCita(c.idMascota)).toBe(0);
  });

  it('acepta Pasto escrito con otras mayúsculas, tildes o espacios y lo guarda con el nombre oficial', async () => {
    for (const escrito of ['pasto', ' PASTO ', 'Pástó']) {
      const c = await cliente();
      const r = await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, ...hueco(), ciudad_atencion: escrito });
      expect(r.status).toBe(201);
      expect(r.body.ciudad_atencion).toBe('Pasto');
    }
  });

  it('sin ciudad_atencion usa la del perfil; si el perfil no está cubierto, 422; con la visita en Pasto sí (vive en otra ciudad)', async () => {
    const pasto = await cliente({ ciudad: 'pasto ' });
    const ok = await agendar(pasto.token, { id_mascota: pasto.idMascota, id_servicio: 1, id_personal: 1, ...hueco() });
    expect(ok.status).toBe(201);
    expect(ok.body.ciudad_atencion).toBe('Pasto');

    const bogota = await cliente({ ciudad: 'Bogotá' });
    const sin = await agendar(bogota.token, { id_mascota: bogota.idMascota, id_servicio: 1, id_personal: 1, ...hueco() });
    expect(sin.status).toBe(422);
    expect(sin.body.error.code).toBe('CIUDAD_SIN_COBERTURA');
    expect(await cuentaCita(bogota.idMascota)).toBe(0);

    const visita = await agendar(bogota.token, { id_mascota: bogota.idMascota, id_servicio: 1, id_personal: 1, ...hueco(), ciudad_atencion: 'Pasto' });
    expect(visita.status).toBe(201);
    expect(visita.body.ciudad_atencion).toBe('Pasto');
  });

  it('el administrador también respeta la ciudad', async () => {
    const c = await cliente();
    const admin = await loginAdmin();
    const base = { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, ...hueco() };
    const fuera = await request(app).post('/api/v1/citas').set(auth(admin)).send({ ...base, ciudad_atencion: 'Medellín' });
    expect(fuera.status).toBe(422);
    expect(fuera.body.error.code).toBe('CIUDAD_SIN_COBERTURA');
    expect(await cuentaCita(c.idMascota)).toBe(0);
    const dentro = await request(app).post('/api/v1/citas').set(auth(admin)).send({ ...base, ciudad_atencion: 'Pasto' });
    expect(dentro.status).toBe(201);
  });

  it('con otra ciudad en CIUDADES_COBERTURA se agenda ahí y el aviso las nombra', async () => {
    env.ciudadesCobertura = ['Pasto', 'Ipiales'];
    const c = await cliente();
    const ok = await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, ...hueco(), ciudad_atencion: 'ipiales' });
    expect(ok.status).toBe(201);
    expect(ok.body.ciudad_atencion).toBe('Ipiales');
    const no = await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, ...hueco(), ciudad_atencion: 'Cali' });
    expect(no.body.error.message).toMatch(/^Por ahora solo atendemos en Pasto e Ipiales/);
  });

  it('el detalle de la cita trae la ciudad de la visita', async () => {
    const c = await cliente();
    const r = await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, ...hueco() });
    const d = await request(app).get(`/api/v1/citas/${r.body.id_cita}`).set(auth(c.token));
    expect(d.body.ciudad_atencion).toBe('Pasto');
    const lista = await request(app).get('/api/v1/citas').set(auth(c.token));
    expect(lista.body[0].ciudad_atencion).toBe('Pasto');
  });
});

describe('Pagar una atención (POST /pagos/checkout-cita)', () => {
  it('fuera de cobertura → 422 ANTES de cobrar: no se crea ni la cita ni el pago', async () => {
    const c = await cliente();
    const r = await checkoutCita(c, { ciudad_atencion: 'Cali' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CIUDAD_SIN_COBERTURA');
    expect(await cuentaCita(c.idMascota)).toBe(0);
    expect(await cuentaPagos(c.idMascota)).toBe(0);
  });

  it('un perfil de otra ciudad sin ciudad_atencion tampoco paga; con la visita en Pasto sí', async () => {
    const c = await cliente({ ciudad: 'Bogotá' });
    const sin = await checkoutCita(c);
    expect(sin.status).toBe(422);
    expect(await cuentaPagos(c.idMascota)).toBe(0);
    const ok = await checkoutCita(c, { ciudad_atencion: 'Pasto' });
    expect(ok.status).toBe(201);
    expect(ok.body.cita.ciudad_atencion).toBe('Pasto');
    expect(await cuentaPagos(c.idMascota)).toBe(1);
  });
});

describe('Comprar un plan (POST /pagos/checkout): solo cuenta la ciudad del perfil', () => {
  it('perfil en Bogotá → 422 y no se crea ni la suscripción ni el pago', async () => {
    const c = await cliente({ ciudad: 'Bogotá' });
    const r = await request(app).post('/api/v1/pagos/checkout').set(auth(c.token))
      .send({ id_mascota: c.idMascota, id_plan: 1, medio_pago: 'Tarjeta' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CIUDAD_SIN_COBERTURA');
    expect(r.body.error.message).toMatch(/Por ahora solo atendemos en Pasto/);
    expect((await query('SELECT count(*)::int AS n FROM suscripcion WHERE id_mascota = $1', [c.idMascota])).rows[0].n).toBe(0);
    expect(await cuentaPagos(c.idMascota)).toBe(0);
  });

  it('perfil en Pasto (aunque esté escrito distinto) compra sin que se pida ciudad de visita ni anticipación', async () => {
    const c = await cliente({ ciudad: ' pásto' });
    const r = await request(app).post('/api/v1/pagos/checkout').set(auth(c.token))
      .send({ id_mascota: c.idMascota, id_plan: 1, medio_pago: 'Tarjeta' });
    expect(r.status).toBe(201);
  });
});

describe('Cuentas de otra ciudad: pueden existir y editar sus datos', () => {
  it('se registran, inician sesión y editan otros datos sin tocar la ciudad; no hay aviso fuera de «agendar»', async () => {
    const { res, token } = await registrarCliente({ ciudad: 'Bogotá' });
    expect(res.status).toBe(201);
    expect(token).toBeTruthy();
    const login = await request(app).post('/api/v1/auth/login').send({ correo: res.body.usuario.correo, contrasena: 'Secreta123' });
    expect(login.status).toBe(200);
    expect(login.body.usuario.ciudad).toBe('Bogotá');
    const edita = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ direccion: 'Carrera 7 # 10-20', ciudad: 'Bogotá' });
    expect(edita.status).toBe(200);
    expect(edita.body.ciudad).toBe('Bogotá');
    const cambia = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ ciudad: ' pasto ' });
    expect(cambia.status).toBe(200);
    expect(cambia.body.ciudad).toBe('Pasto');
  });
});
