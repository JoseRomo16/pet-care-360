import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, llegaElDiaDe } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// Huecos únicos en los próximos días (los demás archivos usan fechas lejanas): día +2…, una hora distinta por escenario.
let n = 0;
const hueco = () => {
  n += 1;
  return { fecha: sumarDias(ahoraNegocio().fecha, 2 + Math.floor(n / 9)), hora_inicio: `${String(8 + (n % 9)).padStart(2, '0')}:00` };
};

// Seed: servicio 1 = Consulta (vet, personal 1) · 2 = Vacunación · 3 = Baño (estilista, personal 2); Plan Básico (1) = 1 consulta + 1 baño, 30 días.
async function conPlan(idPlan = 1) {
  const { token, usuario } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Plan', especie: 'Canino', sexo: 'M' });
  const idMascota = m.body.id_mascota;
  const c = await request(app).post('/api/v1/pagos/checkout').set(auth(token)).send({ id_mascota: idMascota, id_plan: idPlan, medio_pago: 'Tarjeta' });
  await request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set(auth(token)).send({ resultado: 'aprobado' });
  const subs = await request(app).get('/api/v1/suscripciones').set(auth(token));
  const sus = subs.body.find((s) => s.estado === 'Activa');
  return { token, usuario, idMascota, idSuscripcion: sus.id_suscripcion };
}
const citaConPlan = (t, extra = {}) => request(app).post('/api/v1/citas').set(auth(t.token)).send({
  id_mascota: t.idMascota, id_suscripcion: t.idSuscripcion, id_servicio: 1, id_personal: 1, ...hueco(), ...extra });
const resumen = async (t) => (await request(app).get('/api/v1/suscripciones').set(auth(t.token))).body
  .find((s) => s.id_suscripcion === t.idSuscripcion);
const usos = (s, idServicio) => s.usos_por_servicio.find((u) => u.id_servicio === idServicio);

