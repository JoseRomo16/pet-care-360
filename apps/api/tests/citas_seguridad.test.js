import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, agendar, congelarAhora, pagoDePlan } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { env } from '../src/config/env.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';
import { nombreFestivo } from '../src/utils/festivos.js';
import { usadosDeServicio, SQL_TIENE_USOS, sqlConsume } from '../src/modules/suscripciones/uso.js';

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; env.politicaNoAtendidaActiva = true; });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const DIA = (n) => { // el n-ésimo día atendible desde dentro de 60 (rango propio de este archivo); un festivo no sirve para reservar
  let dia = sumarDias(ahoraNegocio().fecha, 60);
  for (let i = 0; ; dia = sumarDias(dia, 1)) {
    if (nombreFestivo(dia)) continue;
    if (i === n) return dia;
    i += 1;
  }
};

async function cliente() {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Seg', especie: 'Canino', sexo: 'M' });
  return { token, idMascota: m.body.id_mascota };
}
const checkout = (c, body) => request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token))
  .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', ...body });
const estado = (token, id, e, extra = {}) => request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(token)).send({ estado: e, ...extra });
const iniciada = (idCita) => query(`UPDATE cita SET fecha = $1, hora_inicio = '00:00', hora_fin = '00:40' WHERE id_cita = $2`,
  [sumarDias(ahoraNegocio().fecha, -1), idCita]);

describe('Cancelar una visita que ya empezó', () => {
  it('el cliente no puede (CITA_YA_INICIADA): conserva el estado, no recupera el uso ni el dinero', async () => {
    const c = await cliente();
    const r = await checkout(c, { fecha: DIA(0), hora_inicio: '08:00' });
    await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
    await iniciada(r.body.cita.id_cita);
    const x = await estado(c.token, r.body.cita.id_cita, 'Cancelada');
    expect(x.status).toBe(422);
    expect(x.body.error.code).toBe('CITA_YA_INICIADA');
    expect((await query('SELECT estado FROM cita WHERE id_cita = $1', [r.body.cita.id_cita])).rows[0].estado).toBe('Programada');
    expect((await query('SELECT 1 FROM devolucion WHERE id_cita = $1', [r.body.cita.id_cita])).rowCount).toBe(0);
    // Con plan: igual, la unidad sigue consumida
    const p = await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 3, id_personal: 2, fecha: DIA(1), hora_inicio: '08:00' });
    await iniciada(p.body.id_cita);
    expect((await estado(c.token, p.body.id_cita, 'Cancelada')).body.error.code).toBe('CITA_YA_INICIADA');
  });

  it('el administrador sí puede cerrarla: la devolución queda en la cola manual, nunca automática', async () => {
    const c = await cliente();
    const r = await checkout(c, { fecha: DIA(2), hora_inicio: '08:00' });
    await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
    await iniciada(r.body.cita.id_cita);
    const admin = await loginAdmin();
    const x = await estado(admin, r.body.cita.id_cita, 'Cancelada', { nota: 'Visita ya iniciada: cierre administrativo' });
    expect(x.status).toBe(200);
    // Nunca automática ni silenciosa: queda en la cola manual para que el administrador decida.
    expect(x.body.devolucion).toMatchObject({ estado: 'Pendiente manual', metodo: 'manual' });
    const d = (await query('SELECT estado, metodo, monto, motivo FROM devolucion WHERE id_cita = $1', [r.body.cita.id_cita])).rows;
    expect(d).toHaveLength(1);
    expect(d[0].motivo).toMatch(/ya iniciada/);
    expect((await estado(admin, r.body.cita.id_cita, 'Cancelada', { nota: 'otra vez' })).status).toBe(422); // idempotente: ya cancelada
    expect((await query('SELECT 1 FROM devolucion WHERE id_cita = $1', [r.body.cita.id_cita])).rowCount).toBe(1);
  });

  it('un pago aprobado cuando el horario ya pasó NO agenda la cita y deja la devolución pendiente (idempotente)', async () => {
    const c = await cliente();
    const r = await checkout(c, { fecha: DIA(8), hora_inicio: '08:00' });
    await iniciada(r.body.cita.id_cita); // el horario reservado ya empezó
    const ev = (cs) => ({ referencia: r.body.pago.referencia, estado: 'Aprobado', estado_pasarela: 'APPROVED', id_transaccion: `tx-${cs}`,
      monto_centavos: 6000000, moneda: 'COP', checksum: cs });
    expect(await aplicarResultado(ev('tardio-pasado'), 'simulada')).toBe('aplicado');
    const cita = (await query('SELECT estado, motivo_cancelacion FROM cita WHERE id_cita = $1', [r.body.cita.id_cita])).rows[0];
    expect(cita.estado).toBe('Cancelada');
    expect(cita.motivo_cancelacion).toMatch(/devolución pendiente/);
    expect((await query('SELECT estado FROM pago WHERE referencia = $1', [r.body.pago.referencia])).rows[0].estado).toBe('Aprobado');
    const d = (await query('SELECT estado, metodo, monto FROM devolucion WHERE id_cita = $1', [r.body.cita.id_cita])).rows;
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ estado: 'Pendiente manual', metodo: 'manual' });
    expect(Number(d[0].monto)).toBe(60000);
    // Replay: sin duplicados
    await aplicarResultado(ev('tardio-pasado'), 'simulada');
    await aplicarResultado(ev('tardio-pasado-2'), 'simulada');
    expect((await query('SELECT 1 FROM devolucion WHERE id_cita = $1', [r.body.cita.id_cita])).rowCount).toBe(1);
  });
});

