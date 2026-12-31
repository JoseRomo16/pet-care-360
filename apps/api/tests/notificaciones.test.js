import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginPersonal, loginAdmin, llegaElDiaDe, agendar } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { procesarRecordatorios } from '../src/modules/notificaciones/notificaciones.service.js';
import { env } from '../src/config/env.js';
import { nombreFestivo } from '../src/utils/festivos.js';
import { fechaLarga } from '../src/mail/plantillas-notificaciones.js';

afterAll(closePool);
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const asuntos = (para) => enviadosEnPruebas.filter((m) => m.to === para).map((m) => m.subject);

/** Cliente con mascota y cita (servicio 1, personal 1) a una fecha/hora de Bogotá. */
let dia = 0;
/** Fecha única por escenario (el profesional no puede solaparse). */
const diaUnico = () => {
  let f;
  do { dia += 1; f = `2098-${String(1 + Math.floor(dia / 28)).padStart(2, '0')}-${String(1 + (dia % 28)).padStart(2, '0')}`; } while (nombreFestivo(f)); // sin festivos
  return f;
};

async function escenario({ fecha = diaUnico(), hora = '10:00', personal = 1 } = {}) {
  const { token, usuario } = await registrarCliente();
  const masc = await request(app).post('/api/v1/mascotas').set(auth(token))
    .send({ nombre: 'Rocky', especie: 'Canino', sexo: 'M' });
  enviadosEnPruebas.length = 0; // fuera los correos de activación
  const cita = await agendar(token, { id_mascota: masc.body.id_mascota, id_servicio: 1, id_personal: personal, fecha, hora_inicio: hora });
  if (!cita.body.id_cita) throw new Error('cita no creada: ' + JSON.stringify(cita.body) + JSON.stringify(masc.body));
  return { token, correo: usuario.correo, idMascota: masc.body.id_mascota, cita: cita.body };
}
/** Instante UTC de una hora de Bogotá (UTC-5, sin horario de verano). */
const bogota = (fecha, hhmm) => new Date(`${fecha}T${hhmm}:00-05:00`);
const horas = (d, h) => new Date(d.getTime() + h * 3600_000);
/** Hace "vieja" la cita para que cuente como creada antes de las ventanas. */
const envejecer = (id) => query("UPDATE cita SET fecha_creacion = now() - interval '10 years' WHERE id_cita = $1", [id]);

beforeEach(() => { enviadosEnPruebas.length = 0; });

