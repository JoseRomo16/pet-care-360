import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, congelarAhora, conSesionesLargas, diaAtendible } from './helpers.js';
import { closePool, query, pool } from '../src/config/db.js';

// Reintento de pago de una reserva pendiente (QA, tarea C). Quien aparta un horario con ≥ 2 h de anticipación y vuelve a
// pagar cuando ya faltan menos de 2 h recibe SU MISMA reserva: no se le exige otra vez una anticipación que ya cumplió. Una
// reserva nueva, ajena, vencida o de una hora que ya empezó sigue sujeta a las reglas de siempre. El reloj se congela en un
// día del calendario del negocio, así que las pruebas pasan a cualquier hora (incluida la franja de 19:00 a 24:00 de Colombia).
const auth = (t) => ({ Authorization: `Bearer ${t}` });

// Días propios, a ~600 días de hoy (otros archivos usan +400, +450 y +520 y 2027 fijo; comparten la misma base).
const DIAS = [];
for (let d = 600; DIAS.length < 8; d += 1) { const f = diaAtendible(d); if (!DIAS.includes(f)) DIAS.push(f); }

let restaurarJwt;
beforeAll(async () => { restaurarJwt = await conSesionesLargas(800); });
afterAll(async () => { restaurarJwt?.(); await closePool(); });

async function cliente() {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Reintento', especie: 'Canino', sexo: 'M' });
  expect(m.status, JSON.stringify(m.body)).toBe(201);
  const dueno = await query('SELECT id_usuario FROM mascota WHERE id_mascota = $1', [m.body.id_mascota]);
  return { token, idMascota: m.body.id_mascota, idUsuario: dueno.rows[0].id_usuario };
}
const checkout = (c, fecha, hora) => request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token))
  .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', fecha, hora_inicio: hora });
const citas = async (idMascota) => (await query('SELECT count(*)::int AS n FROM cita WHERE id_mascota = $1', [idMascota])).rows[0].n;
const pagos = async (idMascota) => (await query(
  'SELECT count(*)::int AS n FROM pago p JOIN cita c ON c.id_cita = p.id_cita WHERE c.id_mascota = $1', [idMascota])).rows[0].n;

/** Ejecuta `fn` con el reloj congelado en `hhmm` del día `fecha` y lo restaura siempre. */
async function aLas(hhmm, fecha, fn) {
  const restaurar = await congelarAhora(hhmm, fecha);
  try { return await fn(); } finally { restaurar(); }
}

/** Aparta `hora` a las 10:00 (faltan 2 h 30 min: pasa) y devuelve el cliente y su pago pendiente. */
async function apartar(F, hora = '12:30') {
  const c = await cliente();
  const r = await aLas('10:00', F, () => checkout(c, F, hora));
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  expect(r.body.cita?.estado).toBe('Pendiente de pago');
  return { c, pago: r.body.pago, idCita: r.body.cita.id_cita };
}

