// Un plan solo sirve en el modo (de prueba o real) en que se pagó. Cambiar de modo no borra ni cancela nada: al volver, sirve.
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, crearHuecos, conSesionesLargas } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hueco = crearHuecos(1600);
const modoInicial = env.pagos.modoPrueba;
let admin;

beforeAll(async () => { await conSesionesLargas(); admin = await loginAdmin(); });
afterAll(async () => { env.pagos.modoPrueba = modoInicial; await closePool(); });

/** Ejecuta `fn` con la API en modo de prueba (true) o real (false). */
async function enModo(prueba, fn) {
  const antes = env.pagos.modoPrueba;
  env.pagos.modoPrueba = prueba;
  try { return await fn(); } finally { env.pagos.modoPrueba = antes; }
}
const enReal = (fn) => enModo(false, fn);
const enPrueba = (fn) => enModo(true, fn);

async function cliente() {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Modo', especie: 'Canino', sexo: 'M' });
  return { token, idMascota: m.body.id_mascota };
}
const checkout = (c, idPlan = 1) => request(app).post('/api/v1/pagos/checkout').set(auth(c.token))
  .send({ id_mascota: c.idMascota, id_plan: idPlan, medio_pago: 'Tarjeta' });
async function comprar(c, idPlan = 1) {
  const r = await checkout(c, idPlan);
  expect(r.status).toBe(201);
  const a = await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
  expect(a.status).toBe(200);
  // Las visitas de estas pruebas quedan lejos (para no chocar con otros archivos): la vigencia se alarga hasta allá.
  await query(`UPDATE suscripcion SET fecha_fin = '2999-12-31' WHERE id_suscripcion = $1`, [r.body.pago.id_suscripcion]);
  return r.body.pago.id_suscripcion;
}
const agendar = (c, idSuscripcion) => request(app).post('/api/v1/citas').set(auth(c.token))
  .send({ id_mascota: c.idMascota, id_suscripcion: idSuscripcion, id_servicio: 1, id_personal: 1, ...hueco() });
/** Agenda y exige que la reserva haya entrado. */
async function citaAgendada(c, idSuscripcion) {
  const r = await agendar(c, idSuscripcion);
  expect(r.status).toBe(201);
  return r.body;
}
const misPlanes = async (c) => (await request(app).get('/api/v1/suscripciones').set(auth(c.token))).body.map((s) => s.id_suscripcion);
const estadoPlan = async (id) => (await query('SELECT estado FROM suscripcion WHERE id_suscripcion = $1', [id])).rows[0].estado;