describe('Una sola regla de consumo en todos los lugares', () => {
  it('usadosDeServicio, SQL_TIENE_USOS y GET /suscripciones coinciden para cada estado de la cita', async () => {
    const c = await cliente();
    const plan = (await query(`SELECT id_plan FROM plan WHERE nombre = 'Plan de pruebas (inactivo)'`)).rows[0]
      ?? (await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, fecha: DIA(3), hora_inicio: '09:00' }),
        (await query(`SELECT id_plan FROM plan WHERE nombre = 'Plan de pruebas (inactivo)'`)).rows[0]);
    // Plan propio con 2 consultas para poder agotarlo
    const pl = (await query(`INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, estado)
      VALUES ('Paridad', 'x', 1000, 365, 'Inactivo') RETURNING id_plan`)).rows[0];
    await query('INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1, 1, 2)', [pl.id_plan]);
    const s = (await query(`INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
      VALUES ($1, $2, (NOW() AT TIME ZONE 'America/Bogota')::date, '2999-12-31', 'Activa') RETURNING id_suscripcion`, [c.idMascota, pl.id_plan])).rows[0];
    await pagoDePlan(s.id_suscripcion);
    void plan;
    const cita = async (hora, est) => {
      const r = await request(app).post('/api/v1/citas').set(auth(c.token)).send({
        id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, id_suscripcion: s.id_suscripcion, fecha: DIA(4), hora_inicio: hora });
      expect(r.status).toBe(201);
      await query('UPDATE cita SET estado = $1 WHERE id_cita = $2', [est, r.body.id_cita]);
    };
    const vistas = async () => {
      const a = await usadosDeServicio({ query }, s.id_suscripcion, 1);
      const sub = (await request(app).get('/api/v1/suscripciones').set(auth(c.token))).body.find((x) => x.id_suscripcion === s.id_suscripcion);
      const b = sub.usos_por_servicio.find((u) => u.id_servicio === 1).usados;
      const tiene = (await query(`SELECT EXISTS (SELECT 1 FROM suscripcion s WHERE s.id_suscripcion = $1 AND ${SQL_TIENE_USOS}) AS ok`, [s.id_suscripcion])).rows[0].ok;
      return { a, b, tiene, estado: sub.estado_efectivo };
    };
    await cita('08:00', 'Cancelada');
    expect(await vistas()).toEqual({ a: 0, b: 0, tiene: true, estado: 'Vigente' });
    await cita('09:00', 'No atendida');
    expect(await vistas()).toEqual({ a: 0, b: 0, tiene: true, estado: 'Vigente' });
    await cita('10:00', 'Realizada');
    await cita('12:00', 'Confirmada'); // 11:00 dejaría solo 20 min de traslado tras la consulta de las 10:00
    expect(await vistas()).toEqual({ a: 2, b: 2, tiene: false, estado: 'Agotado' });
  });
});

describe('La duración y la jornada las fija el servicio, no el cliente', () => {
  it('hora_fin enviada por el cliente se ignora (POST /citas y checkout-cita)', async () => {
    const c = await cliente();
    const a = await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, fecha: DIA(5), hora_inicio: '08:00', hora_fin: '17:30' });
    expect(a.status).toBe(201);
    expect(a.body.hora_fin.slice(0, 5)).toBe('08:40'); // consulta = 40 min
    const b = await checkout(c, { fecha: DIA(5), hora_inicio: '10:00', hora_fin: '10:05' });
    expect(b.status).toBe(201);
    const fila = (await query('SELECT hora_fin FROM cita WHERE id_cita = $1', [b.body.cita.id_cita])).rows[0];
    expect(String(fila.hora_fin).slice(0, 5)).toBe('10:40');
  });

  it('una visita que terminaría después de las 18:00 (o fuera de la cuadrícula) se rechaza', async () => {
    const c = await cliente();
    const tarde = await checkout(c, { id_servicio: 3, id_personal: 2, fecha: DIA(6), hora_inicio: '17:30' }); // baño 60 min
    expect(tarde.status).toBe(422);
    expect(tarde.body.error.code).toBe('HORARIO_FUERA_DE_JORNADA');
    const raro = await agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, fecha: DIA(6), hora_inicio: '09:10' });
    expect(raro.status).toBe(422);
    expect(raro.body.error.code).toBe('HORARIO_FUERA_DE_JORNADA');
    const ok = await checkout(c, { fecha: DIA(6), hora_inicio: '17:00' }); // 17:00 + 40 min < 18:00
    expect(ok.status).toBe(201);
  });
});

describe('Tope de reservas por pagar', () => {
  it('con solicitudes simultáneas nunca se superan 3 reservas pendientes', async () => {
    const c = await cliente();
    // Con 30 min de traslado entre visitas del mismo profesional, las seis caben (cada consulta dura 40 min).
    const horas = ['08:00', '09:30', '11:00', '12:30', '14:00', '15:30'];
    const rs = await Promise.all(horas.map((h) => checkout(c, { fecha: DIA(7), hora_inicio: h })));
    const codigos = rs.map((r) => r.status).sort();
    expect(codigos.filter((x) => x === 201)).toHaveLength(3);
    expect(rs.filter((r) => r.status === 409).every((r) => r.body.error.code === 'DEMASIADAS_RESERVAS_PENDIENTES')).toBe(true);
    const n = (await query(`SELECT count(*)::int AS n FROM cita ci JOIN mascota m ON m.id_mascota = ci.id_mascota
      WHERE m.id_usuario = (SELECT id_usuario FROM mascota WHERE id_mascota = $1) AND ci.estado = 'Pendiente de pago'`, [c.idMascota])).rows[0].n;
    expect(n).toBe(3);
  });
});