describe('Consumo del plan al agendar', () => {
  it('agendar con el plan vincula la cita y consume 1 unidad de ese servicio', async () => {
    const t = await conPlan();
    const antes = await resumen(t);
    expect(antes.estado_efectivo).toBe('Vigente');
    expect(usos(antes, 1)).toMatchObject({ incluidos: 1, usados: 0, restantes: 1 });
    expect(antes.vigencia_restante_dias).toBe(30);
    const r = await citaConPlan(t);
    expect(r.status).toBe(201);
    expect(r.body.id_suscripcion).toBe(t.idSuscripcion);
    expect(r.body.estado).toBe('Programada');
    const dsp = await resumen(t);
    expect(usos(dsp, 1)).toMatchObject({ usados: 1, restantes: 0 });
    expect(usos(dsp, 3)).toMatchObject({ usados: 0, restantes: 1 });
    expect(dsp.estado_efectivo).toBe('Vigente'); // aún queda el baño
    expect(dsp.usos_restantes).toBe(1);
    // Compatibilidad: los campos históricos siguen ahí.
    expect(dsp).toMatchObject({ plan: 'Plan Básico', estado: 'Activa', usos_incluidos: 2 });
    const detalle = await request(app).get(`/api/v1/citas/${r.body.id_cita}`).set(auth(t.token));
    expect(detalle.body.plan).toMatchObject({ id_suscripcion: t.idSuscripcion, nombre: 'Plan Básico' });
    expect(detalle.body.cobro).toBeNull();
  });

  it('sin unidades → 422 PLAN_SIN_USOS; gastar todo deja el plan «Agotado»', async () => {
    const t = await conPlan();
    expect((await citaConPlan(t)).status).toBe(201);
    const otra = await citaConPlan(t);
    expect(otra.status).toBe(422);
    expect(otra.body.error.code).toBe('PLAN_SIN_USOS');
    expect(otra.body.error.message).toContain('Consulta general');
    expect((await citaConPlan(t, { id_servicio: 3, id_personal: 2 })).status).toBe(201);
    const s = await resumen(t);
    expect(s.estado_efectivo).toBe('Agotado');
    expect(s.usos_restantes).toBe(0);
  });

  it('cancelar la cita (o marcarla «No atendida» por el profesional) devuelve la unidad', async () => {
    const t = await conPlan();
    const c1 = await citaConPlan(t);
    expect(usos(await resumen(t), 1).restantes).toBe(0);
    const can = await request(app).patch(`/api/v1/citas/${c1.body.id_cita}/estado`).set(auth(t.token)).send({ estado: 'Cancelada' });
    expect(can.status).toBe(200);
    expect(can.body.plan_uso_devuelto).toBe(true);
    expect(can.body.devolucion).toBeNull();
    expect(usos(await resumen(t), 1)).toMatchObject({ usados: 0, restantes: 1 });
    const c2 = await citaConPlan(t); // se puede volver a usar
    expect(c2.status).toBe(201);
    const admin = await loginAdmin();
    await request(app).patch(`/api/v1/citas/${c2.body.id_cita}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
    await llegaElDiaDe(c2.body.id_cita, { minutosDespues: 30 });
    const na = await request(app).patch(`/api/v1/citas/${c2.body.id_cita}/estado`).set(auth(admin))
      .send({ estado: 'No atendida', motivo: 'Profesional no asistió', nota: 'El profesional no llegó' });
    expect(na.status).toBe(200);
    expect(na.body.plan_uso_devuelto).toBe(true);
    expect(usos(await resumen(t), 1).restantes).toBe(1);
  });

  it('plan vencido por fecha → 422 PLAN_VENCIDO («Tu plan … venció el …») y estado «Vencido»', async () => {
    const t = await conPlan();
    await query(`UPDATE suscripcion SET fecha_inicio = (NOW() AT TIME ZONE 'America/Bogota')::date - 40, fecha_fin = (NOW() AT TIME ZONE 'America/Bogota')::date - 3 WHERE id_suscripcion = $1`, [t.idSuscripcion]);
    const r = await citaConPlan(t);
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('PLAN_VENCIDO');
    expect(r.body.error.message).toMatch(/Tu plan Plan Básico venció el \d+ de \w+ de \d{4}/);
    const s = await resumen(t);
    expect(s.estado_efectivo).toBe('Vencido');
    expect(s.vigencia_restante_dias).toBe(0);
  });

  it('una cita fuera de la vigencia del plan → 422 PLAN_FUERA_DE_VIGENCIA', async () => {
    const t = await conPlan();
    const r = await citaConPlan(t, { fecha: sumarDias(ahoraNegocio().fecha, 60), hora_inicio: '09:00' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('PLAN_FUERA_DE_VIGENCIA');
  });

  it('servicio que el plan no incluye → SERVICIO_FUERA_DEL_PLAN; suscripción ajena → SUSCRIPCION_INVALIDA', async () => {
    const t = await conPlan();
    const v = await citaConPlan(t, { id_servicio: 2 });
    expect(v.status).toBe(422);
    expect(v.body.error.code).toBe('SERVICIO_FUERA_DEL_PLAN');
    const otro = await conPlan();
    const x = await citaConPlan({ ...t, idSuscripcion: otro.idSuscripcion });
    expect(x.status).toBe(422);
    expect(x.body.error.code).toBe('SUSCRIPCION_INVALIDA');
  });

  it('cliente sin plan: POST /citas se rechaza con 409 PAGO_REQUERIDO', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Libre', especie: 'Canino', sexo: 'M' });
    const r = await request(app).post('/api/v1/citas').set(auth(token))
      .send({ id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, ...hueco() });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('PAGO_REQUERIDO');
  });

  it('dos reservas simultáneas de la última unidad: solo una se acepta', async () => {
    const t = await conPlan();
    const [a, b] = await Promise.all([citaConPlan(t), citaConPlan(t)]);
    expect([a.status, b.status].sort()).toEqual([201, 422]);
    const s = await resumen(t);
    expect(usos(s, 1).usados).toBe(1);
  });

  it('reprogramar una cita del plan más allá de fecha_fin → PLAN_FUERA_DE_VIGENCIA; dentro, sí', async () => {
    const t = await conPlan();
    const c = await citaConPlan(t);
    const lejos = await request(app).patch(`/api/v1/citas/${c.body.id_cita}/reprogramar`).set(auth(t.token))
      .send({ fecha: sumarDias(ahoraNegocio().fecha, 45), hora: '09:00' });
    expect(lejos.status).toBe(422);
    expect(lejos.body.error.code).toBe('PLAN_FUERA_DE_VIGENCIA');
    const h = hueco();
    const ok = await request(app).patch(`/api/v1/citas/${c.body.id_cita}/reprogramar`).set(auth(t.token)).send({ fecha: h.fecha, hora: h.hora_inicio });
    expect(ok.status).toBe(200);
  });

  it('el administrador agenda para un cliente sin cobro ni plan (queda Programada)', async () => {
    const { idMascota } = await conPlan();
    const admin = await loginAdmin();
    const r = await request(app).post('/api/v1/citas').set(auth(admin))
      .send({ id_mascota: idMascota, id_servicio: 2, id_personal: 1, ...hueco() });
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe('Programada');
    expect(r.body.id_suscripcion).toBeNull();
    const pagos = await query('SELECT 1 FROM pago WHERE id_cita = $1', [r.body.id_cita]);
    expect(pagos.rowCount).toBe(0);
  });
});

describe('Volver a comprar un plan', () => {
  const checkout = (t, plan = 1) => request(app).post('/api/v1/pagos/checkout').set(auth(t.token))
    .send({ id_mascota: t.idMascota, id_plan: plan, medio_pago: 'PSE' });

  it('con unidades y vigente, el mismo plan sigue bloqueado (PLAN_YA_ACTIVO)', async () => {
    const t = await conPlan();
    expect((await checkout(t)).status).toBe(409);
  });

  it('agotado → se puede comprar de nuevo; al aprobar, el anterior se cierra y el nuevo queda vigente', async () => {
    const t = await conPlan();
    await citaConPlan(t);
    await citaConPlan(t, { id_servicio: 3, id_personal: 2 });
    expect((await resumen(t)).estado_efectivo).toBe('Agotado');
    const c = await checkout(t);
    expect(c.status).toBe(201);
    await request(app).post(`/api/v1/pagos/${c.body.pago.referencia}/simular`).set(auth(t.token)).send({ resultado: 'aprobado' });
    const subs = (await request(app).get('/api/v1/suscripciones').set(auth(t.token))).body;
    expect(subs.map((s) => s.estado_efectivo).sort()).toEqual(['Cancelada', 'Vigente']);
    const nueva = subs.find((s) => s.estado_efectivo === 'Vigente');
    expect(usos(nueva, 1)).toMatchObject({ usados: 0, restantes: 1 });
  });

  it('vencido por fecha → se puede comprar el mismo plan otra vez', async () => {
    const t = await conPlan();
    await query(`UPDATE suscripcion SET fecha_inicio = (NOW() AT TIME ZONE 'America/Bogota')::date - 40, fecha_fin = (NOW() AT TIME ZONE 'America/Bogota')::date - 3 WHERE id_suscripcion = $1`, [t.idSuscripcion]);
    expect((await checkout(t)).status).toBe(201);
  });
});
