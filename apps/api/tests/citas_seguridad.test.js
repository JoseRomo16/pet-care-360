import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, agendar } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { env } from '../src/config/env.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';
import { usadosDeServicio, SQL_TIENE_USOS } from '../src/modules/suscripciones/uso.js';

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; env.reembolsoAntelacionMinHoras = 0; });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const DIA = (n) => sumarDias(ahoraNegocio().fecha, 60 + n); // rango propio de este archivo

async function cliente() {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Seg', especie: 'Canino', sexo: 'M' });
  return { token, idMascota: m.body.id_mascota };
}
const checkout = (c, body) => request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token))
  .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', ...body });
const estado = (token, id, e) => request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(token)).send({ estado: e });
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
    const x = await estado(admin, r.body.cita.id_cita, 'Cancelada');
    expect(x.status).toBe(200);
    // Nunca automática ni silenciosa: queda en la cola manual para que el administrador decida.
    expect(x.body.devolucion).toMatchObject({ estado: 'Pendiente manual', metodo: 'manual' });
    const d = (await query('SELECT estado, metodo, monto, motivo FROM devolucion WHERE id_cita = $1', [r.body.cita.id_cita])).rows;
    expect(d).toHaveLength(1);
    expect(d[0].motivo).toMatch(/ya iniciada/);
    expect((await estado(admin, r.body.cita.id_cita, 'Cancelada')).status).toBe(422); // idempotente: ya cancelada
    expect((await query('SELECT 1 FROM devolucion WHERE id_cita = $1', [r.body.cita.id_cita])).rowCount).toBe(1);
  });

  it('un pago aprobado cuando el horario ya pasó NO agenda la cita y deja la devolución pendiente (idempotente)', async () => {
    const c = await cliente();
    const r = await checkout(c, { fecha: DIA(8), hora_inicio: '08:00' });
    await iniciada(r.body.cita.id_cita); // el horario reservado ya empezó
    const ev = (cs) => ({ referencia: r.body.pago.referencia, estado: 'Aprobado', estado_pasarela: 'APPROVED', id_transaccion: `tx-${cs}`,
      monto_centavos: 6000000, moneda: 'COP', checksum: cs });
    expect(await aplicarResultado(ev('tardio-pasado'), 'simulada')).toBe('aplicado');
    const cita = (await query('SELECT estado, observaciones FROM cita WHERE id_cita = $1', [r.body.cita.id_cita])).rows[0];
    expect(cita.estado).toBe('Cancelada');
    expect(cita.observaciones).toMatch(/devolución pendiente/);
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
      VALUES ($1, $2, CURRENT_DATE, '2999-12-31', 'Activa') RETURNING id_suscripcion`, [c.idMascota, pl.id_plan])).rows[0];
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
    await cita('11:00', 'Confirmada');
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
    const horas = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00'];
    const rs = await Promise.all(horas.map((h) => checkout(c, { fecha: DIA(7), hora_inicio: h })));
    const codigos = rs.map((r) => r.status).sort();
    expect(codigos.filter((x) => x === 201)).toHaveLength(3);
    expect(rs.filter((r) => r.status === 409).every((r) => r.body.error.code === 'DEMASIADAS_RESERVAS_PENDIENTES')).toBe(true);
    const n = (await query(`SELECT count(*)::int AS n FROM cita ci JOIN mascota m ON m.id_mascota = ci.id_mascota
      WHERE m.id_usuario = (SELECT id_usuario FROM mascota WHERE id_mascota = $1) AND ci.estado = 'Pendiente de pago'`, [c.idMascota])).rows[0].n;
    expect(n).toBe(3);
  });
});
