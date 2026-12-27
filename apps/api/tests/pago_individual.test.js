import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { procesarRecordatorios } from '../src/modules/notificaciones/notificaciones.service.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
let n = 0;
/** Hueco único (día +3… del calendario del negocio, hora distinta por escenario). */
const hueco = () => { n += 1; return { fecha: sumarDias(ahoraNegocio().fecha, 40 + Math.floor(n / 9)), hora_inicio: `${String(8 + (n % 9)).padStart(2, '0')}:00` }; };
const asuntos = (para) => enviadosEnPruebas.filter((m) => m.to === para).map((m) => m.subject);

async function cliente() {
  const { token, usuario } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Solo', especie: 'Canino', sexo: 'M' });
  return { token, correo: usuario.correo, idMascota: m.body.id_mascota };
}
const reservar = (c, extra = {}) => request(app).post('/api/v1/pagos/checkout-cita').set(auth(c.token)).send({
  id_mascota: c.idMascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', ...hueco(), ...extra });
const simular = (c, ref, resultado) => request(app).post(`/api/v1/pagos/${ref}/simular`).set(auth(c.token)).send({ resultado });
const estadoCita = async (id) => (await query('SELECT estado, observaciones FROM cita WHERE id_cita = $1', [id])).rows[0];

describe('Compra individual de una atención (checkout-cita)', () => {
  it('retiene el horario: cita «Pendiente de pago» + pago por el precio del servicio, sin correos', async () => {
    const c = await cliente();
    enviadosEnPruebas.length = 0;
    const r = await reservar(c);
    expect(r.status).toBe(201);
    expect(r.body.cita.estado).toBe('Pendiente de pago');
    expect(Number(r.body.pago.valor)).toBe(60000);
    expect(r.body.pago.estado).toBe('Pendiente');
    expect(r.body.pago.id_cita).toBe(r.body.cita.id_cita);
    expect(r.body.checkout.proveedor).toBe('simulada');
    expect(enviadosEnPruebas).toHaveLength(0); // aún no hay cita: nada que avisar
    // Ocupa el horario
    const disp = await request(app).get('/api/v1/citas/disponibilidad').set(auth(c.token))
      .query({ id_servicio: 1, fecha: r.body.cita.fecha });
    const h = disp.body.horarios.find((x) => x.hora_inicio === r.body.cita.hora_inicio.slice(0, 5));
    expect(h.disponible).toBe(false);
    // Visible en el historial de pagos del cliente como pago de cita
    const lista = await request(app).get('/api/v1/pagos').set(auth(c.token));
    expect(lista.body[0]).toMatchObject({ tipo: 'cita', servicio: 'Consulta general', id_cita: r.body.cita.id_cita, plan: null });
  });

  it('no aparece para el profesional ni en la lista del administrador (salvo que la pida), ni sale 404 al cliente', async () => {
    const c = await cliente();
    const r = await reservar(c);
    const id = r.body.cita.id_cita;
    const personal = await loginPersonal();
    expect((await request(app).get(`/api/v1/citas/${id}`).set(auth(personal))).status).toBe(404);
    const agenda = await request(app).get('/api/v1/citas').set(auth(personal));
    expect(agenda.body.some((x) => x.id_cita === id)).toBe(false);
    const admin = await loginAdmin();
    expect((await request(app).get('/api/v1/citas').set(auth(admin))).body.some((x) => x.id_cita === id)).toBe(false);
    const pedida = await request(app).get('/api/v1/citas').query({ estado: 'Pendiente de pago' }).set(auth(admin));
    expect(pedida.body.some((x) => x.id_cita === id)).toBe(true);
    expect((await request(app).get(`/api/v1/citas/${id}`).set(auth(c.token))).body.estado).toBe('Pendiente de pago');
    // El cliente no puede marcarla como otra cosa
    expect((await request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(c.token)).send({ estado: 'Cancelada' })).status).toBe(422);
  });

  it('aprobar → Programada y SOLO entonces salen los correos; el replay no duplica nada', async () => {
    const c = await cliente();
    const r = await reservar(c);
    enviadosEnPruebas.length = 0;
    const ok = await simular(c, r.body.pago.referencia, 'aprobado');
    expect(ok.body.estado).toBe('Aprobado');
    expect((await estadoCita(r.body.cita.id_cita)).estado).toBe('Programada');
    expect(asuntos(c.correo).filter((a) => a.startsWith('Cita programada'))).toHaveLength(1);
    expect(asuntos('carlos.vet@vetsur.co').some((a) => a.startsWith('Nueva cita asignada'))).toBe(true);
    // Replay del mismo resultado: el estado final no cambia y no se reenvían correos
    enviadosEnPruebas.length = 0;
    await simular(c, r.body.pago.referencia, 'aprobado');
    const rep = await aplicarResultado({
      referencia: r.body.pago.referencia, estado: 'Aprobado', estado_pasarela: 'APPROVED', id_transaccion: 'x',
      monto_centavos: 6000000, moneda: 'COP', checksum: 'replay-1',
    }, 'simulada');
    expect(rep).toBe('ya_final');
    expect(enviadosEnPruebas).toHaveLength(0);
    const agenda = await request(app).get('/api/v1/citas').set(auth(await loginPersonal()));
    expect(agenda.body.some((x) => x.id_cita === r.body.cita.id_cita)).toBe(true);
    const detalle = await request(app).get(`/api/v1/citas/${r.body.cita.id_cita}`).set(auth(c.token));
    expect(detalle.body.cobro).toMatchObject({ referencia: r.body.pago.referencia, devolucion_si_cancela: true });
    expect(detalle.body.plan).toBeNull();
  });

  it('rechazado → la cita se cancela con nota y el horario se libera', async () => {
    const c = await cliente();
    const h = hueco();
    const r = await reservar(c, h);
    enviadosEnPruebas.length = 0;
    await simular(c, r.body.pago.referencia, 'rechazado');
    const e = await estadoCita(r.body.cita.id_cita);
    expect(e.estado).toBe('Cancelada');
    expect(e.observaciones).toMatch(/Pago rechazado/);
    expect(enviadosEnPruebas).toHaveLength(0);
    expect((await reservar(c, h)).status).toBe(201); // el mismo horario vuelve a estar libre
  });

  it('un pago vencido libera el horario: de forma perezosa (disponibilidad) y por el procesador programado', async () => {
    const c = await cliente();
    const r1 = await reservar(c);
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r1.body.pago.referencia]);
    const disp = await request(app).get('/api/v1/citas/disponibilidad').set(auth(c.token)).query({ id_servicio: 1, fecha: r1.body.cita.fecha });
    expect(disp.body.horarios.find((x) => x.hora_inicio === r1.body.cita.hora_inicio.slice(0, 5)).disponible).toBe(true);
    expect((await estadoCita(r1.body.cita.id_cita)).estado).toBe('Cancelada');

    const r2 = await reservar(c);
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r2.body.pago.referencia]);
    const proc = await procesarRecordatorios({});
    expect(proc.reservasLiberadas).toBeGreaterThanOrEqual(1);
    const e = await estadoCita(r2.body.cita.id_cita);
    expect(e.estado).toBe('Cancelada');
    expect(e.observaciones).toMatch(/horario liberado/);
    const p = (await query('SELECT estado, estado_pasarela FROM pago WHERE referencia = $1', [r2.body.pago.referencia])).rows[0];
    expect(p).toEqual({ estado: 'Rechazado', estado_pasarela: 'EXPIRED' });
  });

  it('doble envío reutiliza el mismo pago; no se pueden retener más de 3 reservas', async () => {
    const c = await cliente();
    const h = hueco();
    const a = await reservar(c, h);
    const b = await reservar(c, h);
    expect(b.status).toBe(201);
    expect(b.body.pago.referencia).toBe(a.body.pago.referencia);
    expect((await reservar(c)).status).toBe(201);
    expect((await reservar(c)).status).toBe(201);
    const cuarta = await reservar(c);
    expect(cuarta.status).toBe(409);
    expect(cuarta.body.error.code).toBe('DEMASIADAS_RESERVAS_PENDIENTES');
  });

  it('el horario retenido bloquea a otro cliente (CITA_SOLAPADA); otra persona no ve ni paga la reserva', async () => {
    const c = await cliente();
    const otro = await cliente();
    const h = hueco();
    const r = await reservar(c, h);
    const x = await reservar(otro, h);
    expect(x.status).toBe(422);
    expect(x.body.error.code).toBe('CITA_SOLAPADA');
    expect((await simular(otro, r.body.pago.referencia, 'aprobado')).status).toBe(404);
  });

  it('un recordatorio no se envía para una reserva sin pagar', async () => {
    const c = await cliente();
    const r = await reservar(c);
    await query(`UPDATE cita SET fecha_creacion = now() - interval '10 years' WHERE id_cita = $1`, [r.body.cita.id_cita]);
    enviadosEnPruebas.length = 0;
    const [hh, mm] = r.body.cita.hora_inicio.split(':');
    const inicio = new Date(`${r.body.cita.fecha}T${hh}:${mm}:00-05:00`);
    await procesarRecordatorios({ ahora: new Date(inicio.getTime() - 5 * 3600_000) });
    await procesarRecordatorios({ ahora: new Date(inicio.getTime() - 1 * 3600_000) });
    expect(asuntos(c.correo)).toEqual([]);
  });

  it('aprobación tardía (reserva ya liberada): recupera el horario si sigue libre; si no, deja nota de devolución', async () => {
    const c = await cliente();
    const r = await reservar(c);
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r.body.pago.referencia]);
    await procesarRecordatorios({});
    expect((await estadoCita(r.body.cita.id_cita)).estado).toBe('Cancelada');
    const tardio = (ref, cs) => aplicarResultado({ referencia: ref, estado: 'Aprobado', estado_pasarela: 'APPROVED', id_transaccion: `tx-${cs}`,
      monto_centavos: 6000000, moneda: 'COP', checksum: cs }, 'simulada');
    expect(await tardio(r.body.pago.referencia, 'tardio-1')).toBe('aplicado');
    expect((await estadoCita(r.body.cita.id_cita)).estado).toBe('Programada');

    const c2 = await cliente();
    const h = hueco();
    const r2 = await reservar(c2, h);
    await query(`UPDATE pago SET expira_en = now() - interval '1 minute' WHERE referencia = $1`, [r2.body.pago.referencia]);
    await procesarRecordatorios({});
    const ocupa = await reservar(await cliente(), h); // otra persona toma el horario
    expect(ocupa.status).toBe(201);
    expect(await tardio(r2.body.pago.referencia, 'tardio-2')).toBe('aplicado');
    const e = await estadoCita(r2.body.cita.id_cita);
    expect(e.estado).toBe('Cancelada');
    expect(e.observaciones).toMatch(/devolución pendiente/);
    const d = (await query('SELECT estado, metodo, monto FROM devolucion WHERE id_cita = $1', [r2.body.cita.id_cita])).rows;
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ estado: 'Pendiente manual', metodo: 'manual' });
  });

  it('validaciones: mascota ajena 404, id_suscripcion no admitido, solo clientes', async () => {
    const c = await cliente();
    const otro = await cliente();
    expect((await reservar(c, { id_mascota: otro.idMascota })).status).toBe(404);
    expect((await reservar(c, { id_suscripcion: 1 })).status).toBe(400);
    expect((await request(app).post('/api/v1/pagos/checkout-cita').set(auth(await loginAdmin())).send({})).status).toBe(403);
    expect((await reservar(c, { id_servicio: 3, id_personal: 1 })).status).toBe(422); // baño exige estilista
  });
});