// ── QA PR A · Inasistencia («No atendida», informe §6.2) y cancelación del cliente (§6.3) ─────────────────────

/** Mueve la cita a HOY con esa hora (la API no deja crearla en el pasado). */
const hoyA = (idCita, ini = '10:00', fin = '10:40') =>
  query('UPDATE cita SET fecha = $1, hora_inicio = $3, hora_fin = $4 WHERE id_cita = $2', [ahoraNegocio().fecha, idCita, ini, fin]);
const devs = async (idCita) => (await query('SELECT * FROM devolucion WHERE id_cita = $1', [idCita])).rows;
const filaCita = async (idCita) => (await query('SELECT * FROM cita WHERE id_cita = $1', [idCita])).rows[0];
let dn = 20;
/** Siguiente día de este archivo que no sea festivo (la API no agenda en festivos). */
const diaNuevo = () => DIA(dn += 1);

/** Cliente con una consulta pagada individualmente y aprobada. */
async function conPago() {
  const c = await cliente();
  const r = await checkout(c, { fecha: diaNuevo(), hora_inicio: '08:00' });
  await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(c.token)).send({ resultado: 'aprobado' });
  return { ...c, idCita: r.body.cita.id_cita };
}
/** Cliente con un plan de UNA consulta y una visita agendada con él. */
async function conPlan() {
  const c = await cliente();
  const pl = (await query(`INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, estado)
    VALUES ('Una consulta ' || $1::text, 'x', 1000, 365, 'Inactivo') RETURNING id_plan`, [`${Date.now()}-${Math.random()}`])).rows[0];
  await query('INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1, 1, 1)', [pl.id_plan]);
  const sus = (await query(`INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
    VALUES ($1, $2, (NOW() AT TIME ZONE 'America/Bogota')::date, '2999-12-31', 'Activa') RETURNING id_suscripcion`, [c.idMascota, pl.id_plan])).rows[0];
  await pagoDePlan(sus.id_suscripcion);
  const r = await request(app).post('/api/v1/citas').set(auth(c.token)).send({
    id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, id_suscripcion: sus.id_suscripcion, fecha: diaNuevo(), hora_inicio: '08:00' });
  expect(r.status).toBe(201);
  return { ...c, idSuscripcion: sus.id_suscripcion, idCita: r.body.id_cita };
}
const resumenPlan = async (c) => (await request(app).get('/api/v1/suscripciones').set(auth(c.token))).body
  .find((x) => x.id_suscripcion === c.idSuscripcion);
const nuevaConPlan = (c, extra = {}) => request(app).post('/api/v1/citas').set(auth(c.token)).send({
  id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, id_suscripcion: c.idSuscripcion, fecha: diaNuevo(), hora_inicio: '09:00', ...extra });
/** Deja la visita Confirmada, de hoy a las 10:00, y congela el reloj a `ahora`. Devuelve el restaurador del reloj. */
async function visitaDeHoy(c, ahora, inicio = '10:00') {
  await hoyA(c.idCita, inicio, '10:40');
  const personal = await loginPersonal();
  expect((await estado(personal, c.idCita, 'Confirmada')).status).toBe(200);
  return congelarAhora(ahora);
}

