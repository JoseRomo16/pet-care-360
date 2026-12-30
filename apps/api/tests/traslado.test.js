import { describe, it, expect, afterAll, beforeAll, afterEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, agendar, congelarAhora, diaAtendible } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';
import { procesarRecordatorios } from '../src/modules/notificaciones/notificaciones.service.js';

// Traslado de 30 minutos entre visitas del MISMO profesional (informe QA §6.4): entre el fin de una y el inicio de la siguiente
// (en los dos sentidos); no se suma a la duración que ve el cliente ni se exige después de la última visita del día.
// El reloj va congelado en la franja nocturna (21:30 de Colombia, cuando en UTC ya es mañana) y las reservas son a varios días
// vista, así que nada depende de la hora a la que corra la suite. Seed: servicio 1 = consulta (40 min), 2 = vacunación (20),
// 3 = baño (60, estilista), 4 = desparasitación (20); personal 1 = Carlos (veterinario) y 2 = Diana (estilista).
const auth = (t) => ({ Authorization: `Bearer ${t}` });

// Días propios y distintos, a unos 520 días de hoy, ya en 2028 o después (otros archivos reservan en fechas fijas de 2027; se calculan antes de congelar el reloj): no chocan con las reservas de los
// demás archivos de pruebas, que comparten la misma base.
const DIAS = [];
for (let d = 520; DIAS.length < 30; d += 1) { const f = diaAtendible(d); if (!DIAS.includes(f)) DIAS.push(f); }
let siguiente = 0;
const dia = () => DIAS[siguiente++];

let restaurar;
let admin;
let base; // cliente con una mascota: el administrador le agenda todo
let apartados = []; // profesionales de otros archivos de pruebas, apartados mientras corre este para que solo haya Carlos y Diana
beforeAll(async () => {
  // La base se comparte entre archivos: otras pruebas dejan profesionales «Disponible» que tomarían los horarios que aquí deben
  // quedar ocupados por el traslado. Se apartan y se devuelven al terminar.
  apartados = (await query(`UPDATE personal SET estado = 'Inactivo' WHERE estado = 'Disponible' AND id_personal NOT IN (1, 2) RETURNING id_personal`))
    .rows.map((f) => f.id_personal);
  restaurar = await congelarAhora('21:30');
  admin = await loginAdmin();
  const { token } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Ruta', especie: 'Canino', sexo: 'M' });
  expect(m.status, JSON.stringify(m.body)).toBe(201);
  base = { token, idMascota: m.body.id_mascota };
});
afterAll(async () => {
  restaurar?.();
  if (apartados.length) await query(`UPDATE personal SET estado = 'Disponible' WHERE id_personal = ANY($1::int[])`, [apartados]);
  await closePool();
});
afterEach(() => { env.citaTrasladoMin = 30; });

const reservar = (fecha, hora, { servicio = 1, personal = 1, quien = admin } = {}) => request(app).post('/api/v1/citas').set(auth(quien))
  .send({ id_mascota: base.idMascota, id_servicio: servicio, id_personal: personal, fecha, hora_inicio: hora });
const disponibilidad = async (servicio, fecha) => (await request(app).get('/api/v1/citas/disponibilidad').set(auth(base.token))
  .query({ id_servicio: servicio, fecha })).body.horarios;
const libres = (hs) => hs.filter((h) => h.disponible).map((h) => h.hora_inicio);
const hh = (v) => String(v).slice(0, 5);

describe('Primer horario libre después de una visita (la tabla del informe)', () => {
  it.each([
    // [nombre, servicio, profesional, duración, fin de la visita, primer libre después, libres antes de las 9:00, ocupados antes]
    ['vacunación (20 min)', 2, 1, '09:20', '10:00', ['08:00'], ['08:30']],
    ['consulta (40 min)', 1, 1, '09:40', '10:30', [], ['08:00', '08:30']],
    ['baño (60 min)', 3, 2, '10:00', '10:30', [], ['08:00']],
  ])('visita de 9:00: %s', async (_n, servicio, personal, fin, primero, antesLibres, antesOcupados) => {
    const fecha = dia();
    const r = await reservar(fecha, '09:00', { servicio, personal });
    expect(r.status).toBe(201);
    expect(hh(r.body.hora_fin)).toBe(fin); // el traslado no se suma a la duración
    const hs = await disponibilidad(servicio, fecha);
    const despues = hs.filter((h) => h.hora_inicio > '09:00');
    expect(libres(despues)[0]).toBe(primero);
    // Todo lo que queda entre el fin de la visita y el primer horario libre aparece tachado, no desaparece.
    expect(despues.filter((h) => h.hora_inicio < primero).every((h) => !h.disponible)).toBe(true);
    const antes = hs.filter((h) => h.hora_inicio < '09:00');
    expect(libres(antes)).toEqual(antesLibres);
    for (const h of antesOcupados) expect(hs.find((x) => x.hora_inicio === h)?.disponible).toBe(false);
  });
});

