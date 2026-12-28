import { describe, it, expect, afterAll, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, agendar } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { procesarRecordatorios } from '../src/modules/notificaciones/notificaciones.service.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';
import { nombreFestivo } from '../src/utils/festivos.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const asuntos = (para) => enviadosEnPruebas.filter((m) => m.to === para).map((m) => m.subject);

// Seed: servicio 1 = Consulta (40 min, vet), 3 = Baño (60 min, estilista); personal 1 = vet, 2 = estilista.
let idVet2; // segundo veterinario, solo para estas pruebas
beforeAll(async () => {
  const r = await query(
    `INSERT INTO personal (numero_documento, nombres, apellidos, cargo, tarjeta_profesional, telefono, correo)
     VALUES ('1085999999','Vera','Segunda','Médico veterinario','MV-99999','3000000000','vera.p6@vetsur.co')
     RETURNING id_personal`);
  idVet2 = r.rows[0].id_personal;
});
afterAll(async () => {
  await query('DELETE FROM cita WHERE id_personal = $1', [idVet2]);
  await query('DELETE FROM personal WHERE id_personal = $1', [idVet2]);
  await closePool();
});
beforeEach(() => { enviadosEnPruebas.length = 0; });

let n = 0;
/** Día único (2090-2096): el profesional no puede solaparse entre escenarios. */
const dia = () => {
  let f;
  do { n += 1; f = `${2090 + Math.floor(n / 360)}-${String(1 + Math.floor((n % 360) / 28)).padStart(2, '0')}-${String(1 + (n % 28)).padStart(2, '0')}`; } while (nombreFestivo(f)); // sin festivos
  return f;
};

async function escenario({ fecha = dia(), hora = '10:00', servicio = 1, personal = 1 } = {}) {
  const { token, usuario } = await registrarCliente();
  const masc = await request(app).post('/api/v1/mascotas').set(auth(token))
    .send({ nombre: 'Rocky', especie: 'Canino', sexo: 'M' });
  const cita = await agendar(token, { id_mascota: masc.body.id_mascota, id_servicio: servicio, id_personal: personal, fecha, hora_inicio: hora });
  if (!cita.body.id_cita) throw new Error(JSON.stringify(cita.body));
  enviadosEnPruebas.length = 0;
  return { token, correo: usuario.correo, id: cita.body.id_cita, fecha, hora, idMascota: masc.body.id_mascota };
}
const mover = (token, id, body) => request(app).patch(`/api/v1/citas/${id}/reprogramar`).set(auth(token)).send(body);
const fila = async (id) => (await query(
  "SELECT estado, id_personal, to_char(fecha,'YYYY-MM-DD') AS fecha, to_char(hora_inicio,'HH24:MI') AS hora, to_char(hora_fin,'HH24:MI') AS fin, en_camino_desde, llegada_estimada FROM cita WHERE id_cita = $1", [id])).rows[0];