describe('P1-5 «No atendida» solo cuando corresponde', () => {
  it('el profesional no puede marcarla antes de 15 minutos de espera (422 NO_ATENDIDA_PRONTO) ni sin nota (NOTA_REQUERIDA)', async () => {
    const c = await conPago();
    const personal = await loginPersonal();
    const restaurar = await visitaDeHoy(c, '10:14');
    try {
      const pronto = await estado(personal, c.idCita, 'No atendida', { nota: 'Llamé y no contestan' });
      expect(pronto.status).toBe(422);
      expect(pronto.body.error.code).toBe('NO_ATENDIDA_PRONTO');
      expect(pronto.body.error.message).toContain('desde las 10:15\u00a0a.\u00a0m.,'); // la hora no se parte
      expect((await filaCita(c.idCita)).estado).toBe('Confirmada');
    } finally { restaurar(); }
    const r2 = await congelarAhora('10:15');
    try {
      const sinNota = await estado(personal, c.idCita, 'No atendida');
      expect(sinNota.status).toBe(422);
      expect(sinNota.body.error.code).toBe('NOTA_REQUERIDA');
      const ok = await estado(personal, c.idCita, 'No atendida', { nota: 'Llamé dos veces; nadie abrió' });
      expect(ok.status).toBe(200);
      const f = await filaCita(c.idCita);
      expect(f).toMatchObject({ estado: 'No atendida', motivo_no_atendida: 'Cliente ausente', nota_no_atendida: 'Llamé dos veces; nadie abrió' });
    } finally { r2(); }
  });

  it('una visita futura NO se puede marcar «No atendida» por el profesional (el caso del informe)', async () => {
    const c = await conPago();
    const personal = await loginPersonal();
    await estado(personal, c.idCita, 'Confirmada');
    const r = await estado(personal, c.idCita, 'No atendida', { nota: 'x' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('NO_ATENDIDA_PRONTO');
    expect((await filaCita(c.idCita)).estado).toBe('Confirmada');
  });

  it('el detalle trae realizable_desde / no_atendida_desde para que la web solo los muestre', async () => {
    const c = await conPago();
    await hoyA(c.idCita, '10:00', '10:40');
    const personal = await loginPersonal();
    await estado(personal, c.idCita, 'Confirmada');
    const d = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(personal))).body;
    expect(d.realizable_desde).toBe(`${ahoraNegocio().fecha}T10:00:00-05:00`);
    expect(d.no_atendida_desde).toBe(`${ahoraNegocio().fecha}T10:15:00-05:00`);
    const a = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(await loginAdmin()))).body;
    expect(a.no_atendida_desde).toBe(`${ahoraNegocio().fecha}T10:00:00-05:00`); // el administrador puede saltarse la espera
    const cli = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(c.token))).body;
    expect(cli).not.toHaveProperty('no_atendida_desde');
  });

  it('«Realizada» se permite desde la hora de inicio (código nuevo VISITA_NO_INICIADA antes)', async () => {
    const c = await conPago();
    const personal = await loginPersonal();
    const restaurar = await visitaDeHoy(c, '09:59');
    try {
      const antes = await estado(personal, c.idCita, 'Realizada');
      expect(antes.status).toBe(422);
      expect(antes.body.error.code).toBe('VISITA_NO_INICIADA');
    } finally { restaurar(); }
    const r2 = await congelarAhora('10:00');
    try { expect((await estado(personal, c.idCita, 'Realizada')).status).toBe(200); } finally { r2(); }
  });

  it('el profesional NO puede marcar «Profesional no asistió» (403)', async () => {
    const c = await conPago();
    const personal = await loginPersonal();
    const restaurar = await visitaDeHoy(c, '10:30');
    try {
      const r = await estado(personal, c.idCita, 'No atendida', { motivo: 'Profesional no asistió', nota: 'x' });
      expect(r.status).toBe(403);
      expect((await filaCita(c.idCita)).estado).toBe('Confirmada');
    } finally { restaurar(); }
  });

  it('el administrador se salta la espera, pero con nota, y solo con la visita ya iniciada', async () => {
    const c = await conPago();
    const admin = await loginAdmin();
    const restaurar = await visitaDeHoy(c, '10:05');
    try {
      expect((await estado(admin, c.idCita, 'No atendida')).body.error.code).toBe('NOTA_REQUERIDA');
      const ok = await estado(admin, c.idCita, 'No atendida', { nota: 'El cliente avisó que no estaba' });
      expect(ok.status).toBe(200);
      expect((await filaCita(c.idCita)).motivo_no_atendida).toBe('Cliente ausente');
    } finally { restaurar(); }
    const futura = await conPago();
    const fut = await estado(admin, futura.idCita, 'No atendida', { motivo: 'Profesional no asistió', nota: 'x' });
    expect(fut.status).toBe(422); // antes de la hora de inicio no hay inasistencia: se cancela
    expect(fut.body.error.code).toBe('NO_ATENDIDA_PRONTO');
  });

  it('con la política apagada (producción) se conserva el comportamiento anterior', async () => {
    env.politicaNoAtendidaActiva = false;
    const c = await conPlan();
    const personal = await loginPersonal();
    await estado(personal, c.idCita, 'Confirmada');
    // «Realizada»: por día, con el código anterior
    expect((await estado(personal, c.idCita, 'Realizada')).body.error.code).toBe('FECHA_NO_ALCANZADA');
    // «No atendida»: sin espera ni nota, y el uso del plan vuelve
    const r = await estado(personal, c.idCita, 'No atendida');
    expect(r.status).toBe(200);
    expect(r.body.plan_uso_devuelto).toBe(true);
    expect((await filaCita(c.idCita)).motivo_no_atendida).toBeNull();
    expect((await resumenPlan(c)).usos_restantes).toBe(1);
    // El endpoint de corrección tampoco opera
    const corr = await request(app).patch(`/api/v1/citas/${c.idCita}/no-atendida`).set(auth(await loginAdmin()))
      .send({ excepcion: true, razon: 'prueba' });
    expect(corr.body.error.code).toBe('POLITICA_NO_ATENDIDA_INACTIVA');
  });
});