describe('En los dos sentidos', () => {
  it('con una consulta de 10:00 a 10:40: se ofrece 8:30 y 11:30, y no lo que quede a menos de 30 min', async () => {
    const fecha = dia();
    expect((await reservar(fecha, '10:00')).status).toBe(201);
    const hs = await disponibilidad(1, fecha);
    const estado = (h) => hs.find((x) => x.hora_inicio === h).disponible;
    expect(['08:00', '08:30', '11:30', '12:00'].map(estado)).toEqual([true, true, true, true]);
    expect(['09:00', '09:30', '10:00', '10:30', '11:00'].map(estado)).toEqual([false, false, false, false, false]);
  });

  it('el POST también lo rechaza (CITA_SOLAPADA), para el administrador y para el cliente con plan; con 30 min justos sí', async () => {
    const fecha = dia();
    expect((await reservar(fecha, '10:00')).status).toBe(201);
    for (const hora of ['09:00', '11:00']) {
      const adm = await reservar(fecha, hora);
      expect(adm.status).toBe(422);
      expect(adm.body.error.code).toBe('CITA_SOLAPADA');
      const cli = await agendar(base.token, { id_mascota: base.idMascota, id_servicio: 1, id_personal: 1, fecha, hora_inicio: hora });
      expect(cli.status).toBe(422);
      expect(cli.body.error.code).toBe('CITA_SOLAPADA');
    }
    expect((await reservar(fecha, '08:30')).status).toBe(201); // termina 9:10; faltan 50 min
    expect((await reservar(fecha, '11:30')).status).toBe(201); // la anterior termina 10:40 → 50 min
  });

  it('al pagar una atención no se retiene un horario que viola el traslado (y no se crea ni cita ni pago)', async () => {
    const fecha = dia();
    expect((await reservar(fecha, '10:00')).status).toBe(201);
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Paga', especie: 'Canino', sexo: 'M' });
    const r = await request(app).post('/api/v1/pagos/checkout-cita').set(auth(token))
      .send({ id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', fecha, hora_inicio: '11:00' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CITA_SOLAPADA');
    expect((await query('SELECT count(*)::int AS n FROM cita WHERE id_mascota = $1', [m.body.id_mascota])).rows[0].n).toBe(0);
  });

  it('al reprogramar, el nuevo horario también respeta el traslado', async () => {
    const fecha = dia();
    expect((await reservar(fecha, '09:00')).status).toBe(201);
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Mueve', especie: 'Canino', sexo: 'M' });
    const mia = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, fecha, hora_inicio: '14:00' });
    expect(mia.status).toBe(201);
    const mover = (hora) => request(app).patch(`/api/v1/citas/${mia.body.id_cita}/reprogramar`).set(auth(token)).send({ fecha, hora });
    const choca = await mover('10:00'); // la de las 9:00 termina 9:40: faltan 20 min
    expect(choca.status).toBe(422);
    expect(choca.body.error.code).toBe('HORARIO_NO_DISPONIBLE');
    expect((await mover('10:30')).status).toBe(200);
  });
});

describe('Qué ocupa y qué no', () => {
  it('las canceladas y las «No atendida» no ocupan: su horario y el traslado se liberan', async () => {
    for (const estado of ['Cancelada', 'No atendida']) {
      const fecha = dia();
      const r = await reservar(fecha, '10:00');
      expect(r.status).toBe(201);
      expect((await reservar(fecha, '09:00')).status).toBe(422);
      await query('UPDATE cita SET estado = $1 WHERE id_cita = $2', [estado, r.body.id_cita]);
      expect((await reservar(fecha, '09:00')).status).toBe(201);
    }
  });

  it('las citas que ya existían no se mueven, pero cuentan al calcular los horarios nuevos', async () => {
    const fecha = dia();
    // Antes de la regla se podía dejar 20 min entre dos visitas: se insertan como estaban.
    await query(
      `INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin, direccion_atencion, estado)
       VALUES ($1, 1, 1, $2, '09:00', '09:40', 'Calle 1', 'Programada'), ($1, 1, 1, $2, '10:00', '10:40', 'Calle 1', 'Programada')`,
      [base.idMascota, fecha]);
    const hs = await disponibilidad(1, fecha);
    expect(libres(hs.filter((h) => h.hora_inicio >= '08:00' && h.hora_inicio <= '11:00'))).toEqual([]);
    expect(libres(hs)[0]).toBe('11:30');
    const filas = (await query(`SELECT hora_inicio, hora_fin FROM cita WHERE fecha = $1 ORDER BY hora_inicio`, [fecha])).rows;
    expect(filas.map((f) => [hh(f.hora_inicio), hh(f.hora_fin)])).toEqual([['09:00', '09:40'], ['10:00', '10:40']]);
  });

  it('después de la última visita del día no se exige traslado: un baño de 17:00 a 18:00 cabe', async () => {
    const fecha = dia();
    expect((await reservar(fecha, '15:30', { servicio: 3, personal: 2 })).status).toBe(201); // 15:30–16:30
    const ultima = await reservar(fecha, '17:00', { servicio: 3, personal: 2 }); // 30 min después; termina a las 18:00
    expect(ultima.status).toBe(201);
    expect(hh(ultima.body.hora_fin)).toBe('18:00');
  });

  it('otro profesional libre puede tomar el horario que el primero no puede dar', async () => {
    const fecha = dia();
    expect((await reservar(fecha, '09:00')).status).toBe(201);
    expect(libres(await disponibilidad(1, fecha))).not.toContain('09:30');
    const doc = `${Math.floor(performance.timeOrigin + performance.now())}`.slice(-9); // reloj real: Date.now() está congelado
    const creado = await request(app).post('/api/v1/personal').set(auth(admin)).send({
      numero_documento: doc, nombres: 'Valeria', apellidos: 'Refuerzo', cargo: 'Médico veterinario', tarjeta_profesional: 'MV-77777',
      telefono: '3001112233', correo: `refuerzo_${doc}@demo.co` });
    expect(creado.status).toBe(201);
    try {
      const hs = await disponibilidad(1, fecha);
      const nueve30 = hs.find((h) => h.hora_inicio === '09:30');
      expect(nueve30.disponible).toBe(true);
      expect(nueve30.id_personal).toBe(creado.body.id_personal);
    } finally {
      await request(app).patch(`/api/v1/personal/${creado.body.id_personal}`).set(auth(admin)).send({ estado: 'Inactivo' });
    }
  });

  it('con CITA_TRASLADO_MIN=0 vuelve a valer solo no solaparse', async () => {
    env.citaTrasladoMin = 0;
    const fecha = dia();
    expect((await reservar(fecha, '09:00', { servicio: 3, personal: 2 })).status).toBe(201); // 9:00–10:00
    expect((await reservar(fecha, '10:00', { servicio: 3, personal: 2 })).status).toBe(201);
    env.citaTrasladoMin = 30;
    expect((await reservar(fecha, '11:00', { servicio: 3, personal: 2 })).status).toBe(422); // 11:00 deja 0 min tras las 10:00–11:00
  });
});