describe('PATCH /citas/:id/reprogramar', () => {
  it('el cliente reprograma su cita: conserva servicio/profesional y recalcula la hora de fin', async () => {
    const e = await escenario();
    const nuevo = dia();
    const r = await mover(e.token, e.id, { fecha: nuevo, hora: '14:30' });
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe('Programada');
    expect(r.body.id_personal).toBe(1);
    expect(await fila(e.id)).toMatchObject({ fecha: nuevo, hora: '14:30', fin: '15:10', id_personal: 1 });
  });

  it('una cita Confirmada vuelve a Programada y se limpian los campos de "en camino"', async () => {
    const e = await escenario();
    const admin = await loginAdmin();
    await request(app).patch(`/api/v1/citas/${e.id}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
    await query("UPDATE cita SET en_camino_desde = now(), llegada_estimada = now() WHERE id_cita = $1", [e.id]);
    const r = await mover(e.token, e.id, { fecha: dia(), hora: '09:00' });
    expect(r.status).toBe(200);
    const f = await fila(e.id);
    expect(f.estado).toBe('Programada');
    expect(f.en_camino_desde).toBeNull();
    expect(f.llegada_estimada).toBeNull();
  });

  it('rechaza un horario ocupado por otra cita (HORARIO_NO_DISPONIBLE) sin cambiar nada', async () => {
    // Con un solo estilista, su horario ocupado no tiene reemplazo.
    const a = await escenario({ servicio: 3, personal: 2, hora: '10:00' });
    const b = await escenario({ servicio: 3, personal: 2, fecha: dia(), hora: '08:00' });
    const r = await mover(b.token, b.id, { fecha: a.fecha, hora: '10:30' }); // solapa 10:00–11:00
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('HORARIO_NO_DISPONIBLE');
    expect(await fila(b.id)).toMatchObject({ fecha: b.fecha, hora: '08:00' });
  });

  it('reasigna al otro veterinario libre si el actual está ocupado en el nuevo horario', async () => {
    const a = await escenario({ hora: '10:00' });           // vet 1 ocupado 10:00–10:40
    const b = await escenario({ fecha: dia(), hora: '08:00' });
    const r = await mover(b.token, b.id, { fecha: a.fecha, hora: '10:00' });
    expect(r.status).toBe(200);
    expect(r.body.id_personal).toBe(idVet2);
    // Quien dejó la agenda recibe el aviso de horario liberado; el nuevo, el de cita reprogramada.
    expect(asuntos('carlos.vet@vetsur.co').some((s) => s.startsWith('Cita cancelada'))).toBe(true);
    expect(asuntos('vera.p6@vetsur.co')).toEqual([]); // sin cuenta de usuario: no recibe correo
  });

  it('rechaza fechas pasadas, horas fuera de jornada y el mismo horario', async () => {
    const e = await escenario({ hora: '10:00' });
    const pasada = await mover(e.token, e.id, { fecha: '2020-01-01', hora: '10:00' });
    expect(pasada.status).toBe(422);
    expect(pasada.body.error.code).toBe('FECHA_INVALIDA');
    for (const hora of ['07:30', '17:30', '10:15']) {
      const r = await mover(e.token, e.id, { fecha: dia(), hora });
      expect(r.body.error.code).toBe('HORARIO_FUERA_DE_JORNADA');
    }
    const igual = await mover(e.token, e.id, { fecha: e.fecha, hora: '10:00' });
    expect(igual.body.error.code).toBe('HORARIO_SIN_CAMBIOS');
    expect((await mover(e.token, e.id, { fecha: dia() })).status).toBe(400);
  });

  it('no reprograma citas Realizadas ni Canceladas (CITA_NO_REPROGRAMABLE)', async () => {
    const admin = await loginAdmin();
    const c = await escenario();
    await request(app).patch(`/api/v1/citas/${c.id}/estado`).set(auth(c.token)).send({ estado: 'Cancelada' });
    const rc = await mover(c.token, c.id, { fecha: dia(), hora: '09:00' });
    expect(rc.status).toBe(422);
    expect(rc.body.error.code).toBe('CITA_NO_REPROGRAMABLE');

    const re = await escenario();
    const conf = await request(app).patch(`/api/v1/citas/${re.id}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
    expect(conf.status).toBe(200);
    // «Realizada» solo se permite desde la hora de inicio (la cita del escenario es a las 10:00): con la fecha de HOY,
    // la prueba fallaba entre las 00:00 y las 10:00 de Colombia. Con la de AYER ya empezó a cualquier hora del día.
    const ayer = ahoraNegocio(new Date(Date.now() - 86400_000)).fecha;
    await query('UPDATE cita SET fecha = $1 WHERE id_cita = $2', [ayer, re.id]);
    const realizada = await request(app).patch(`/api/v1/citas/${re.id}/estado`).set(auth(admin)).send({ estado: 'Realizada' });
    expect(realizada.status).toBe(200); // antes no se revisaba: el error salía recién en el paso siguiente
    expect(realizada.body.estado).toBe('Realizada');
    const rr = await mover(re.token, re.id, { fecha: dia(), hora: '09:00' });
    expect(rr.status).toBe(422);
    expect(rr.body.error.code).toBe('CITA_NO_REPROGRAMABLE');
  });

  it('no reprograma si faltan menos de 2 horas (REPROGRAMACION_TARDIA)', async () => {
    const e = await escenario();
    const en1h = ahoraNegocio(new Date(Date.now() + 3600_000));
    const hh = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    await query("UPDATE cita SET fecha = $1, hora_inicio = $2, hora_fin = '23:59' WHERE id_cita = $3",
      [en1h.fecha, hh(Math.min(en1h.minutos, 23 * 60 + 58)), e.id]);
    const r = await mover(e.token, e.id, { fecha: dia(), hora: '09:00' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('REPROGRAMACION_TARDIA');
  });

  it('un cliente ajeno no puede reprogramar (404) y el rol Personal no tiene acceso (403)', async () => {
    const e = await escenario();
    const otro = await registrarCliente();
    const r = await mover(otro.token, e.id, { fecha: dia(), hora: '09:00' });
    expect(r.status).toBe(404);
    const tp = (await request(app).post('/api/v1/auth/login')
      .send({ correo: 'carlos.vet@vetsur.co', contrasena: 'Personal123*' })).body.token;
    expect((await mover(tp, e.id, { fecha: dia(), hora: '09:00' })).status).toBe(403);
    expect(await fila(e.id)).toMatchObject({ fecha: e.fecha, hora: '10:00' });
  });

  it('dos peticiones simultáneas por el mismo horario: solo una gana', async () => {
    const a = await escenario({ servicio: 3, personal: 2, hora: '08:00' });
    const b = await escenario({ servicio: 3, personal: 2, fecha: dia(), hora: '08:00' });
    const destino = dia();
    const [ra, rb] = await Promise.all([
      mover(a.token, a.id, { fecha: destino, hora: '11:00' }),
      mover(b.token, b.id, { fecha: destino, hora: '11:30' }),
    ]);
    expect([ra.status, rb.status].sort()).toEqual([200, 422]);
  });
});

describe('GET /citas/disponibilidad?excluir_cita', () => {
  it('la cita que se mueve no ocupa su propio tramo', async () => {
    const e = await escenario({ servicio: 3, personal: 2, hora: '10:00' });
    const consulta = (extra = '') => request(app).get(`/api/v1/citas/disponibilidad?id_servicio=3&fecha=${e.fecha}${extra}`).set(auth(e.token));
    const libre = (r, h) => r.body.horarios.find((x) => x.hora_inicio === h).disponible;
    expect(libre(await consulta(), '10:30')).toBe(false);
    expect(libre(await consulta(`&excluir_cita=${e.id}`), '10:30')).toBe(true);
  });
});

describe('Reprogramar: avisos y deduplicación', () => {
  it('el administrador reprograma: avisa al cliente y al profesional', async () => {
    const e = await escenario();
    const admin = await loginAdmin();
    const r = await mover(admin, e.id, { fecha: dia(), hora: '15:00' });
    expect(r.status).toBe(200);
    expect(asuntos(e.correo).some((s) => s.startsWith('Cita reprogramada'))).toBe(true);
    expect(asuntos('carlos.vet@vetsur.co').some((s) => s.startsWith('Cita reprogramada'))).toBe(true);
  });

  it('el cliente reprograma: no se avisa a sí mismo, sí al profesional', async () => {
    const e = await escenario();
    await mover(e.token, e.id, { fecha: dia(), hora: '15:00' });
    expect(asuntos(e.correo)).toEqual([]);
    expect(asuntos('carlos.vet@vetsur.co').some((s) => s.startsWith('Cita reprogramada'))).toBe(true);
  });

  it('el cambio del administrador llega al cliente aunque haya desactivado los recordatorios de cita', async () => {
    const e = await escenario();
    await request(app).patch('/api/v1/perfil/preferencias').set(auth(e.token)).send({ correo_recordatorio_cita: false });
    await mover(await loginAdmin(), e.id, { fecha: dia(), hora: '15:00' });
    expect(asuntos(e.correo).some((s) => s.startsWith('Cita reprogramada'))).toBe(true);
  });

  it('los recordatorios de la fecha nueva se envían de nuevo y los de la anterior no', async () => {
    const e = await escenario();
    await query("UPDATE cita SET fecha_creacion = now() - interval '10 years' WHERE id_cita = $1", [e.id]);
    const bogota = (f, h) => new Date(`${f}T${h}:00-05:00`);
    // Recordatorio 24 h de la fecha original.
    await procesarRecordatorios({ ahora: new Date(bogota(e.fecha, '10:00').getTime() - 12 * 3600_000) });
    expect(asuntos(e.correo).filter((s) => s.startsWith('Recordatorio'))).toHaveLength(1);
    const antes = (await query("SELECT count(*)::int AS n FROM notificacion_enviada WHERE id_entidad = $1 AND tipo LIKE 'cita_recordatorio%'", [e.id])).rows[0].n;
    expect(antes).toBe(1);

    const nuevo = dia();
    await mover(e.token, e.id, { fecha: nuevo, hora: '09:00' });
    const tras = (await query("SELECT count(*)::int AS n FROM notificacion_enviada WHERE id_entidad = $1 AND tipo LIKE 'cita_recordatorio%'", [e.id])).rows[0].n;
    expect(tras).toBe(0); // filas de la reserva anterior fuera

    enviadosEnPruebas.length = 0;
    // A 12 h de la fecha vieja ya no hay recordatorio (la cita se movió)...
    await procesarRecordatorios({ ahora: new Date(bogota(e.fecha, '10:00').getTime() - 12 * 3600_000) });
    expect(asuntos(e.correo)).toEqual([]);
    // ...y a 12 h de la nueva sí, una sola vez.
    const ahora = new Date(bogota(nuevo, '09:00').getTime() - 12 * 3600_000);
    await procesarRecordatorios({ ahora });
    await procesarRecordatorios({ ahora });
    expect(asuntos(e.correo).filter((s) => s.startsWith('Recordatorio'))).toHaveLength(1);
  });
});
