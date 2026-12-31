// A6 (auditoría QA/UX): concordancia en singular, horas que no se parten y una sola palabra para «Programar».
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, crearHuecos, pagoDePlan } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { citaCancelada, recordatorioSalud } from '../src/mail/plantillas-notificaciones.js';

afterAll(closePool);
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hueco = crearHuecos(2200);

describe('A6 · plan con una sola atención', () => {
  it('el aviso de que ya se usó va en singular', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Uno', especie: 'Canino', sexo: 'M' });
    const plan = (await query(`INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, estado)
      VALUES ('Plan de una atención', 'Solo para pruebas', 1000, 36500, 'Inactivo') RETURNING id_plan`)).rows[0];
    await query('INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES ($1, 1, 1)', [plan.id_plan]);
    const sus = (await query(`INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
      VALUES ($1, $2, CURRENT_DATE - 1, '2999-12-31', 'Activa') RETURNING id_suscripcion`, [m.body.id_mascota, plan.id_plan])).rows[0];
    await pagoDePlan(sus.id_suscripcion);
    const agendar = () => request(app).post('/api/v1/citas').set(auth(token))
      .send({ id_mascota: m.body.id_mascota, id_suscripcion: sus.id_suscripcion, id_servicio: 1, id_personal: 1, ...hueco() });
    expect((await agendar()).status).toBe(201);
    const r = await agendar();
    expect(r.body.error?.code).toBe('PLAN_SIN_USOS');
    expect(r.body.error.message).toBe('Ya usaste la atención de «Consulta general» incluida en tu plan Plan de una atención (1 de 1). '
      + 'Puedes comprar otro plan o pagar esta atención por separado');
  });
});

describe('A6 · horas que no se parten', () => {
  it('el aviso de la jornada no deja «8:00» y «a. m.» en renglones distintos', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Dos', especie: 'Felino', sexo: 'H' });
    const sus = (await query(`INSERT INTO suscripcion (id_mascota, id_plan, fecha_inicio, fecha_fin, estado)
      VALUES ($1, 1, CURRENT_DATE - 1, '2999-12-31', 'Activa') RETURNING id_suscripcion`, [m.body.id_mascota])).rows[0];
    await pagoDePlan(sus.id_suscripcion);
    const r = await request(app).post('/api/v1/citas').set(auth(token))
      .send({ id_mascota: m.body.id_mascota, id_suscripcion: sus.id_suscripcion, id_servicio: 1, id_personal: 1, ...hueco(), hora_inicio: '06:00' });
    expect(r.body.error?.code).toBe('HORARIO_FUERA_DE_JORNADA');
    expect(r.body.error.message).toContain('8:00\u00a0a.\u00a0m. y las 6:00\u00a0p.\u00a0m.');
  });
});

describe('A6 · botones de los correos', () => {
  it('usan «Programar», no «Agendar»', () => {
    const cita = { mascota: 'Uno', servicio: 'Vacunación', fecha: '2030-01-07', hora: '09:00' };
    const cancelada = citaCancelada({ nombres: 'Test', url: 'http://x.test', ...cita });
    const salud = recordatorioSalud({ nombres: 'Test', mascota: 'Uno', esVacuna: true, nombre: 'Antirrábica', fecha: '2030-01-07', dias: 7, url: 'http://x.test' });
    expect(cancelada.texto).toContain('Programar de nuevo');
    expect(cancelada.html).toContain('Programar de nuevo');
    expect(salud.texto).toContain('Programar cita');
    expect(salud.html).toContain('Programar cita');
    expect(`${cancelada.html}${salud.html}`).not.toMatch(/Agendar (de nuevo|visita)/);
  });
});
