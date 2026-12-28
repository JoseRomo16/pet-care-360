import { describe, it, expect, afterAll, beforeAll, afterEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, agendar, congelarAhora, conSesionesLargas, diaAtendible } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { nombreFestivo } from '../src/utils/festivos.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';
import { procesarRecordatorios } from '../src/modules/notificaciones/notificaciones.service.js';

// Anticipación mínima de 2 horas (informe QA §6.1 y P3-5). TODAS estas pruebas congelan el reloj en un día del calendario del
// negocio y en la hora indicada, así que pasan a cualquier hora a la que corra la suite, incluida la franja de 19:00 a 24:00
// de Colombia (cuando en UTC ya es el día siguiente). Los usuarios se crean con el reloj real; el JWT dura 60 días para que
// congelarlo en un día futuro no venza las sesiones.
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// Días propios (a unos 450 días de hoy, ya en 2028 o después: otros archivos reservan en fechas fijas de 2027; atendibles y todos distintos): cada caso usa el suyo para no chocar por traslado con otro
// ni con los de los demás archivos de pruebas, que comparten la misma base. Como el reloj se congela en esos días, las sesiones
// duran más que esa distancia (conSesionesLargas).
const DIAS = [];
for (let d = 450; DIAS.length < 24; d += 1) { const f = diaAtendible(d); if (!DIAS.includes(f)) DIAS.push(f); }
// Un día atendible cuyo día siguiente también lo es (para probar la anticipación a través de la medianoche). Se toma del final
// de la lista: los casos de arriba usan los primeros días y no pueden pisar los suyos.
const VISPERA = DIAS.slice(14).find((d) => DIAS.includes(sumarDias(d, 1)) && !nombreFestivo(sumarDias(d, 1)));

let restaurarJwt;
let admin;
beforeAll(async () => { restaurarJwt = await conSesionesLargas(600); admin = await loginAdmin(); });
afterAll(async () => { restaurarJwt?.(); await closePool(); });
afterEach(() => { env.citaAntelacionMin = 120; });

async function cliente() {
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Prisa', especie: 'Canino', sexo: 'M' });
  expect(m.status, JSON.stringify(m.body)).toBe(201);
  return { token, idMascota: m.body.id_mascota };
}
const cuenta = async (idMascota) => (await query('SELECT count(*)::int AS n FROM cita WHERE id_mascota = $1', [idMascota])).rows[0].n;
const pagos = async (idMascota) => (await query(
  'SELECT count(*)::int AS n FROM pago p JOIN cita c ON c.id_cita = p.id_cita WHERE c.id_mascota = $1', [idMascota])).rows[0].n;
const cita = (c, fecha, hora, extra = {}) => agendar(c.token, { id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, fecha, hora_inicio: hora, ...extra });
const checkout = (c, fecha, hora) => request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token))
  .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', fecha, hora_inicio: hora });
const libres = (r) => r.body.horarios.filter((h) => h.disponible).map((h) => h.hora_inicio);

/** Ejecuta `fn` con el reloj congelado en `hhmm` del día `fecha` y lo restaura siempre. */
async function aLas(hhmm, fecha, fn) {
  const restaurar = await congelarAhora(hhmm, fecha);
  try { return await fn(); } finally { restaurar(); }
}

