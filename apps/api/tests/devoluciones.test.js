import { describe, it, expect, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, llegaElDiaDe, congelarAhora } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { env } from '../src/config/env.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; vi.restoreAllMocks(); });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const sumarDias = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
let n = 0;
const hueco = () => { n += 1; return { fecha: sumarDias(ahoraNegocio().fecha, 20 + Math.floor(n / 9)), hora_inicio: `${String(8 + (n % 9)).padStart(2, '0')}:00` }; };
const asuntos = (para) => enviadosEnPruebas.filter((m) => m.to === para).map((m) => m.subject);

/** Cliente con una consulta pagada individualmente (pasarela simulada) y aprobada. */
async function citaPagada() {
  const { token, usuario } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Pagada', especie: 'Canino', sexo: 'M' });
  const r = await request(app).post('/api/v1/pagos/checkout-cita').set(auth(token))
    .send({ id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', ...hueco() });
  await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(token)).send({ resultado: 'aprobado' });
  enviadosEnPruebas.length = 0;
  return { token, correo: usuario.correo, idCita: r.body.cita.id_cita, ref: r.body.pago.referencia, idPago: r.body.pago.id_pago };
}
// El administrador debe dar el motivo de la cancelación (el cliente lo ve); para el cliente la nota se ignora.
const cancelar = (t, id, token = t.token) => request(app).patch(`/api/v1/citas/${id}/estado`).set(auth(token)).send({ estado: 'Cancelada', nota: 'Cancelación de prueba' });
const devs = async (idCita) => (await query('SELECT * FROM devolucion WHERE id_cita = $1', [idCita])).rows;

describe('Devolución al cancelar una atención pagada', () => {
  it('el cliente cancela → se crea UNA devolución por el valor pagado y se avisa por correo', async () => {
    const t = await citaPagada();
    const d = (await request(app).get(`/api/v1/citas/${t.idCita}`).set(auth(t.token))).body;
    expect(d.cobro).toMatchObject({ devolucion_si_cancela: true, devolucion_metodo: 'manual' });
    const r = await cancelar(t, t.idCita);
    expect(r.status).toBe(200);
    expect(r.body.plan_uso_devuelto).toBe(false);
    expect(r.body.devolucion).toMatchObject({ estado: 'Pendiente manual', metodo: 'manual' });
    expect(Number(r.body.devolucion.monto)).toBe(60000);
    expect(await devs(t.idCita)).toHaveLength(1);
    expect(asuntos(t.correo).some((a) => a.startsWith('Devolución en proceso'))).toBe(true);
    const mail = enviadosEnPruebas.find((m) => m.to === t.correo && m.subject.startsWith('Devolución en proceso'));
    expect(mail.text).toContain('Procesaremos tu devolución'); // manual: sin promesas sobre el medio de pago
    // El detalle y el historial de pagos muestran el estado de la devolución
    const det = await request(app).get(`/api/v1/citas/${t.idCita}`).set(auth(t.token));
    expect(det.body.devolucion.estado).toBe('Pendiente manual');
    const pagos = await request(app).get('/api/v1/pagos').set(auth(t.token));
    expect(pagos.body[0].estado_devolucion).toBe('Pendiente manual');
  });

  it('cancelar dos veces (también en paralelo) no duplica la devolución', async () => {
    const t = await citaPagada();
    const [a, b] = await Promise.all([cancelar(t, t.idCita), cancelar(t, t.idCita)]);
    expect([a.status, b.status].sort()).toEqual([200, 422]);
    expect(await devs(t.idCita)).toHaveLength(1);
    expect((await cancelar(t, t.idCita)).status).toBe(422);
    expect(await devs(t.idCita)).toHaveLength(1);
  });

  it('la cita Realizada o No atendida no se devuelve; una cita sin cobro (plan/admin) tampoco genera devolución', async () => {
    const t = await citaPagada();
    const admin = await loginAdmin();
    await request(app).patch(`/api/v1/citas/${t.idCita}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
    await llegaElDiaDe(t.idCita, { minutosDespues: 30 }); // la visita ya empezó y pasó la espera
    const na = await request(app).patch(`/api/v1/citas/${t.idCita}/estado`).set(auth(admin))
      .send({ estado: 'No atendida', nota: 'Nadie abrió; se llamó dos veces' });
    expect(na.status).toBe(200);
    expect(na.body.devolucion).toBeNull(); // Cliente ausente: el pago no se devuelve
    expect((await cancelar(t, t.idCita)).status).toBe(422); // ya cerrada
    expect(await devs(t.idCita)).toHaveLength(0);
    // Cita creada por el administrador sin cobro
    const c = await citaPagada();
    const sinCobro = await request(app).post('/api/v1/citas').set(auth(admin))
      .send({ id_mascota: (await query('SELECT id_mascota FROM cita WHERE id_cita = $1', [c.idCita])).rows[0].id_mascota, id_servicio: 2, id_personal: 1, ...hueco() });
    expect(sinCobro.status).toBe(201);
    const can = await cancelar(c, sinCobro.body.id_cita, admin);
    expect(can.status).toBe(200);
    expect(can.body.devolucion).toBeNull();
    expect(await devs(sinCobro.body.id_cita)).toHaveLength(0);
  });

  it('una reserva «Pendiente de pago» que se rechaza o vence no genera devolución (no se cobró)', async () => {
    const { token } = await registrarCliente();
    const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'X', especie: 'Canino', sexo: 'M' });
    const r = await request(app).post('/api/v1/pagos/checkout-cita').set(auth(token))
      .send({ id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, medio_pago: 'PSE', ...hueco() });
    await request(app).post(`/api/v1/pagos/${r.body.pago.referencia}/simular`).set(auth(token)).send({ resultado: 'rechazado' });
    expect((await query('SELECT count(*)::int AS n FROM devolucion WHERE id_cita = $1', [r.body.cita.id_cita])).rows[0].n).toBe(0);
  });

  it('con menos de 2 h el cliente no puede cancelar (no hay devolución); el equipo cancela antes de la visita y siempre se devuelve', async () => {
    const t = await citaPagada();
    await query('UPDATE cita SET fecha = $1, hora_inicio = $2, hora_fin = $3 WHERE id_cita = $4', [ahoraNegocio().fecha, '10:30', '11:10', t.idCita]);
    const restaurar = await congelarAhora('10:00');
    try {
      const det = await request(app).get(`/api/v1/citas/${t.idCita}`).set(auth(t.token));
      expect(det.body.cobro.devolucion_si_cancela).toBe(false);
      const r = await cancelar(t, t.idCita);
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('CANCELACION_TARDIA');
      expect(await devs(t.idCita)).toHaveLength(0);
      const r2 = await cancelar(t, t.idCita, await loginAdmin());
      expect(r2.body.devolucion).toMatchObject({ estado: 'Pendiente manual' });
    } finally { restaurar(); }
  });

  it('reprogramar conserva el pago: no genera devolución', async () => {
    const t = await citaPagada();
    const h = hueco();
    const r = await request(app).patch(`/api/v1/citas/${t.idCita}/reprogramar`).set(auth(t.token)).send({ fecha: h.fecha, hora: h.hora_inicio });
    expect(r.status).toBe(200);
    expect(await devs(t.idCita)).toHaveLength(0);
  });
});

describe('Cola del administrador', () => {
  it('solo el administrador; lista, resume y marca como devuelta con nota (una sola vez)', async () => {
    const t = await citaPagada();
    const can = await cancelar(t, t.idCita);
    const id = can.body.devolucion.id_devolucion;
    expect((await request(app).get('/api/v1/devoluciones').set(auth(t.token))).status).toBe(403);
    expect((await request(app).get('/api/v1/devoluciones').set(auth(await loginPersonal()))).status).toBe(403);
    const admin = await loginAdmin();
    const lista = await request(app).get('/api/v1/devoluciones').query({ estado: 'Pendiente manual' }).set(auth(admin));
    const fila = lista.body.find((x) => x.id_devolucion === id);
    expect(fila).toMatchObject({ referencia: t.ref, servicio: 'Consulta general', cliente_correo: t.correo });
    const antes = (await request(app).get('/api/v1/devoluciones/resumen').set(auth(admin))).body;
    expect(antes.pendientes).toBeGreaterThanOrEqual(1);

    expect((await request(app).patch(`/api/v1/devoluciones/${id}/devuelta`).set(auth(admin)).send({ nota: '' })).status).toBe(400);
    enviadosEnPruebas.length = 0;
    const ok = await request(app).patch(`/api/v1/devoluciones/${id}/devuelta`).set(auth(admin)).send({ nota: 'Transferencia manual desde el panel de Wompi' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ estado: 'Procesada', metodo: 'manual', nota: 'Transferencia manual desde el panel de Wompi' });
    expect(asuntos(t.correo).some((a) => a.startsWith('Devolución procesada'))).toBe(true);
    expect((await query('SELECT estado FROM pago WHERE id_pago = $1', [t.idPago])).rows[0].estado).toBe('Reembolsado');
    const otra = await request(app).patch(`/api/v1/devoluciones/${id}/devuelta`).set(auth(admin)).send({ nota: 'otra vez' });
    expect(otra.status).toBe(409);
    expect(asuntos(t.correo).filter((a) => a.startsWith('Devolución procesada'))).toHaveLength(1);
    const despues = (await request(app).get('/api/v1/devoluciones/resumen').set(auth(admin))).body;
    expect(despues.pendientes).toBe(antes.pendientes - 1);
  });
});

describe('Anulación automática (tarjeta en Wompi)', () => {
  /** Convierte el pago simulado en uno de Wompi con tarjeta y transacción, como llegaría tras aprobarse. */
  const comoWompi = (t) => query(`UPDATE pago SET proveedor = 'wompi', medio_pago = 'Tarjeta', id_transaccion = 'tx-demo' WHERE id_pago = $1`, [t.idPago]);
  const respuesta = (status, body) => ({ ok: status < 400, status, json: async () => body });

  it('void confirmado (VOIDED) → Procesada, pago Reembolsado y correo; la llamada usa la llave privada', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta(200, { data: { transaction: { id: 'tx-demo', status: 'VOIDED' } } }));
    const r = await cancelar(t, t.idCita);
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain('/transactions/tx-demo/void');
    expect(f.mock.calls[0][1].method).toBe('POST');
    const dev = (await devs(t.idCita))[0];
    expect(dev).toMatchObject({ estado: 'Procesada', metodo: 'pasarela' });
    expect((await query('SELECT estado FROM pago WHERE id_pago = $1', [t.idPago])).rows[0].estado).toBe('Reembolsado');
    expect(r.status).toBe(200);
    const asu = asuntos(t.correo);
    expect(asu.some((a) => a.startsWith('Devolución en proceso'))).toBe(true);
    expect(asu.some((a) => a.startsWith('Devolución procesada'))).toBe(true);
    const mail = enviadosEnPruebas.find((m) => m.subject.startsWith('Devolución en proceso'));
    expect(mail.text).toContain('mismo medio de pago');
  });

  it('si la pasarela falla → «Fallida» (nota con el motivo); el administrador reintenta y queda Procesada', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(respuesta(422, { error: { type: 'INPUT_VALIDATION_ERROR' } }));
    const r = await cancelar(t, t.idCita);
    expect(r.status).toBe(200); // la cancelación no depende de la pasarela
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Fallida');
    expect(dev.nota).toContain('422');
    expect((await query('SELECT estado FROM pago WHERE id_pago = $1', [t.idPago])).rows[0].estado).toBe('Aprobado');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta(200, { data: { transaction: { status: 'VOIDED' } } }));
    const admin = await loginAdmin();
    const re = await request(app).post(`/api/v1/devoluciones/${dev.id_devolucion}/reintentar`).set(auth(admin));
    expect(re.body.estado).toBe('Procesada');
    // No se reintenta lo ya procesado ni lo manual
    expect((await request(app).post(`/api/v1/devoluciones/${dev.id_devolucion}/reintentar`).set(auth(admin))).status).toBe(422);
  });

  it('devolución «Pendiente manual» + VOIDED de la pasarela → Procesada y pago Reembolsado; marcarla a mano después se rechaza (sin doble devolución)', async () => {
    const t = await citaPagada();
    const r = await cancelar(t, t.idCita); // pasarela simulada → cola manual
    expect(r.body.devolucion.estado).toBe('Pendiente manual');
    await comoWompi(t); // la pasarela real anula el cobro por su cuenta
    const res = await aplicarResultado({
      referencia: t.ref, estado: 'Rechazado', estado_pasarela: 'VOIDED', id_transaccion: 'tx-demo',
      monto_centavos: 6000000, moneda: 'COP', checksum: 'void-manual-1',
    }, 'wompi');
    expect(res).toBe('aplicado');
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Procesada');
    expect((await query('SELECT estado FROM pago WHERE id_pago = $1', [t.idPago])).rows[0].estado).toBe('Reembolsado');
    const admin = await loginAdmin();
    const x = await request(app).patch(`/api/v1/devoluciones/${dev.id_devolucion}/devuelta`).set(auth(admin)).send({ nota: 'Devuelto a mano' });
    expect(x.status).toBe(409);
    // Caso extremo: pago ya Reembolsado con la devolución aún pendiente → tampoco se marca
    const t2 = await citaPagada();
    const r2 = await cancelar(t2, t2.idCita);
    await query(`UPDATE pago SET estado = 'Reembolsado' WHERE id_pago = $1`, [t2.idPago]);
    const y = await request(app).patch(`/api/v1/devoluciones/${r2.body.devolucion.id_devolucion}/devuelta`).set(auth(admin)).send({ nota: 'Devuelto a mano' });
    expect(y.status).toBe(409);
    expect((await devs(t2.idCita))[0].estado).toBe('Pendiente manual');
  });

  it('respuesta sin VOIDED → Fallida («no confirmó»); un evento VOIDED posterior de la pasarela la cierra', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta(200, { data: { transaction: { status: 'APPROVED' } } }));
    await cancelar(t, t.idCita);
    expect((await devs(t.idCita))[0].estado).toBe('Fallida');
    const res = await aplicarResultado({
      referencia: t.ref, estado: 'Rechazado', estado_pasarela: 'VOIDED', id_transaccion: 'tx-demo',
      monto_centavos: 6000000, moneda: 'COP', checksum: 'void-1',
    }, 'wompi');
    expect(res).toBe('aplicado');
    expect((await devs(t.idCita))[0].estado).toBe('Procesada');
    expect(await aplicarResultado({ referencia: t.ref, estado: 'Rechazado', estado_pasarela: 'VOIDED', id_transaccion: 'tx-demo',
      monto_centavos: 6000000, moneda: 'COP', checksum: 'void-1' }, 'wompi')).toBe('duplicado');
  });
});