describe('Reintento de pago con menos de 2 horas (POST /pagos/checkout-cita)', () => {
  it('con su reserva pendiente vigente, el reintento devuelve la MISMA reserva aunque ya falten menos de 2 horas', async () => {
    const F = DIAS[0];
    const { c, pago } = await apartar(F);
    await aLas('11:00', F, async () => { // faltan 90 min para las 12:30
      const otra = await checkout(c, F, '12:30');
      expect(otra.status, JSON.stringify(otra.body)).toBe(201);
      expect(otra.body.pago.referencia).toBe(pago.referencia);
      expect(otra.body.cita).toBeNull(); // no se creó una cita nueva
    });
    expect(await citas(c.idMascota)).toBe(1);
    expect(await pagos(c.idMascota)).toBe(1);
  });

  it('también funciona minutos antes de la hora (faltan 5 min) mientras la reserva siga vigente', async () => {
    const F = DIAS[1];
    const { c, pago } = await apartar(F);
    await aLas('12:25', F, async () => {
      const otra = await checkout(c, F, '12:30');
      expect(otra.status, JSON.stringify(otra.body)).toBe(201);
      expect(otra.body.pago.referencia).toBe(pago.referencia);
    });
    expect(await citas(c.idMascota)).toBe(1);
  });

  it('un horario NUEVO con menos de 2 horas sigue rechazado (422) aunque el cliente tenga otra reserva vigente', async () => {
    const F = DIAS[2];
    const { c } = await apartar(F);
    await aLas('11:00', F, async () => {
      const nueva = await checkout(c, F, '11:30'); // otra hora (faltan 30 min): no es un reintento
      expect(nueva.status).toBe(422);
      expect(nueva.body.error.code).toBe('ANTICIPACION_INSUFICIENTE');
    });
    expect(await citas(c.idMascota)).toBe(1); // solo la original
    expect(await pagos(c.idMascota)).toBe(1);
  });

  it('otro cliente no puede reutilizar la reserva ajena: para él sigue valiendo la anticipación', async () => {
    const F = DIAS[3];
    await apartar(F);
    const intruso = await cliente();
    await aLas('11:00', F, async () => {
      const r = await checkout(intruso, F, '12:30');
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('ANTICIPACION_INSUFICIENTE');
    });
    expect(await citas(intruso.idMascota)).toBe(0);
    expect(await pagos(intruso.idMascota)).toBe(0);
  });

  it('una reserva vencida ya no se reutiliza: se libera y se vuelve a exigir la anticipación', async () => {
    const F = DIAS[4];
    const { c, pago, idCita } = await apartar(F);
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE id_pago = $1`, [pago.id_pago]);
    await aLas('11:00', F, async () => {
      const r = await checkout(c, F, '12:30');
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('ANTICIPACION_INSUFICIENTE');
    });
    const estado = (await query('SELECT estado FROM cita WHERE id_cita = $1', [idCita])).rows[0].estado;
    expect(estado).toBe('Cancelada'); // el horario volvió a quedar libre
  });

  it('cuando la hora de inicio ya pasó no hay reintento que valga (422) y no se crea nada nuevo', async () => {
    const F = DIAS[5];
    const { c } = await apartar(F);
    await aLas('12:45', F, async () => { // la visita era a las 12:30
      const r = await checkout(c, F, '12:30');
      expect(r.status).toBe(422);
    });
    expect(await citas(c.idMascota)).toBe(1);
    expect(await pagos(c.idMascota)).toBe(1);
  });

  it('carrera: si la reserva vence justo entre la comprobación y la transacción, NO se crea otra con menos de 2 horas', async () => {
    const F = DIAS[6];
    const { c, pago } = await apartar(F);
    // Se retiene el candado de reservas de este cliente (el mismo que toma la transacción del checkout): el reintento pasa la
    // comprobación previa (la reserva sigue vigente) y se queda esperando el candado. Mientras tanto la reserva vence.
    const retenedor = await pool.connect();
    await retenedor.query('BEGIN');
    await retenedor.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`reservas:${c.idUsuario}`]);
    let respuesta;
    try {
      await aLas('11:00', F, async () => {
        const enCurso = checkout(c, F, '12:30').then((r) => r);
        // Espera a que el reintento esté bloqueado esperando el candado (así se sabe que ya pasó la comprobación previa).
        let esperando = 0;
        for (let i = 0; i < 100 && esperando === 0; i += 1) {
          await new Promise((r) => setTimeout(r, 50));
          esperando = (await query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`)).rows[0].n;
        }
        expect(esperando, 'el reintento debía quedar esperando el candado').toBeGreaterThan(0);
        await retenedor.query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE id_pago = $1`, [pago.id_pago]);
        await retenedor.query('COMMIT');
        respuesta = await enCurso;
      });
    } finally {
      await retenedor.query('ROLLBACK').catch(() => {});
      retenedor.release();
    }
    expect(respuesta.status, JSON.stringify(respuesta.body)).toBe(422);
    expect(respuesta.body.error.code).toBe('ANTICIPACION_INSUFICIENTE');
    expect(await citas(c.idMascota)).toBe(1); // solo la original, ahora vencida: no nació una segunda
  });
});