describe('Horarios que se ofrecen (GET /citas/disponibilidad)', () => {
  // Vacunación: 20 minutos, así que el último inicio posible es 17:30.
  it.each([
    ['00:10', '08:00'], ['05:59', '08:00'], ['06:00', '08:00'], ['06:01', '08:30'], ['08:00', '10:00'],
    ['13:30', '15:30'], ['13:36', '16:00'], ['15:30', '17:30'],
  ])('a las %s el primer horario de hoy es a las %s', async (ahora, primero) => {
    const F = DIAS[0];
    const c = await cliente();
    await aLas(ahora, F, async () => {
      const r = await request(app).get('/api/v1/citas/disponibilidad').set(auth(c.token)).query({ id_servicio: 2, fecha: F });
      expect(r.status).toBe(200);
      expect(libres(r)[0]).toBe(primero);
      // Nada anterior se ofrece (ni siquiera tachado): las horas que ya no se pueden reservar no aparecen.
      expect(r.body.horarios.every((h) => h.hora_inicio >= primero)).toBe(true);
    });
  });

  it.each(['15:31', '17:30', '19:00', '21:15', '23:59'])('a las %s ya no quedan horarios hoy y mañana se ofrece desde las 08:00', async (ahora) => {
    const F = VISPERA;
    const c = await cliente();
    await aLas(ahora, F, async () => {
      const hoy = await request(app).get('/api/v1/citas/disponibilidad').set(auth(c.token)).query({ id_servicio: 2, fecha: F });
      expect(hoy.status).toBe(200);
      expect(libres(hoy)).toEqual([]);
      expect(hoy.body.motivo_sin_horarios).toMatch(/^Hoy ya no hay horarios/);
      const manana = await request(app).get('/api/v1/citas/disponibilidad').set(auth(c.token)).query({ id_servicio: 2, fecha: sumarDias(F, 1) });
      expect(libres(manana)[0]).toBe('08:00');
    });
  });

  it('el administrador sí ve los cupos con menos de 2 horas (urgencias), pero no los que ya pasaron', async () => {
    const F = DIAS[1];
    await aLas('13:36', F, async () => {
      const r = await request(app).get('/api/v1/citas/disponibilidad').set(auth(admin)).query({ id_servicio: 2, fecha: F });
      expect(libres(r)[0]).toBe('14:00');
    });
  });
});

describe('Agendar con plan (POST /citas)', () => {
  it('a la 1:36 p. m. no se puede a las 3:30 (422, sin cita y sin gastar el plan) pero sí a las 4:00', async () => {
    const F = DIAS[2];
    const c = await cliente();
    await aLas('13:36', F, async () => {
      const tarde = await cita(c, F, '15:30');
      expect(tarde.status).toBe(422);
      expect(tarde.body.error.code).toBe('ANTICIPACION_INSUFICIENTE');
      expect(tarde.body.error.message).toMatch(/2 horas/);
      expect(await cuenta(c.idMascota)).toBe(0);
      expect((await cita(c, F, '16:00')).status).toBe(201);
    });
  });

  it('a la 1:30 p. m. en punto, las 3:30 p. m. (justo 2 horas) sí se acepta', async () => {
    const F = DIAS[3];
    const c = await cliente();
    await aLas('13:30', F, async () => {
      expect((await cita(c, F, '15:00')).status).toBe(422);
      expect((await cita(c, F, '15:30')).status).toBe(201);
    });
  });

  it('el administrador se salta solo las 2 horas: urgencia a las 2:00 p. m. con el reloj en 1:36, pero no una hora que ya pasó', async () => {
    const F = DIAS[4];
    const c = await cliente();
    await aLas('13:36', F, async () => {
      const urgente = await request(app).post('/api/v1/citas').set(auth(admin))
        .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, fecha: F, hora_inicio: '14:00' });
      expect(urgente.status).toBe(201);
      const pasada = await request(app).post('/api/v1/citas').set(auth(admin))
        .send({ id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, fecha: F, hora_inicio: '13:00' });
      expect(pasada.status).toBe(422);
      expect(pasada.body.error.code).toBe('FECHA_INVALIDA');
    });
  });

  it('cruzando la medianoche: con 10 horas de anticipación, a las 23:00 se puede a las 09:00 de mañana pero no a las 08:00', async () => {
    env.citaAntelacionMin = 600;
    const c = await cliente();
    await aLas('23:00', VISPERA, async () => {
      const manana = sumarDias(VISPERA, 1);
      const no = await cita(c, manana, '08:00');
      expect(no.status).toBe(422);
      expect(no.body.error.code).toBe('ANTICIPACION_INSUFICIENTE');
      expect((await cita(c, manana, '09:00')).status).toBe(201);
    });
  });

  it('con la franja nocturna (19:00 a 24:00) mañana temprano siempre se puede', async () => {
    const c = await cliente();
    const F = VISPERA;
    for (const ahora of ['19:00', '21:15', '23:59']) {
      await aLas(ahora, F, async () => {
        const manana = sumarDias(F, 1);
        // Una visita distinta en cada pasada (con 2 horas de margen entre ellas y lejos de la de las 09:00 de la prueba anterior):
        // solo importa que no la rechace la anticipación.
        const r = await cita(c, manana, ahora === '19:00' ? '12:00' : ahora === '21:15' ? '14:00' : '16:00');
        expect(r.status, JSON.stringify(r.body)).toBe(201);
      });
    }
  });
});