describe('§6.2 Qué pasa con el dinero y con el uso', () => {
  it('cliente ausente con plan: el uso pasa de 0 a 1 y no se puede volver a agendar con él', async () => {
    const c = await conPlan();
    const antes = await resumenPlan(c);
    expect(antes.usos_restantes).toBe(0); // la visita ya está agendada
    const personal = await loginPersonal();
    const restaurar = await visitaDeHoy(c, '10:20');
    try {
      const r = await estado(personal, c.idCita, 'No atendida', { nota: 'Nadie abrió' });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ plan_uso_descontado: true, plan_uso_devuelto: false, devolucion: null });
    } finally { restaurar(); }
    expect((await resumenPlan(c)).usos_restantes).toBe(0);
    expect((await resumenPlan(c)).usos_por_servicio.find((u) => u.id_servicio === 1).usados).toBe(1);
    const otra = await nuevaConPlan(c);
    expect(otra.status).toBe(422);
    expect(otra.body.error.code).toBe('PLAN_SIN_USOS');
    // El cliente ve con claridad qué pasó
    const det = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(c.token))).body;
    expect(det.plan.uso).toBe('descontado');
    expect(det.motivo_no_atendida).toBe('Cliente ausente');
    expect(det).not.toHaveProperty('nota_no_atendida'); // la nota es interna
  });

  it('cliente ausente con pago individual: no se crea devolución y se avisa por correo (aunque tenga los avisos apagados)', async () => {
    const c = await conPago();
    await request(app).patch('/api/v1/perfil/preferencias').set(auth(c.token)).send({ correo_recordatorio_cita: false });
    const personal = await loginPersonal();
    const restaurar = await visitaDeHoy(c, '10:20');
    enviadosEnPruebas.length = 0;
    try {
      const r = await estado(personal, c.idCita, 'No atendida', { nota: 'Nadie abrió' });
      expect(r.status).toBe(200);
      expect(r.body.devolucion).toBeNull();
    } finally { restaurar(); }
    expect(await devs(c.idCita)).toHaveLength(0);
    const correo = enviadosEnPruebas.find((m) => m.subject.startsWith('Visita no atendida'));
    expect(correo).toBeTruthy();
    expect(correo.text).toContain('no se devuelve el valor pagado');
    expect(correo.text).toContain('15 minutos');
    expect(correo.text).toContain('desde Ayuda'); // no inventa canales de contacto
    expect(correo.text).not.toMatch(/whatsapp|\+57|@petcare/i);
    const det = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(c.token))).body;
    expect(det.devolucion).toBeNull();
    expect(det.cobro.valor).toBeTruthy();
  });

  it('profesional no asistió (administrador): con pago crea UNA devolución aunque la visita ya empezó; con plan vuelve el uso', async () => {
    const admin = await loginAdmin();
    const p = await conPago();
    await hoyA(p.idCita, '10:00', '10:40');
    let restaurar = await congelarAhora('10:30');
    try {
      const r = await estado(admin, p.idCita, 'No atendida', { motivo: 'Profesional no asistió', nota: 'Carlos no llegó' });
      expect(r.status).toBe(200); // desde Programada, sin confirmar
      expect(r.body.devolucion).toMatchObject({ estado: 'Pendiente manual', metodo: 'manual' });
      expect(Number(r.body.devolucion.monto)).toBe(60000);
    } finally { restaurar(); }
    expect(await devs(p.idCita)).toHaveLength(1);
    expect(enviadosEnPruebas.some((m) => m.to && m.subject.startsWith('Visita no atendida')
      && m.text.includes('Te devolveremos el valor pagado'))).toBe(true);

    const c = await conPlan();
    await hoyA(c.idCita, '10:00', '10:40');
    restaurar = await congelarAhora('10:30');
    try {
      const r = await estado(admin, c.idCita, 'No atendida', { motivo: 'Profesional no asistió', nota: 'No llegó' });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ plan_uso_devuelto: true, plan_uso_descontado: false });
    } finally { restaurar(); }
    expect((await resumenPlan(c)).usos_restantes).toBe(1);
    expect((await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(c.token))).body.plan.uso).toBe('devuelto');
  });

  it('una excepción del administrador devuelve UNA sola vez aunque se pulse dos veces; el profesional no puede', async () => {
    const c = await conPago();
    const personal = await loginPersonal();
    const admin = await loginAdmin();
    const restaurar = await visitaDeHoy(c, '10:20');
    try { await estado(personal, c.idCita, 'No atendida', { nota: 'Nadie abrió' }); } finally { restaurar(); }
    expect(await devs(c.idCita)).toHaveLength(0);
    const cuerpo = { excepcion: true, razon: 'El cliente tuvo una emergencia médica' };
    expect((await request(app).patch(`/api/v1/citas/${c.idCita}/no-atendida`).set(auth(personal)).send(cuerpo)).status).toBe(403);
    expect((await request(app).patch(`/api/v1/citas/${c.idCita}/no-atendida`).set(auth(c.token)).send(cuerpo)).status).toBe(403);
    expect((await request(app).patch(`/api/v1/citas/${c.idCita}/no-atendida`).set(auth(admin)).send({ excepcion: true })).status).toBe(400); // sin motivo
    const [a, b] = await Promise.all([
      request(app).patch(`/api/v1/citas/${c.idCita}/no-atendida`).set(auth(admin)).send(cuerpo),
      request(app).patch(`/api/v1/citas/${c.idCita}/no-atendida`).set(auth(admin)).send(cuerpo)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await devs(c.idCita)).toHaveLength(1);
    const f = await filaCita(c.idCita);
    expect(f).toMatchObject({ excepcion_devolucion: true, excepcion_motivo: cuerpo.razon });
    expect(f.excepcion_por).toBeTruthy();
    expect(f.excepcion_en).toBeTruthy();
    // El detalle del administrador muestra quién y por qué; el cliente solo ve que hubo excepción
    const adm = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(admin))).body;
    expect(adm).toMatchObject({ excepcion_devolucion: true, excepcion_motivo: cuerpo.razon, nota_no_atendida: 'Nadie abrió' });
    const cli = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(c.token))).body;
    expect(cli.excepcion_devolucion).toBe(true);
    expect(cli).not.toHaveProperty('excepcion_motivo');
  });

  it('una excepción con plan devuelve el uso; corregir el motivo a «Profesional no asistió» también', async () => {
    const admin = await loginAdmin();
    const personal = await loginPersonal();
    const c = await conPlan();
    const restaurar = await visitaDeHoy(c, '10:20');
    try { await estado(personal, c.idCita, 'No atendida', { nota: 'Nadie abrió' }); } finally { restaurar(); }
    expect((await resumenPlan(c)).usos_restantes).toBe(0);
    const r = await request(app).patch(`/api/v1/citas/${c.idCita}/no-atendida`).set(auth(admin)).send({ excepcion: true, razon: 'Emergencia' });
    expect(r.status).toBe(200);
    expect((await resumenPlan(c)).usos_restantes).toBe(1);

    const p = await conPago();
    const restaurar2 = await visitaDeHoy(p, '10:20');
    try { await estado(personal, p.idCita, 'No atendida', { nota: 'Nadie abrió' }); } finally { restaurar2(); }
    const fix = await request(app).patch(`/api/v1/citas/${p.idCita}/no-atendida`).set(auth(admin)).send({ motivo: 'Profesional no asistió', razon: 'Sí era nuestro error' });
    expect(fix.status).toBe(200);
    expect(fix.body.motivo_no_atendida).toBe('Profesional no asistió');
    expect(await devs(p.idCita)).toHaveLength(1);
    // Ya devuelta: no se vuelve atrás
    const atras = await request(app).patch(`/api/v1/citas/${p.idCita}/no-atendida`).set(auth(admin)).send({ motivo: 'Cliente ausente', razon: 'Error mío' });
    expect(atras.body.error.code).toBe('YA_DEVUELTA');
  });

  it('si el plan ya venció, el uso devuelto pide ampliar la vigencia; el administrador la amplía y queda registrada', async () => {
    const admin = await loginAdmin();
    const c = await conPlan();
    await query(`UPDATE suscripcion SET fecha_inicio = (NOW() AT TIME ZONE 'America/Bogota')::date - 40, fecha_fin = (NOW() AT TIME ZONE 'America/Bogota')::date - 1 WHERE id_suscripcion = $1`, [c.idSuscripcion]);
    await hoyA(c.idCita, '10:00', '10:40');
    const restaurar = await congelarAhora('10:30');
    let r;
    try { r = await estado(admin, c.idCita, 'No atendida', { motivo: 'Profesional no asistió', nota: 'No llegó' }); } finally { restaurar(); }
    expect(r.body.plan_requiere_extension).toBe(true);
    const det = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(admin))).body;
    expect(det.plan).toMatchObject({ uso: 'devuelto', requiere_extension: true });
    const nueva = sumarDias(ahoraNegocio().fecha, 30);
    expect((await request(app).patch(`/api/v1/citas/${c.idCita}/extender-plan`).set(auth(await loginPersonal())).send({ fecha_fin: nueva, razon: 'x y z' })).status).toBe(403);
    const ext = await request(app).patch(`/api/v1/citas/${c.idCita}/extender-plan`).set(auth(admin)).send({ fecha_fin: nueva, razon: 'El profesional no asistió' });
    expect(ext.status).toBe(200);
    expect(ext.body.plan.requiere_extension).toBeUndefined();
    const s = (await query('SELECT fecha_fin, extension_por, extension_motivo FROM suscripcion WHERE id_suscripcion = $1', [c.idSuscripcion])).rows[0];
    expect(s.fecha_fin).toBe(nueva);
    expect(s.extension_por).toBeTruthy();
    expect(s.extension_motivo).toBe('El profesional no asistió');
  });

  it('el aviso al administrador por correo solo sale si ADMIN_AVISOS_CORREO está definido', async () => {
    const admin = await loginAdmin();
    const casos = [];
    for (const correo of ['', 'avisos@petcare360.local']) {
      env.adminAvisosCorreo = correo;
      const c = await conPlan();
      await query(`UPDATE suscripcion SET fecha_inicio = (NOW() AT TIME ZONE 'America/Bogota')::date - 40, fecha_fin = (NOW() AT TIME ZONE 'America/Bogota')::date - 1 WHERE id_suscripcion = $1`, [c.idSuscripcion]);
      await hoyA(c.idCita, '10:00', '10:40');
      enviadosEnPruebas.length = 0;
      const restaurar = await congelarAhora('10:30');
      try { await estado(admin, c.idCita, 'No atendida', { motivo: 'Profesional no asistió', nota: 'No llegó' }); } finally { restaurar(); }
      casos.push(enviadosEnPruebas.filter((m) => m.to === 'avisos@petcare360.local').length);
    }
    env.adminAvisosCorreo = '';
    expect(casos).toEqual([0, 1]);
  });

  it('la regla de consumo es la misma en usadosDeServicio, SQL_TIENE_USOS y GET /suscripciones para cada motivo', async () => {
    const c = await cliente();
    const pl = (await query(`INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, estado) VALUES ('Paridad 2', 'x', 1000, 365, 'Inactivo') RETURNING id_plan`)).rows[0];
    await query('INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1, 1, 3)', [pl.id_plan]);
    const sus = (await query(`INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
      VALUES ($1, $2, (NOW() AT TIME ZONE 'America/Bogota')::date, '2999-12-31', 'Activa') RETURNING id_suscripcion`, [c.idMascota, pl.id_plan])).rows[0];
    await pagoDePlan(sus.id_suscripcion);
    const cita = async (hora, est, motivo = null, excepcion = false) => {
      const r = await request(app).post('/api/v1/citas').set(auth(c.token)).send({
        id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, id_suscripcion: sus.id_suscripcion, fecha: diaNuevo(), hora_inicio: hora });
      await query('UPDATE cita SET estado = $1, motivo_no_atendida = $2, excepcion_devolucion = $3 WHERE id_cita = $4', [est, motivo, excepcion, r.body.id_cita]);
    };
    const vistas = async () => {
      const a = await usadosDeServicio({ query }, sus.id_suscripcion, 1);
      const w = (await request(app).get('/api/v1/suscripciones').set(auth(c.token))).body.find((x) => x.id_suscripcion === sus.id_suscripcion);
      const b = w.usos_por_servicio.find((u) => u.id_servicio === 1).usados;
      const sql = (await query(`SELECT count(*)::int AS n FROM cita c WHERE c.id_suscripcion = $1 AND ${sqlConsume('c')}`, [sus.id_suscripcion])).rows[0].n;
      return [a, b, sql];
    };
    await cita('08:00', 'No atendida', 'Cliente ausente');
    expect(await vistas()).toEqual([1, 1, 1]); // consume
    await cita('09:00', 'No atendida', 'Profesional no asistió');
    expect(await vistas()).toEqual([1, 1, 1]); // devuelve
    await cita('10:00', 'No atendida', 'Cliente ausente', true);
    expect(await vistas()).toEqual([1, 1, 1]); // excepción: devuelve
    await cita('11:00', 'No atendida', null);
    expect(await vistas()).toEqual([1, 1, 1]); // legada sin motivo: devuelve (comportamiento anterior)
  });
});