describe('Plan pagado en modo de prueba, API en modo real', () => {
  it('no sirve para agendar (cliente ni administración) y vuelve a servir al regresar al modo de prueba', async () => {
    const c = await cliente();
    const sus = await enPrueba(() => comprar(c));
    await enReal(async () => {
      const r = await agendar(c, sus);
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('SUSCRIPCION_INVALIDA');
      const a = await request(app).post('/api/v1/citas').set(auth(admin))
        .send({ id_mascota: c.idMascota, id_suscripcion: sus, id_servicio: 1, id_personal: 1, ...hueco() });
      expect(a.body.error?.code).toBe('SUSCRIPCION_INVALIDA');
    });
    expect(await estadoPlan(sus)).toBe('Activa'); // nada se cancela
    expect((await enPrueba(() => agendar(c, sus))).status).toBe(201);
  });

  it('no aparece en «Mis planes» y reaparece al volver', async () => {
    const c = await cliente();
    const sus = await enPrueba(() => comprar(c));
    expect(await enReal(() => misPlanes(c))).toEqual([]);
    expect(await enPrueba(() => misPlanes(c))).toEqual([sus]);
  });

  it('la cita ya agendada sigue en la agenda, no se reprograma y la administración la cancela', async () => {
    const c = await cliente();
    const sus = await enPrueba(() => comprar(c));
    const cita = await enPrueba(() => citaAgendada(c, sus));
    await enReal(async () => {
      const lista = await request(app).get('/api/v1/citas').set(auth(admin));
      expect(lista.body.some((x) => x.id_cita === cita.id_cita)).toBe(true);
      const nuevo = hueco();
      for (const token of [c.token, admin]) {
        const r = await request(app).patch(`/api/v1/citas/${cita.id_cita}/reprogramar`).set(auth(token))
          .send({ fecha: nuevo.fecha, hora: nuevo.hora_inicio });
        expect(r.body.error?.code).toBe('SUSCRIPCION_INVALIDA');
      }
      const x = await request(app).patch(`/api/v1/citas/${cita.id_cita}/estado`).set(auth(admin))
        .send({ estado: 'Cancelada', nota: 'Cita de prueba' });
      expect(x.status).toBe(200);
    });
  });

  it('el detalle avisa al equipo (plan.otro_modo) para no ofrecer «Reprogramar»; al cliente no, ni en su modo', async () => {
    const c = await cliente();
    const sus = await enPrueba(() => comprar(c));
    const cita = await enPrueba(() => citaAgendada(c, sus));
    const personal = await loginPersonal();
    const detalle = async (token) => (await request(app).get(`/api/v1/citas/${cita.id_cita}`).set(auth(token))).body;
    await enReal(async () => {
      expect((await detalle(admin)).plan.otro_modo).toBe(true);
      expect((await detalle(personal)).plan.otro_modo).toBe(true);
      expect((await detalle(c.token)).plan).not.toHaveProperty('otro_modo');
    });
    await enPrueba(async () => {
      for (const token of [admin, personal, c.token]) expect((await detalle(token)).plan).not.toHaveProperty('otro_modo');
    });
  });

  it('no se amplía su vigencia ni se ofrece ampliarla', async () => {
    const c = await cliente();
    const sus = await enPrueba(() => comprar(c));
    const cita = await enPrueba(() => citaAgendada(c, sus));
    await query(`UPDATE suscripcion SET fecha_inicio = CURRENT_DATE - 40, fecha_fin = CURRENT_DATE - 2 WHERE id_suscripcion = $1`, [sus]);
    await query(`UPDATE cita SET estado = 'No atendida', motivo_no_atendida = 'Profesional no asistió' WHERE id_cita = $1`, [cita.id_cita]);
    const fin = hueco().fecha;
    await enReal(async () => {
      const d = await request(app).get(`/api/v1/citas/${cita.id_cita}`).set(auth(admin));
      expect(d.body.plan.requiere_extension).toBeFalsy();
      const r = await request(app).patch(`/api/v1/citas/${cita.id_cita}/extender-plan`).set(auth(admin))
        .send({ fecha_fin: fin, razon: 'Devolver el uso' });
      expect(r.body.error?.code).toBe('SUSCRIPCION_INVALIDA');
    });
    const d = await enPrueba(() => request(app).get(`/api/v1/citas/${cita.id_cita}`).set(auth(admin)));
    expect(d.body.plan.requiere_extension).toBe(true);
  });

  it('no bloquea la compra del mismo plan y activar el real no cancela el de prueba', async () => {
    const c = await cliente();
    const prueba = await enPrueba(() => comprar(c));
    const real = await enReal(() => comprar(c));
    expect(await estadoPlan(prueba)).toBe('Activa');
    expect(await estadoPlan(real)).toBe('Activa');
    expect(await enReal(() => misPlanes(c))).toEqual([real]);
    expect(await enPrueba(() => misPlanes(c))).toEqual([prueba]);
  });

  it('activar otro plan tampoco cancela el del otro modo, pero sí el anterior del mismo modo', async () => {
    const c = await cliente();
    const prueba = await enPrueba(() => comprar(c, 1));
    const real1 = await enReal(() => comprar(c, 1));
    const real2 = await enReal(() => comprar(c, 2));
    expect(await estadoPlan(prueba)).toBe('Activa');
    expect(await estadoPlan(real1)).toBe('Cancelada');
    expect(await estadoPlan(real2)).toBe('Activa');
  });

  it('un pago en curso del otro modo no bloquea la compra', async () => {
    const c = await cliente();
    const r = await enPrueba(() => checkout(c));
    await query(`UPDATE pago SET id_transaccion = 'tx-prueba-en-curso' WHERE id_pago = $1`, [r.body.pago.id_pago]);
    expect((await enPrueba(() => checkout(c))).status).toBe(409); // en su modo sí bloquea
    expect((await enReal(() => checkout(c))).status).toBe(201);
  });
});