describe('Pagar una atención (POST /pagos/checkout-cita)', () => {
  it('con menos de 2 horas → 422 y NO se crea cita ni pago; con 2 horas justas sí', async () => {
    const F = DIAS[5];
    const c = await cliente();
    await aLas('13:36', F, async () => {
      const r = await checkout(c, F, '15:30');
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('ANTICIPACION_INSUFICIENTE');
      expect(await cuenta(c.idMascota)).toBe(0);
      expect(await pagos(c.idMascota)).toBe(0);
    });
    await aLas('13:30', F, async () => {
      const ok = await checkout(c, F, '15:30');
      expect(ok.status).toBe(201);
      expect(ok.body.cita.estado).toBe('Pendiente de pago');
      expect(await pagos(c.idMascota)).toBe(1);
    });
  });
});

describe('Reprogramar', () => {
  it('el NUEVO horario también necesita 2 horas; el administrador se las salta; el cliente abre en el día de la cita', async () => {
    const F = DIAS[6];
    const lejos = DIAS[9];
    const c = await cliente();
    const original = await cita(c, lejos, '10:00'); // con el reloj real: 4+ días adelante
    expect(original.status, JSON.stringify(original.body)).toBe(201);
    const id = original.body.id_cita;
    const mover = (token, fecha, hora) => request(app).patch(`/api/v1/citas/${id}/reprogramar`).set(auth(token)).send({ fecha, hora });
    await aLas('13:36', F, async () => {
      const corto = await mover(c.token, F, '15:30');
      expect(corto.status).toBe(422);
      expect(corto.body.error.code).toBe('ANTICIPACION_INSUFICIENTE');
      const ok = await mover(c.token, F, '16:00');
      expect(ok.status).toBe(200);
      expect(String(ok.body.fecha).slice(0, 10)).toBe(F);
      const urgente = await mover(admin, F, '14:00');
      expect(urgente.status).toBe(200);
    });
  });
});

describe('Lo que NO exige anticipación', () => {
  it('comprar un plan (no tiene horario): se puede a cualquier hora, incluida la franja nocturna', async () => {
    const c = await cliente();
    for (const ahora of ['00:05', '13:36', '19:00', '23:59']) {
      await aLas(ahora, DIAS[10], async () => {
        const r = await request(app).post('/api/v1/pagos/checkout').set(auth(c.token))
          .send({ id_mascota: c.idMascota, id_plan: ahora === '00:05' ? 1 : 2, medio_pago: 'Tarjeta' });
        expect([201, 409]).toContain(r.status); // 409 = ya hay un plan en curso de la ronda anterior; nunca 422
      });
    }
  });

  it('un pago aprobado tarde aplica la cita aunque falten menos de 2 horas (solo cuenta que el horario siga libre)', async () => {
    const F = DIAS[11];
    const c = await cliente();
    const r = await checkout(c, F, '10:00'); // con el reloj real: hay de sobra
    expect(r.status).toBe(201);
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r.body.pago.referencia]);
    await procesarRecordatorios({});
    expect((await query('SELECT estado FROM cita WHERE id_cita = $1', [r.body.cita.id_cita])).rows[0].estado).toBe('Cancelada');
    await aLas('09:00', F, async () => { // una hora antes de la visita: menos de 2 horas
      const resultado = await aplicarResultado({ referencia: r.body.pago.referencia, estado: 'Aprobado', estado_pasarela: 'APPROVED',
        id_transaccion: 'tx-tarde-anticipacion', monto_centavos: 6000000, moneda: 'COP', checksum: 'tarde-anticipacion' }, 'simulada');
      expect(resultado).toBe('aplicado');
    });
    expect((await query('SELECT estado FROM cita WHERE id_cita = $1', [r.body.cita.id_cita])).rows[0].estado).toBe('Programada');
  });
});