describe('§6.3 Cancelación: el cliente hasta 2 horas antes', () => {
  /** Visita de HOY a las 11:00 con el reloj en `ahora`. */
  async function visitaALas11(c, ahora) {
    await hoyA(c.idCita, '11:00', '11:40');
    return congelarAhora(ahora);
  }

  it('a las 9:00 exactas todavía se puede cancelar; a las 9:01 la API responde 422 CANCELACION_TARDIA y no cambia nada', async () => {
    const a = await conPago();
    let restaurar = await visitaALas11(a, '09:00');
    try {
      const ok = await estado(a.token, a.idCita, 'Cancelada');
      expect(ok.status).toBe(200);
      expect(ok.body.devolucion).toMatchObject({ estado: 'Pendiente manual' });
    } finally { restaurar(); }
    const b = await conPago();
    restaurar = await visitaALas11(b, '09:01');
    try {
      const tarde = await estado(b.token, b.idCita, 'Cancelada');
      expect(tarde.status).toBe(422);
      expect(tarde.body.error.code).toBe('CANCELACION_TARDIA');
      expect((await filaCita(b.idCita)).estado).toBe('Programada');
      expect(await devs(b.idCita)).toHaveLength(0);
    } finally { restaurar(); }
  });

  it('con plan, cancelar a tiempo devuelve el uso; tarde no', async () => {
    const a = await conPlan();
    let restaurar = await visitaALas11(a, '08:59');
    try {
      const r = await estado(a.token, a.idCita, 'Cancelada');
      expect(r.status).toBe(200);
      expect(r.body.plan_uso_devuelto).toBe(true);
    } finally { restaurar(); }
    expect((await resumenPlan(a)).usos_restantes).toBe(1);
    const b = await conPlan();
    restaurar = await visitaALas11(b, '09:30');
    try { expect((await estado(b.token, b.idCita, 'Cancelada')).body.error.code).toBe('CANCELACION_TARDIA'); } finally { restaurar(); }
    expect((await resumenPlan(b)).usos_restantes).toBe(0);
  });

  it('la visita ya iniciada conserva su código CITA_YA_INICIADA', async () => {
    const a = await conPago();
    const restaurar = await visitaALas11(a, '11:10');
    try { expect((await estado(a.token, a.idCita, 'Cancelada')).body.error.code).toBe('CITA_YA_INICIADA'); } finally { restaurar(); }
  });

  it('el detalle entrega cancelable_hasta y reprogramable_hasta (la web no calcula la regla); nulos si la cita está cerrada', async () => {
    const a = await conPago();
    await hoyA(a.idCita, '11:00', '11:40');
    const d = (await request(app).get(`/api/v1/citas/${a.idCita}`).set(auth(a.token))).body;
    expect(d.cancelable_hasta).toBe(`${ahoraNegocio().fecha}T09:00:00-05:00`);
    expect(d.reprogramable_hasta).toBe(`${ahoraNegocio().fecha}T09:00:00-05:00`);
    expect(d.cobro.devolucion_si_cancela).toBe(ahoraNegocio().minutos <= 9 * 60); // solo mientras la ventana siga abierta
    await query(`UPDATE cita SET estado = 'Cancelada' WHERE id_cita = $1`, [a.idCita]);
    const c = (await request(app).get(`/api/v1/citas/${a.idCita}`).set(auth(a.token))).body;
    expect(c.cancelable_hasta).toBeNull();
  });

  it('el administrador puede cancelar a las 10:30 (visita 11:00) con motivo obligatorio, y se crea UNA devolución', async () => {
    const admin = await loginAdmin();
    const a = await conPago();
    const restaurar = await visitaALas11(a, '10:30');
    try {
      const sin = await estado(admin, a.idCita, 'Cancelada');
      expect(sin.status).toBe(422);
      expect(sin.body.error.code).toBe('MOTIVO_REQUERIDO');
      const r = await estado(admin, a.idCita, 'Cancelada', { nota: 'Emergencia del cliente' });
      expect(r.status).toBe(200);
      expect(r.body.devolucion).toMatchObject({ estado: 'Pendiente manual' });
    } finally { restaurar(); }
    expect(await devs(a.idCita)).toHaveLength(1);
    // El cliente ve el motivo
    const det = (await request(app).get(`/api/v1/citas/${a.idCita}`).set(auth(a.token))).body;
    expect(det.motivo_cancelacion).toBe('Emergencia del cliente');
  });

  it('el límite es configurable (CITA_CANCELAR_ANTELACION_MIN), no un 120 fijo', async () => {
    const a = await conPago();
    env.citaCancelarAntelacionMin = 30;
    const restaurar = await visitaALas11(a, '10:29');
    try { expect((await estado(a.token, a.idCita, 'Cancelada')).status).toBe(200); } finally { restaurar(); env.citaCancelarAntelacionMin = 120; }
  });
});