describe('Avisos inmediatos', () => {
  it('confirma la cita al cliente y avisa al profesional (si su preferencia lo permite)', async () => {
    const { correo, cita } = await escenario();
    expect(cita.id_cita).toBeTruthy();
    expect(asuntos(correo).some((a) => a.startsWith('Cita programada'))).toBe(true);
    const m = enviadosEnPruebas.find((x) => x.to === correo);
    expect(m.html).toContain('/cliente/perfil');
    expect(m.text).toContain('Gestionar mis preferencias');
    // El seed de Personal tiene cuenta (carlos.vet@vetsur.co): recibe la asignación.
    expect(asuntos('carlos.vet@vetsur.co').some((a) => a.startsWith('Nueva cita asignada'))).toBe(true);
  });

  it('respeta la preferencia: sin recordatorio_cita no hay correos de cita', async () => {
    const { token, correo } = await registrarCliente();
    await request(app).patch('/api/v1/perfil/preferencias').set(auth(token)).send({ correo_recordatorio_cita: false });
    const masc = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Luna', especie: 'Felino', sexo: 'H' });
    await agendar(token, { id_mascota: masc.body.id_mascota, id_servicio: 1, id_personal: 1, fecha: '2099-01-11', hora_inicio: '11:00' });
    expect(asuntos(correo)).toEqual([]);
  });

  it('"en camino" avisa una sola vez por cita, con el nombre y la llegada estimada', async () => {
    const { correo, cita } = await escenario();
    const tp = await loginPersonal();
    const admin = await loginAdmin();
    await request(app).patch(`/api/v1/citas/${cita.id_cita}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
    await llegaElDiaDe(cita.id_cita);
    enviadosEnPruebas.length = 0;
    const a = await request(app).post(`/api/v1/citas/${cita.id_cita}/en-camino`).set(auth(tp)).send({ minutos: 20 });
    expect(a.status).toBe(200);
    const en = enviadosEnPruebas.filter((m) => m.to === correo);
    expect(en).toHaveLength(1);
    expect(en[0].subject).toMatch(/va en camino/);
    expect(en[0].text).toMatch(/Llegada estimada: \d/);
    await request(app).post(`/api/v1/citas/${cita.id_cita}/en-camino`).set(auth(tp)).send({ minutos: 10 });
    expect(enviadosEnPruebas.filter((m) => m.to === correo)).toHaveLength(1);
  });

  it('la cancelación avisa a la otra parte y no a quien cancela', async () => {
    const e = await escenario({ fecha: '2099-01-14' });
    enviadosEnPruebas.length = 0;
    await request(app).patch(`/api/v1/citas/${e.cita.id_cita}/estado`).set(auth(e.token)).send({ estado: 'Cancelada' });
    expect(asuntos(e.correo)).toEqual([]);
    expect(asuntos('carlos.vet@vetsur.co').some((a) => a.startsWith('Cita cancelada'))).toBe(true);
    const e2 = await escenario({ fecha: '2099-01-13' });
    enviadosEnPruebas.length = 0;
    await request(app).patch(`/api/v1/citas/${e2.cita.id_cita}/estado`).set(auth(await loginAdmin()))
      .send({ estado: 'Cancelada', nota: 'El profesional tuvo una urgencia' });
    expect(asuntos(e2.correo).some((a) => a.startsWith('Cita cancelada'))).toBe(true);
    // El cliente ve el motivo que escribió el administrador
    expect(enviadosEnPruebas.find((m) => m.to === e2.correo && m.subject.startsWith('Cita cancelada')).text).toContain('El profesional tuvo una urgencia');
  });
});

describe('Recordatorios programados (reloj inyectado)', () => {
  it('24 h y 2 h: ventanas, idempotencia y estado de la cita', async () => {
    const e = await escenario({ fecha: '2099-03-05', hora: '10:00' });
    await envejecer(e.cita.id_cita);
    const inicio = bogota('2099-03-05', '10:00');
    enviadosEnPruebas.length = 0;

    // 30 h antes: nada.
    await procesarRecordatorios({ ahora: horas(inicio, -30) });
    expect(asuntos(e.correo)).toEqual([]);
    // 23 h antes (cron retrasado ~1 h): sale el de 24 h, y solo una vez.
    const r1 = await procesarRecordatorios({ ahora: horas(inicio, -23) });
    await procesarRecordatorios({ ahora: horas(inicio, -22.5) });
    expect(r1.cita24h.enviados).toBeGreaterThanOrEqual(1);
    expect(asuntos(e.correo)).toHaveLength(1);
    expect(asuntos(e.correo)[0]).toMatch(/mañana/);
    // 1 h antes: sale el de 2 h.
    await procesarRecordatorios({ ahora: horas(inicio, -1) });
    await procesarRecordatorios({ ahora: horas(inicio, -0.5) });
    expect(asuntos(e.correo)).toHaveLength(2);
    expect(asuntos(e.correo)[1]).toMatch(/2 horas/);
    // Después de empezar: nada más.
    await procesarRecordatorios({ ahora: horas(inicio, 0.5) });
    expect(asuntos(e.correo)).toHaveLength(2);
  });

  it('no recuerda citas canceladas ni a quien desactivó el aviso; 24 h no sale si faltan <3 h', async () => {
    const cancelada = await escenario({ fecha: '2099-03-06', hora: '10:00' });
    await envejecer(cancelada.cita.id_cita);
    await request(app).patch(`/api/v1/citas/${cancelada.cita.id_cita}/estado`).set(auth(cancelada.token)).send({ estado: 'Cancelada' });

    const sinAviso = await escenario({ fecha: '2099-03-06', hora: '12:00' });
    await envejecer(sinAviso.cita.id_cita);
    await request(app).patch('/api/v1/perfil/preferencias').set(auth(sinAviso.token)).send({ correo_recordatorio_cita: false });

    const tarde = await escenario({ fecha: '2099-03-06', hora: '14:00' });
    await envejecer(tarde.cita.id_cita);
    enviadosEnPruebas.length = 0;

    await procesarRecordatorios({ ahora: bogota('2099-03-06', '09:30') }); // faltan 30 min a las 10:00, 2.5 h a las 12:00, 4.5 h a las 14:00
    expect(asuntos(cancelada.correo)).toEqual([]);
    expect(asuntos(sinAviso.correo)).toEqual([]);
    expect(asuntos(tarde.correo)).toHaveLength(1); // 24 h (faltan 4.5 h)
  });

  it('una cita agendada con poca anticipación no recibe el recordatorio de 24 h', async () => {
    const e = await escenario({ fecha: '2099-03-07', hora: '10:00' });
    // Se agendó 10 h antes del inicio: ya no cabe el recordatorio de 24 h.
    await query("UPDATE cita SET fecha_creacion = $2::timestamptz WHERE id_cita = $1", [e.cita.id_cita, horas(bogota('2099-03-07', '10:00'), -10)]);
    enviadosEnPruebas.length = 0;
    await procesarRecordatorios({ ahora: bogota('2099-03-06', '15:00') }); // faltan 19 h pero la cita es "de ahora"
    expect(asuntos(e.correo)).toEqual([]);
  });

  async function conTratamiento({ proximo, tipo = 'Vacuna antirrábica', pref = true }) {
    const e = await escenario();
    await envejecer(e.cita.id_cita);
    if (!pref) await request(app).patch('/api/v1/perfil/preferencias').set(auth(e.token)).send({ correo_control_salud: false });
    await query("UPDATE cita SET estado = 'Realizada' WHERE id_cita = $1", [e.cita.id_cita]);
    const t = await query(
      `INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, proximo_control) VALUES ($1,$2,'x',$3) RETURNING id_tratamiento`,
      [e.cita.id_cita, tipo, proximo]);
    enviadosEnPruebas.length = 0;
    return { ...e, idTratamiento: t.rows[0].id_tratamiento };
  }

  it('vacunas: 7 días, 1 día y el mismo día, una vez cada hito', async () => {
    const e = await conTratamiento({ proximo: '2099-06-10' });
    const hoy = (d) => bogota(d, '09:00');
    await procesarRecordatorios({ ahora: hoy('2099-06-02') });   // faltan 8: nada
    expect(asuntos(e.correo)).toEqual([]);
    await procesarRecordatorios({ ahora: hoy('2099-06-03') });   // 7
    await procesarRecordatorios({ ahora: hoy('2099-06-05') });   // 5: ya se envió el hito 7d
    expect(asuntos(e.correo)).toHaveLength(1);
    await procesarRecordatorios({ ahora: hoy('2099-06-09') });   // 1
    await procesarRecordatorios({ ahora: hoy('2099-06-10') });   // 0
    await procesarRecordatorios({ ahora: bogota('2099-06-10', '15:00') });
    const a = asuntos(e.correo);
    expect(a).toHaveLength(3);
    expect(a[0]).toMatch(/^Vacuna de Rocky: en 7 días/);
    expect(a[1]).toMatch(/mañana/);
    expect(a[2]).toMatch(/hoy/);
  });

  it('controles: respeta correo_control_salud, el horario y los controles reemplazados', async () => {
    const sin = await conTratamiento({ proximo: '2099-07-10', tipo: 'Control general', pref: false });
    await procesarRecordatorios({ ahora: bogota('2099-07-09', '09:00') });
    expect(asuntos(sin.correo)).toEqual([]);

    const noche = await conTratamiento({ proximo: '2099-07-20', tipo: 'Control general' });
    await procesarRecordatorios({ ahora: bogota('2099-07-19', '03:00') });   // madrugada
    await procesarRecordatorios({ ahora: bogota('2099-07-19', '21:00') });   // noche
    expect(asuntos(noche.correo)).toEqual([]);
    await procesarRecordatorios({ ahora: bogota('2099-07-19', '08:00') });
    expect(asuntos(noche.correo)).toHaveLength(1);
    expect(asuntos(noche.correo)[0]).toMatch(/^Control de Rocky/);

    // Un control posterior del mismo tipo para la misma mascota reemplaza al anterior.
    const viejo = await conTratamiento({ proximo: '2099-08-10', tipo: 'Control dental' });
    const c2 = await agendar(viejo.token, { id_mascota: viejo.idMascota, id_servicio: 1, id_personal: 1, fecha: diaUnico(), hora_inicio: '09:00' });
    await query("UPDATE cita SET estado = 'Realizada' WHERE id_cita = $1", [c2.body.id_cita]);
    await query(`INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, proximo_control) VALUES ($1,'Control dental','x','2099-12-01')`, [c2.body.id_cita]);
    enviadosEnPruebas.length = 0;
    await procesarRecordatorios({ ahora: bogota('2099-08-09', '09:00') });
    expect(asuntos(viejo.correo)).toEqual([]);
  });

  it('un fallo de envío libera la reclamación para reintentar', async () => {
    const e = await conTratamiento({ proximo: '2099-09-10' });
    const original = env.nodeEnv;
    env.nodeEnv = 'production'; env.isProd = true; // sin SMTP en producción el envío falla
    const prevHost = env.smtp.host; env.smtp.host = '';
    const r = await procesarRecordatorios({ ahora: bogota('2099-09-09', '09:00') });
    env.nodeEnv = original; env.isProd = false; env.smtp.host = prevHost;
    expect(r.salud.fallidos).toBeGreaterThanOrEqual(1);
    const n = await query('SELECT 1 FROM notificacion_enviada WHERE id_entidad = $1 AND tipo = $2', [e.idTratamiento, 'vacuna_recordatorio']);
    expect(n.rowCount).toBe(0);
    await procesarRecordatorios({ ahora: bogota('2099-09-09', '09:30') });
    expect(asuntos(e.correo)).toHaveLength(1);
  });
});

describe('POST /internal/recordatorios', () => {
  it('apagado (404) sin CRON_SECRET; 401 con secreto incorrecto; 200 con el correcto', async () => {
    const previo = env.cronSecret;
    env.cronSecret = '';
    expect((await request(app).post('/api/v1/internal/recordatorios').set('X-Cron-Secret', 'x')).status).toBe(404);
    env.cronSecret = 's'.repeat(40);
    expect((await request(app).post('/api/v1/internal/recordatorios')).status).toBe(401);
    expect((await request(app).post('/api/v1/internal/recordatorios').set('X-Cron-Secret', 'otro')).status).toBe(401);
    const ok = await request(app).post('/api/v1/internal/recordatorios').set('X-Cron-Secret', 's'.repeat(40)).send({ limite: 5 });
    expect(ok.status).toBe(200);
    expect(ok.body).toHaveProperty('cita24h');
    const bearer = await request(app).post('/api/v1/internal/recordatorios').set('Authorization', `Bearer ${'s'.repeat(40)}`);
    expect(bearer.status).toBe(200);
    env.cronSecret = previo;
  });
});

describe('Coherencia de la política en los correos', () => {
  it('con la política apagada la confirmación no promete la regla de inasistencia', async () => {
    env.politicaNoAtendidaActiva = false;
    try {
      const e = await escenario({ fecha: diaUnico(), hora: '11:00' });
      const conf = enviadosEnPruebas.find((m) => m.to === e.correo && m.subject.startsWith('Cita programada'));
      expect(conf.text).not.toContain('alguien reciba al profesional');
      expect(conf.text).toContain('cancelar o reprogramar desde la app');
    } finally { env.politicaNoAtendidaActiva = true; }
  });
});

describe('Aviso del límite para cancelar (QA §6.3)', () => {
  // El correo se lee quién sabe cuándo: el plazo lleva SIEMPRE la fecha (sin «hoy» ni «mañana»), aunque venza el día de la cita.
  const elDia = (f) => `el ${fechaLarga(f).toLowerCase()}`;
  it('la confirmación y el recordatorio de 24 h dicen hasta cuándo puede cancelar o reprogramar desde la app', async () => {
    const fecha = diaUnico();
    const e = await escenario({ fecha, hora: '11:00' });
    const conf = enviadosEnPruebas.find((m) => m.to === e.correo && m.subject.startsWith('Cita programada'));
    expect(conf.text).toContain(`cancelar o reprogramar desde la app hasta ${elDia(fecha)} a las 9:00 a. m. Después`); expect(conf.text).not.toContain('m..'); // 11:00 − 2 h, leído de la configuración
    expect(conf.text).toContain('Asegúrate de que alguien reciba al profesional');
    await envejecer(e.cita.id_cita);
    enviadosEnPruebas.length = 0;
    await procesarRecordatorios({ ahora: horas(bogota(fecha, '11:00'), -12) });
    const rec = enviadosEnPruebas.find((m) => m.to === e.correo);
    expect(rec.text).toContain(`hasta ${elDia(fecha)} a las 9:00 a. m.`);
    env.citaCancelarAntelacionMin = 180;
    try {
      const fecha2 = diaUnico();
      const e2 = await escenario({ fecha: fecha2, hora: '11:00' });
      expect(enviadosEnPruebas.find((m) => m.to === e2.correo && m.subject.startsWith('Cita programada')).text).toContain(`hasta ${elDia(fecha2)} a las 8:00 a. m.`);
    } finally { env.citaCancelarAntelacionMin = 120; }
  });

  it('reservar con poco más de 2 horas de margen avisa que casi no habrá tiempo para cancelar; con margen de sobra, no', async () => {
    const { citaProgramada } = await import('../src/modules/notificaciones/notificaciones.service.js');
    const avisoDe = async (margenMin) => {
      const e = await escenario({ fecha: diaUnico(), hora: '11:00' });
      await query(`UPDATE cita SET fecha_creacion = ((fecha + hora_inicio) AT TIME ZONE 'America/Bogota') - make_interval(mins => $2)
                    WHERE id_cita = $1`, [e.cita.id_cita, margenMin]);
      await query('DELETE FROM notificacion_enviada WHERE id_entidad = $1', [e.cita.id_cita]);
      enviadosEnPruebas.length = 0;
      await citaProgramada(e.cita.id_cita);
      return enviadosEnPruebas.find((m) => m.to === e.correo).text;
    };
    expect(await avisoDe(150)).toContain('casi no tendrás margen para cancelar');
    expect(await avisoDe(60 * 24)).not.toContain('casi no tendrás margen');
  });
});

describe('Textos de los correos (QA ronda A)', () => {
  it('no se contradicen: ningún aviso pide «responder a este correo» (el correo es automático)', async () => {
    const { citaNoAtendida, citaProgramada } = await import('../src/mail/plantillas-notificaciones.js');
    const base = { nombres: 'Ana', url: 'http://x/y', espera: 15, mascota: 'Rocky', servicio: 'Consulta', fecha: '2027-01-05', hora: '10:00' };
    for (const motivo of ['Cliente ausente', 'Profesional no asistió']) {
      expect(citaNoAtendida({ ...base, motivo, conPlan: false }).texto).not.toMatch(/responde a este correo/i);
    }
    const prog = citaProgramada({ ...base, limite: 'las 8:00 a. m.' });
    expect(prog.texto).not.toMatch(/responde a este correo/i);
    expect(prog.texto).not.toContain('m..');
    expect(prog.html).not.toContain('m..');
  });

  it('una hora terminada en «a. m.» no queda seguida de otro punto', async () => {
    const { enCamino, profesionalNoPuede } = await import('../src/mail/plantillas-notificaciones.js');
    const base = { nombres: 'Ana', url: 'http://x/y', mascota: 'Rocky', servicio: 'Consulta', fecha: '2027-01-05', hora: '10:00', profesional: 'Carlos', cargo: 'Médico veterinario' };
    for (const c of [enCamino({ ...base, llegada: '10:00 a. m.', direccion: 'Calle 1' }), profesionalNoPuede({ ...base, motivo: 'Enfermedad' })]) {
      expect(c.texto).not.toContain('m..');
      expect(c.html).not.toContain('m..');
    }
  });
});
