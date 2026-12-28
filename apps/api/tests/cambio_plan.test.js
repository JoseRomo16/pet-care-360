import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';

afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const checkout = (token, id_mascota, id_plan) =>
  request(app).post('/api/v1/pagos/checkout').set(auth(token)).send({ id_mascota, id_plan, medio_pago: 'Tarjeta' });
const simular = (token, ref, resultado) =>
  request(app).post(`/api/v1/pagos/${ref}/simular`).set(auth(token)).send({ resultado });
const estados = async (idMascota) =>
  (await query('SELECT id_plan, estado FROM suscripcion WHERE id_mascota = $1 ORDER BY id_suscripcion', [idMascota])).rows
    .map((r) => `${r.id_plan}:${r.estado}`);

async function conPlanActivo(idPlan = 1) {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Cambio', especie: 'Canino', sexo: 'M' });
  const idMascota = m.body.id_mascota;
  const c = await checkout(token, idMascota, idPlan);
  await simular(token, c.body.pago.referencia, 'aprobado');
  return { token, idMascota };
}

describe('Planes · sin duplicados y cambio de plan', () => {
  it('mismo plan ya activo → 409 PLAN_YA_ACTIVO y no crea nada', async () => {
    const { token, idMascota } = await conPlanActivo(1);
    const r = await checkout(token, idMascota, 1);
    expect(r.status).toBe(409);
    expect(r.body.error?.code ?? r.body.code).toBe('PLAN_YA_ACTIVO');
    expect(await estados(idMascota)).toEqual(['1:Activa']);
  });

  it('mismo plan pendiente sin transacción se reutiliza (201 mismo pago); con transacción en curso → 409', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Doble', especie: 'Felino', sexo: 'H' });
    const a = await checkout(token, m.body.id_mascota, 1);
    const b = await checkout(token, m.body.id_mascota, 1);
    expect(b.status).toBe(201);
    expect(b.body.pago.referencia).toBe(a.body.pago.referencia);
    await query(`UPDATE pago SET id_transaccion = 'tx-en-curso' WHERE referencia = $1`, [a.body.pago.referencia]);
    const c = await checkout(token, m.body.id_mascota, 1);
    expect(c.status).toBe(409);
    expect(c.body.error?.code ?? c.body.code).toBe('PLAN_YA_ACTIVO');
  });

  it('un plan activo vencido por fecha permite volver a comprarlo (renovación)', async () => {
    const { token, idMascota } = await conPlanActivo(1);
    await query(`UPDATE suscripcion SET fecha_inicio = (NOW() AT TIME ZONE 'America/Bogota')::date - 40, fecha_fin = (NOW() AT TIME ZONE 'America/Bogota')::date - 10 WHERE id_mascota = $1`, [idMascota]);
    const r = await checkout(token, idMascota, 1);
    expect(r.status).toBe(201);
    await simular(token, r.body.pago.referencia, 'aprobado');
    expect(await estados(idMascota)).toEqual(['1:Vencida', '1:Activa']);
  });

  it('otro plan aprobado cierra el anterior en la misma transacción; el replay no cambia nada', async () => {
    const { token, idMascota } = await conPlanActivo(1);
    const c = await checkout(token, idMascota, 2);
    expect(c.status).toBe(201);
    // Pendiente: el plan viejo sigue activo.
    expect(await estados(idMascota)).toEqual(['1:Activa', '2:Pendiente']);
    const ok = await simular(token, c.body.pago.referencia, 'aprobado');
    expect(ok.body.estado_suscripcion).toBe('Activa');
    expect(await estados(idMascota)).toEqual(['1:Cancelada', '2:Activa']);
    // Replay (mismo evento y otro resultado tardío): sin doble aplicación.
    const ev = { referencia: c.body.pago.referencia, estado: 'Aprobado', estado_pasarela: 'APPROVED', id_transaccion: 'X', checksum: 'chk-replay' };
    expect(await aplicarResultado(ev, 'simulada')).toBe('ya_final');
    expect(await aplicarResultado(ev, 'simulada')).toBe('duplicado');
    await simular(token, c.body.pago.referencia, 'aprobado');
    expect(await estados(idMascota)).toEqual(['1:Cancelada', '2:Activa']);
  });

  it('pago del nuevo plan rechazado, vencido o pendiente deja el anterior activo', async () => {
    const { token, idMascota } = await conPlanActivo(1);
    const c = await checkout(token, idMascota, 2);
    await simular(token, c.body.pago.referencia, 'pendiente');
    expect(await estados(idMascota)).toEqual(['1:Activa', '2:Pendiente']);
    await simular(token, c.body.pago.referencia, 'rechazado');
    expect(await estados(idMascota)).toEqual(['1:Activa', '2:Cancelada']);
    const d = await checkout(token, idMascota, 2);
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [d.body.pago.referencia]);
    await request(app).get(`/api/v1/pagos/${d.body.pago.referencia}`).set(auth(token));
    expect(await estados(idMascota)).toEqual(['1:Activa', '2:Cancelada', '2:Cancelada']);
  });

  it('el cambio solo afecta a la mascota del pago', async () => {
    const { token, idMascota } = await conPlanActivo(1);
    const m2 = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Otra', especie: 'Canino', sexo: 'H' });
    const c = await checkout(token, m2.body.id_mascota, 2);
    await simular(token, c.body.pago.referencia, 'aprobado');
    expect(await estados(idMascota)).toEqual(['1:Activa']);
  });

  it('usos_restantes: incluidos menos citas no canceladas vinculadas', async () => {
    const { token, idMascota } = await conPlanActivo(1); // 1 consulta + 1 baño
    const lista = async () => (await request(app).get('/api/v1/suscripciones').set(auth(token))).body[0];
    expect(await lista()).toMatchObject({ usos_incluidos: 2, usos_restantes: 2 });
    const sus = (await query('SELECT id_suscripcion FROM suscripcion WHERE id_mascota = $1', [idMascota])).rows[0].id_suscripcion;
    const per = (await query('SELECT id_personal FROM personal LIMIT 1')).rows[0].id_personal;
    await query(
      `INSERT INTO cita (id_mascota, id_servicio, id_personal, id_suscripcion, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
       VALUES ($1, 3, $2, $3, (NOW() AT TIME ZONE 'America/Bogota')::date + 3, '10:00', '11:00', 'Calle 1', 'Programada'),
              ($1, 3, $2, $3, (NOW() AT TIME ZONE 'America/Bogota')::date + 4, '10:00', '11:00', 'Calle 1', 'Cancelada')`, [idMascota, per, sus]);
    expect(await lista()).toMatchObject({ usos_incluidos: 2, usos_restantes: 1 });
  });
});