describe('Revisión de seguridad: lo interno no llega al cliente y el profesional cancela con las mismas reglas', () => {
  it('la excepción autorizada guarda un motivo genérico en la devolución y el cliente solo ve campos seguros', async () => {
    const c = await conPago();
    const personal = await loginPersonal();
    const restaurar = await visitaDeHoy(c, '10:20');
    try { expect((await estado(personal, c.idCita, 'No atendida', { nota: 'Nadie abrió; hablé con el portero' })).status).toBe(200); } finally { restaurar(); }
    const admin = await loginAdmin();
    const razon = 'El cliente tuvo una urgencia médica familiar (dato interno)';
    const ex = await request(app).patch(`/api/v1/citas/${c.idCita}/no-atendida`).set(auth(admin)).send({ excepcion: true, razon });
    expect(ex.status).toBe(200);
    const [dev] = await devs(c.idCita);
    expect(dev.motivo).toBe('Excepción autorizada');
    expect(JSON.stringify(dev)).not.toContain('urgencia');
    expect((await filaCita(c.idCita)).excepcion_motivo).toBe(razon); // la razón detallada vive solo aquí
    // Cliente: devolución proyectada y sin datos internos
    const det = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(c.token))).body;
    expect(Object.keys(det.devolucion).sort()).toEqual(['estado', 'fecha_proceso', 'fecha_solicitud', 'id_devolucion', 'metodo', 'monto']);
    const texto = JSON.stringify(det);
    for (const privado of ['urgencia', 'portero', 'excepcion_motivo', 'nota_no_atendida']) expect(texto).not.toContain(privado);
    // El administrador sí ve la razón
    const a = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(admin))).body;
    expect(a.excepcion_motivo).toBe(razon);
    expect(a.devolucion).toHaveProperty('id_devolucion');
  });

  it('el profesional que cancela debe dejar una nota (MOTIVO_REQUERIDO) y el cliente la ve', async () => {
    const c = await conPago();
    const personal = await loginPersonal();
    const sin = await estado(personal, c.idCita, 'Cancelada');
    expect(sin.status).toBe(422);
    expect(sin.body.error.code).toBe('MOTIVO_REQUERIDO');
    expect((await filaCita(c.idCita)).estado).toBe('Programada');
    const ok = await estado(personal, c.idCita, 'Cancelada', { nota: 'Tuve una emergencia con otro paciente' });
    expect(ok.status).toBe(200);
    const det = (await request(app).get(`/api/v1/citas/${c.idCita}`).set(auth(c.token))).body;
    expect(det.motivo_cancelacion).toBe('Tuve una emergencia con otro paciente');
  });

  it('el profesional no puede cancelar una visita que ya empezó (CITA_YA_INICIADA); el administrador sí, con motivo', async () => {
    const c = await conPago();
    const personal = await loginPersonal();
    await estado(personal, c.idCita, 'Confirmada');
    await hoyA(c.idCita, '10:00', '10:40');
    const restaurar = await congelarAhora('10:30');
    try {
      const r = await estado(personal, c.idCita, 'Cancelada', { nota: 'No llego' });
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('CITA_YA_INICIADA');
      expect((await filaCita(c.idCita)).estado).toBe('Confirmada');
      const adm = await estado(await loginAdmin(), c.idCita, 'Cancelada', { nota: 'Cierre administrativo' });
      expect(adm.status).toBe(200);
    } finally { restaurar(); }
  });
});