describe('Dos reservas a la vez', () => {
  it('nunca dejan menos de 30 minutos entre dos visitas del mismo profesional', async () => {
    const fecha = dia();
    const [a, b] = await Promise.all([reservar(fecha, '10:00'), reservar(fecha, '11:00')]); // 10:00–10:40 y 11:00–11:40: 20 min
    expect([a.status, b.status].sort()).toEqual([201, 422]);
    const filas = (await query(`SELECT hora_inicio, hora_fin FROM cita WHERE fecha = $1 AND id_personal = 1 AND estado NOT IN ('Cancelada', 'No atendida')
                                ORDER BY hora_inicio`, [fecha])).rows;
    expect(filas).toHaveLength(1);
  });
});

describe('Pago aprobado tarde (aplicarACita): cuenta el traslado, no la anticipación', () => {
  const tarde = (ref, cs) => aplicarResultado({ referencia: ref, estado: 'Aprobado', estado_pasarela: 'APPROVED', id_transaccion: `tx-${cs}`,
    monto_centavos: 6000000, moneda: 'COP', checksum: cs }, 'simulada');
  async function reservaVencida(fecha, hora) {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Tarde', especie: 'Canino', sexo: 'M' });
    const r = await request(app).post('/api/v1/pagos/checkout-cita').set(auth(token))
      .send({ id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', fecha, hora_inicio: hora });
    expect(r.status).toBe(201);
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r.body.pago.referencia]);
    await procesarRecordatorios({});
    expect((await query('SELECT estado FROM cita WHERE id_cita = $1', [r.body.cita.id_cita])).rows[0].estado).toBe('Cancelada');
    return r.body;
  }

  it('si otra visita quedó a menos de 30 min, no se reinstala y se mantiene la devolución', async () => {
    const fecha = dia();
    const r = await reservaVencida(fecha, '10:00'); // 10:00–10:40
    expect((await reservar(fecha, '11:00')).status).toBe(201); // el hueco quedó libre: ahora hay otra a 20 min
    expect(await tarde(r.pago.referencia, 'traslado-1')).toBe('aplicado');
    const c = (await query('SELECT estado, motivo_cancelacion FROM cita WHERE id_cita = $1', [r.cita.id_cita])).rows[0];
    expect(c.estado).toBe('Cancelada');
    expect(c.motivo_cancelacion).toMatch(/devolución pendiente/);
    expect((await query('SELECT count(*)::int AS n FROM devolucion WHERE id_cita = $1', [r.cita.id_cita])).rows[0].n).toBe(1);
  });

  it('con 30 min o más de margen se reinstala', async () => {
    const fecha = dia();
    const r = await reservaVencida(fecha, '10:00');
    expect((await reservar(fecha, '11:30')).status).toBe(201);
    expect(await tarde(r.pago.referencia, 'traslado-2')).toBe('aplicado');
    expect((await query('SELECT estado FROM cita WHERE id_cita = $1', [r.cita.id_cita])).rows[0].estado).toBe('Programada');
  });
});