describe('Política de devolución coherente (una sola regla)', () => {
  it('correspondeDevolver: el cliente dentro de la ventana, el equipo siempre antes de empezar, nunca con la visita iniciada', async () => {
    const { correspondeDevolver } = await import('../src/modules/devoluciones/devoluciones.service.js');
    const hoy = ahoraNegocio().fecha;
    const restaurar = await congelarAhora('09:00');
    try {
      expect(correspondeDevolver('Cliente', { fecha: hoy, hora_inicio: '11:00' })).toBe(true);
      expect(correspondeDevolver('Cliente', { fecha: hoy, hora_inicio: '11:01' })).toBe(true);
      expect(correspondeDevolver('Cliente', { fecha: hoy, hora_inicio: '10:59' })).toBe(false);
      expect(correspondeDevolver('Administrador', { fecha: hoy, hora_inicio: '09:30' })).toBe(true);
      expect(correspondeDevolver('Personal', { fecha: hoy, hora_inicio: '09:30' })).toBe(true);
      expect(correspondeDevolver('Administrador', { fecha: hoy, hora_inicio: '08:30' })).toBe(false);
    } finally { restaurar(); }
  });

  it('reprogramar conserva el uso del plan y el pago (no crea devolución ni consume)', async () => {
    const c = await conPlan();
    const nueva = diaNuevo();
    const r = await request(app).patch(`/api/v1/citas/${c.idCita}/reprogramar`).set(auth(c.token)).send({ fecha: nueva, hora: '10:00' });
    expect(r.status).toBe(200);
    expect((await resumenPlan(c)).usos_restantes).toBe(0); // sigue ocupando su único uso
    expect(await devs(c.idCita)).toHaveLength(0);
    const p = await conPago();
    const r2 = await request(app).patch(`/api/v1/citas/${p.idCita}/reprogramar`).set(auth(p.token)).send({ fecha: diaNuevo(), hora: '10:00' });
    expect(r2.status).toBe(200);
    expect(await devs(p.idCita)).toHaveLength(0);
  });

  it('la reprogramación del cliente se cierra en la misma ventana que la cancelación (2 h)', async () => {
    const c = await conPago();
    await hoyA(c.idCita, '11:00', '11:40');
    const restaurar = await congelarAhora('09:30');
    try {
      const r = await request(app).patch(`/api/v1/citas/${c.idCita}/reprogramar`).set(auth(c.token)).send({ fecha: diaNuevo(), hora: '10:00' });
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('REPROGRAMACION_TARDIA');
    } finally { restaurar(); }
  });
});
