import { describe, it, expect, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, llegaElDiaDe, congelarAhora, crearHuecos } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { env } from '../src/config/env.js';
import { aplicarResultado } from '../src/modules/pagos/pagos.service.js';
import { ajustes, conciliarAnulaciones, intentarAutomatica, PLAZO_ANULACION_MIN } from '../src/modules/devoluciones/devoluciones.service.js';
import { procesarRecordatorios } from '../src/modules/notificaciones/notificaciones.service.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';

afterAll(closePool);
beforeEach(() => { enviadosEnPruebas.length = 0; vi.restoreAllMocks(); });

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hueco = crearHuecos(20);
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
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const procesadas = (correo) => asuntos(correo).filter((a) => a.startsWith('Devolución procesada'));
  const estadoPago = async (t) => (await query('SELECT estado FROM pago WHERE id_pago = $1', [t.idPago])).rows[0].estado;

  // Estas pruebas trabajan con devoluciones por la pasarela: se dejan resueltas las de pruebas anteriores para que la
  // conciliación (que revisa TODAS las pendientes) solo vea las de cada caso.
  beforeEach(async () => {
    ajustes.esperaConsultaMs = 0;
    await query(`UPDATE devolucion SET estado = 'Procesada', nota = 'limpieza de pruebas' WHERE metodo = 'pasarela' AND estado IN ('Solicitada','Fallida')`);
  });

  /**
   * Wompi simulado con estado propio (reemplaza a `fetch`). Qué hace el «anular» (`anular`):
   *  'inmediato' responde VOIDED · 'tardio' responde APPROVED y la transacción pasa a VOIDED un instante después (lo que Wompi
   *  hizo en pruebas) · 'aun_no' responde APPROVED y sigue APPROVED · 'rechaza' responde 422 · 'cortado' la llamada se corta por
   *  tiempo y Wompi SÍ anuló · 'cortado_sin_anular' se corta y Wompi no anuló. `consulta: 'caida'` hace fallar el GET.
   */
  function wompiFalso(t, { anular = 'inmediato', demoraMs = 0, consulta = 'ok' } = {}) {
    const w = { estado: 'APPROVED', anular, demoraMs, consulta, referencia: t.ref, monto: 6000000, anulaciones: 0, consultas: 0 };
    const datos = (status) => ({ id: 'tx-demo', reference: w.referencia, amount_in_cents: w.monto, currency: 'COP', status, payment_method_type: 'CARD' });
    const tx = (status) => ({ data: { transaction: datos(status) } }); // POST …/void: { data: { transaction } }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      if (String(url).endsWith('/void') && init.method === 'POST') {
        w.anulaciones += 1;
        if (w.demoraMs) await dormir(w.demoraMs);
        if (w.anular === 'rechaza') return respuesta(422, { error: { type: 'INPUT_VALIDATION_ERROR' } });
        if (w.anular === 'cortado') { w.estado = 'VOIDED'; throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); }
        if (w.anular === 'cortado_sin_anular') throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
        if (w.anular === 'inmediato') { w.estado = 'VOIDED'; return respuesta(200, tx('VOIDED')); }
        if (w.anular === 'tardio') { w.estado = 'VOIDED'; return respuesta(200, tx('APPROVED')); }
        return respuesta(200, tx('APPROVED')); // aun_no
      }
      w.consultas += 1;
      if (w.alConsultar) await w.alConsultar();
      if (w.consulta === 'caida') throw new TypeError('fetch failed');
      return respuesta(200, { data: datos(w.estado) }); // GET …/transactions/{id}: { data: {…} }
    });
    return w;
  }
  /** Una cita pagada por Wompi, cancelada, cuya anulación quedó «Solicitada» (Wompi sin responder). */
  async function anulacionPendiente() {
    const t = await citaPagada();
    await comoWompi(t);
    const w = wompiFalso(t, { anular: 'cortado_sin_anular', consulta: 'caida' });
    expect((await cancelar(t, t.idCita)).status).toBe(200);
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Solicitada');
    Object.assign(w, { anular: 'tardio', consulta: 'ok', anulaciones: 0, consultas: 0 });
    return { t, w, dev };
  }
  const reintentar = (id, token) => request(app).post(`/api/v1/devoluciones/${id}/reintentar`).set(auth(token));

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
    expect(await estadoPago(t)).toBe('Reembolsado');
    expect(r.status).toBe(200);
    const asu = asuntos(t.correo);
    expect(asu.some((a) => a.startsWith('Devolución en proceso'))).toBe(true);
    expect(asu.some((a) => a.startsWith('Devolución procesada'))).toBe(true);
    const mail = enviadosEnPruebas.find((m) => m.subject.startsWith('Devolución en proceso'));
    expect(mail.text).toContain('mismo medio de pago');
  });

  it('el void responde APPROVED y un instante después la transacción es VOIDED → se consulta y queda Procesada (un solo correo, sin esperar al webhook)', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    const w = wompiFalso(t, { anular: 'tardio' });
    expect((await cancelar(t, t.idCita)).status).toBe(200);
    const dev = (await devs(t.idCita))[0];
    expect(dev).toMatchObject({ estado: 'Procesada', metodo: 'pasarela', nota: 'Anulada en la pasarela' });
    expect(dev.fecha_proceso).not.toBeNull();
    expect(await estadoPago(t)).toBe('Reembolsado');
    expect(w.anulaciones).toBe(1);
    expect(w.consultas).toBeGreaterThanOrEqual(1);
    expect(procesadas(t.correo)).toHaveLength(1);
  });

  it('Wompi aún no la anula (sigue APPROVED) → «Solicitada» (en proceso), NUNCA «Fallida»; la tarea periódica la cierra cuando pasa a VOIDED, una sola vez', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    const w = wompiFalso(t, { anular: 'aun_no' });
    expect((await cancelar(t, t.idCita)).status).toBe(200);
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Solicitada');
    expect(dev.nota).toMatch(/pendiente de confirmación/);
    expect(await estadoPago(t)).toBe('Aprobado');
    expect(procesadas(t.correo)).toHaveLength(0);

    w.estado = 'VOIDED'; // Wompi termina la anulación; el webhook nunca llegó
    const antes = w.anulaciones;
    expect(await conciliarAnulaciones()).toMatchObject({ revisadas: 1, cerradas: 1 });
    expect((await devs(t.idCita))[0]).toMatchObject({ estado: 'Procesada', metodo: 'pasarela' });
    expect(await estadoPago(t)).toBe('Reembolsado');
    expect(w.anulaciones).toBe(antes); // la conciliación solo consulta: nunca pide otro «anular»
    expect(procesadas(t.correo)).toHaveLength(1);
    // Idempotente: otra pasada no la vuelve a tocar ni repite el correo
    expect(await conciliarAnulaciones()).toMatchObject({ revisadas: 0, cerradas: 0 });
    expect(procesadas(t.correo)).toHaveLength(1);
  });

  it('Wompi rechaza el void (422) y la transacción sigue aprobada → «Fallida» con el motivo; reintentar con Wompi ya anulada la cierra SIN enviar otro void', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    const w = wompiFalso(t, { anular: 'rechaza' });
    const r = await cancelar(t, t.idCita);
    expect(r.status).toBe(200); // la cancelación no depende de la pasarela
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Fallida');
    expect(dev.nota).toContain('422');
    expect(await estadoPago(t)).toBe('Aprobado');
    expect(w.anulaciones).toBe(1);

    w.estado = 'VOIDED'; // alguien la anuló desde el panel de Wompi
    const admin = await loginAdmin();
    const re = await reintentar(dev.id_devolucion, admin);
    expect(re.status).toBe(200);
    expect(re.body.estado).toBe('Procesada');
    expect(w.anulaciones).toBe(1); // no se envió un segundo void
    expect(await estadoPago(t)).toBe('Reembolsado');
    expect(procesadas(t.correo)).toHaveLength(1);
    // No se reintenta lo ya procesado
    expect((await reintentar(dev.id_devolucion, admin)).status).toBe(422);
  });

  it('reintentar una «Fallida» que Wompi todavía puede anular: consulta primero y entonces sí envía el void', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    const w = wompiFalso(t, { anular: 'rechaza' });
    await cancelar(t, t.idCita);
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Fallida');
    Object.assign(w, { anular: 'inmediato', anulaciones: 0, consultas: 0 });
    const re = await reintentar(dev.id_devolucion, await loginAdmin());
    expect(re.body.estado).toBe('Procesada');
    expect(w.consultas).toBeGreaterThanOrEqual(1); // preguntó antes de anular
    expect(w.anulaciones).toBe(1);
    // Una devolución manual tampoco se reintenta
    const m = await citaPagada();
    const c = await cancelar(m, m.idCita);
    expect((await reintentar(c.body.devolucion.id_devolucion, await loginAdmin())).status).toBe(422);
  });

  it('el void tarda en responder: sigue siendo una sola anulación y un solo correo, aunque dos personas pulsen «Reintentar» a la vez', async () => {
    const { t, w, dev } = await anulacionPendiente();
    w.demoraMs = 120;
    const admin = await loginAdmin();
    const [a, b] = await Promise.all([reintentar(dev.id_devolucion, admin), reintentar(dev.id_devolucion, admin)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(w.anulaciones).toBe(1); // la segunda orden no repitió el void
    const avisos = [a.body.aviso, b.body.aviso].filter(Boolean);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatch(/ya se está procesando/);
    expect((await devs(t.idCita))[0].estado).toBe('Procesada');
    expect(await estadoPago(t)).toBe('Reembolsado');
    expect(procesadas(t.correo)).toHaveLength(1);
  });

  it('el administrador la cierra a mano justo entre la consulta y el «anular»: no se pide nada a Wompi (no se devuelve dos veces)', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    const w = wompiFalso(t, { anular: 'rechaza' });
    await cancelar(t, t.idCita);
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Fallida');
    Object.assign(w, { anular: 'inmediato', anulaciones: 0, consultas: 0 });
    // El «Reintentar» consulta primero; mientras Wompi contesta, el administrador marca la devolución como hecha a mano.
    w.alConsultar = async () => {
      w.alConsultar = null;
      await query(`UPDATE devolucion SET estado = 'Procesada', metodo = 'manual', nota = 'a mano', fecha_proceso = now() WHERE id_devolucion = $1`, [dev.id_devolucion]);
      await query(`UPDATE pago SET estado = 'Reembolsado' WHERE id_pago = $1`, [t.idPago]);
    };
    const r = await reintentar(dev.id_devolucion, await loginAdmin());
    expect(r.status).toBe(200);
    expect(w.anulaciones).toBe(0);
    expect((await devs(t.idCita))[0]).toMatchObject({ estado: 'Procesada', metodo: 'manual' });
  });

  it('«Marcar como devuelta» mientras la anulación sigue en proceso (Solicitada, Wompi aún no la anula): 409 y no cambia nada', async () => {
    const { t, dev } = await anulacionPendiente();
    const r = await request(app).patch(`/api/v1/devoluciones/${dev.id_devolucion}/devuelta`).set(auth(await loginAdmin())).send({ nota: 'Transferencia manual' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('DEVOLUCION_EN_PROCESO');
    expect((await devs(t.idCita))[0]).toMatchObject({ estado: 'Solicitada', metodo: 'pasarela' });
    expect(await estadoPago(t)).toBe('Aprobado');
    expect(procesadas(t.correo)).toHaveLength(0);
  });

  it('«Marcar como devuelta» mientras el «anular» sigue en vuelo: 409, y la anulación termina sola (un solo correo)', async () => {
    const { t, w, dev } = await anulacionPendiente();
    w.demoraMs = 200;
    const admin = await loginAdmin();
    const marcar = () => request(app).patch(`/api/v1/devoluciones/${dev.id_devolucion}/devuelta`).set(auth(admin)).send({ nota: 'Transferencia manual' });
    const [re, ma] = await Promise.all([reintentar(dev.id_devolucion, admin), (async () => { await dormir(60); return marcar(); })()]);
    expect(re.status).toBe(200);
    expect(ma.status).toBe(409);
    expect(ma.body.error.code).toBe('DEVOLUCION_EN_PROCESO');
    expect(w.anulaciones).toBe(1);
    expect((await devs(t.idCita))[0]).toMatchObject({ estado: 'Procesada', metodo: 'pasarela' });
    expect(procesadas(t.correo)).toHaveLength(1);
  });

  it('dos procesos distintos a la vez (el void y el webhook VOIDED de Wompi) cierran la devolución UNA vez: un solo correo, pago Reembolsado', async () => {
    const { t, w, dev } = await anulacionPendiente();
    w.demoraMs = 80;
    const evento = { referencia: t.ref, estado: 'Rechazado', estado_pasarela: 'VOIDED', id_transaccion: 'tx-demo', monto_centavos: 6000000, moneda: 'COP', checksum: 'void-concurrente-1' };
    const [re, wh] = await Promise.all([reintentar(dev.id_devolucion, await loginAdmin()), aplicarResultado(evento, 'wompi')]);
    expect(re.status).toBe(200);
    expect(['aplicado', 'ya_final']).toContain(wh);
    const fila = (await devs(t.idCita))[0];
    expect(fila.estado).toBe('Procesada');
    expect(await estadoPago(t)).toBe('Reembolsado');
    expect(procesadas(t.correo)).toHaveLength(1);
  });

  it('el void se corta por tiempo pero Wompi SÍ anuló → se pregunta y queda Procesada; si no la anuló queda «Solicitada», nunca «Fallida»', async () => {
    const a = await citaPagada();
    await comoWompi(a);
    wompiFalso(a, { anular: 'cortado' });
    await cancelar(a, a.idCita);
    expect((await devs(a.idCita))[0].estado).toBe('Procesada');
    expect(await estadoPago(a)).toBe('Reembolsado');
    expect(procesadas(a.correo)).toHaveLength(1);

    const b = await citaPagada();
    await comoWompi(b);
    wompiFalso(b, { anular: 'cortado_sin_anular' });
    await cancelar(b, b.idCita);
    const dev = (await devs(b.idCita))[0];
    expect(dev.estado).toBe('Solicitada');
    expect(dev.nota).toMatch(/sin respuesta a tiempo/);
    expect(await estadoPago(b)).toBe('Aprobado');
  });

  it('si Wompi no responde ni al consultar, la devolución queda «Solicitada» y la conciliación no falla ni la toca', async () => {
    const { t, w, dev } = await anulacionPendiente();
    w.consulta = 'caida';
    const r = await conciliarAnulaciones();
    expect(r).toMatchObject({ revisadas: 1, cerradas: 0, vencidas: 0, sin_respuesta: 1 });
    expect((await devs(t.idCita))[0]).toMatchObject({ id_devolucion: dev.id_devolucion, estado: 'Solicitada' });
  });

  it('conciliación: cierra una «Fallida» que en realidad Wompi anuló (el caso de producción) y deja «Fallida» la «Solicitada» que no se confirma pasado el plazo', async () => {
    // A) «Fallida: la pasarela no confirmó la anulación (estado: APPROVED)» pero Wompi ya la tiene VOIDED
    const a = await citaPagada();
    await comoWompi(a);
    const wa = wompiFalso(a, { anular: 'rechaza' });
    await cancelar(a, a.idCita);
    // La nota que dejaba el código anterior ante la respuesta APPROVED de Wompi
    await query(`UPDATE devolucion SET nota = 'La pasarela no confirmó la anulación (estado: APPROVED)' WHERE id_cita = $1`, [a.idCita]);
    expect((await devs(a.idCita))[0].estado).toBe('Fallida');
    enviadosEnPruebas.length = 0;
    wa.estado = 'VOIDED';
    // B) «Solicitada» sin confirmar pasado el plazo
    const b = await citaPagada();
    await comoWompi(b);
    wompiFalso(b, { anular: 'aun_no' });
    await cancelar(b, b.idCita);
    await query(`UPDATE devolucion SET fecha_solicitud = now() - ($2 || ' minutes')::interval WHERE id_cita = $1`, [b.idCita, PLAZO_ANULACION_MIN + 1]);
    // Wompi simulado para ambas (una sola transacción 'tx-demo' en el simulador): cada pago tiene su propia referencia
    await query(`UPDATE pago SET id_transaccion = 'tx-a' WHERE id_pago = $1`, [a.idPago]);
    await query(`UPDATE pago SET id_transaccion = 'tx-b' WHERE id_pago = $1`, [b.idPago]);
    const estados = { 'tx-a': { ref: a.ref, st: 'VOIDED' }, 'tx-b': { ref: b.ref, st: 'APPROVED' } };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const e = estados[decodeURIComponent(String(url).split('/transactions/')[1])];
      return respuesta(200, { data: { id: String(url).split('/transactions/')[1], reference: e.ref, amount_in_cents: 6000000, currency: 'COP', status: e.st, payment_method_type: 'CARD' } });
    });
    const r = await conciliarAnulaciones();
    expect(r).toMatchObject({ revisadas: 2, cerradas: 1, vencidas: 0 });
    expect((await devs(a.idCita))[0]).toMatchObject({ estado: 'Procesada', nota: 'Anulada en la pasarela' });
    expect(await estadoPago(a)).toBe('Reembolsado');
    expect(procesadas(a.correo)).toHaveLength(1);
    // Primera revisión pasado el plazo: solo se marca «segunda revisión»; sigue «Solicitada» y NO se puede devolver a mano todavía.
    const enRevision = (await devs(b.idCita))[0];
    expect(enRevision.estado).toBe('Solicitada');
    expect(enRevision.nota).toMatch(/se vuelve a revisar/);
    const manual = await request(app).patch(`/api/v1/devoluciones/${enRevision.id_devolucion}/devuelta`).set(auth(await loginAdmin())).send({ nota: 'Transferencia manual' });
    expect(manual.status).toBe(409);
    expect(manual.body.error.code).toBe('DEVOLUCION_EN_PROCESO');
    expect(enRevision.nota).toMatch(/primera revisión \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\)/);
    // Dos ejecuciones seguidas (p. ej. un reintento de curl o una ejecución manual) NO bastan: el tiempo entre revisiones lo exige la base.
    expect(await conciliarAnulaciones()).toMatchObject({ cerradas: 0, vencidas: 0 });
    expect((await devs(b.idCita))[0].estado).toBe('Solicitada');
    // Una vuelta del cron después (la primera revisión quedó hace más de MIN_ENTRE_REVISIONES minutos), sigue sin confirmarse: «Fallida».
    await query(`UPDATE devolucion SET nota = regexp_replace(nota, 'primera revisión [0-9T:Z-]+', 'primera revisión 2020-01-01T00:00:00Z') WHERE id_devolucion = $1`, [enRevision.id_devolucion]);
    expect(await conciliarAnulaciones()).toMatchObject({ cerradas: 0, vencidas: 1 });
    const devB = (await devs(b.idCita))[0];
    expect(devB.estado).toBe('Fallida');
    expect(devB.nota).toMatch(/no confirmó la anulación/);
    expect(await estadoPago(b)).toBe('Aprobado');
  });

  it('un reintento reinicia el plazo: una devolución vieja que sigue sin anularse NO pasa a «Fallida» en la revisión siguiente (no se puede devolver a mano mientras tanto)', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    const w = wompiFalso(t, { anular: 'rechaza' });
    await cancelar(t, t.idCita);
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Fallida');
    await query(`UPDATE devolucion SET fecha_solicitud = now() - ($2 || ' minutes')::interval WHERE id_devolucion = $1`, [dev.id_devolucion, PLAZO_ANULACION_MIN + 120]);
    Object.assign(w, { anular: 'aun_no', anulaciones: 0, consultas: 0 });
    const admin = await loginAdmin();
    // El administrador reintenta: Wompi responde APPROVED y sigue APPROVED → «Solicitada» (en proceso).
    const re = await reintentar(dev.id_devolucion, admin);
    expect(re.status).toBe(200);
    expect(w.anulaciones).toBe(1);
    expect((await devs(t.idCita))[0].estado).toBe('Solicitada');
    // Primera vuelta del cron: ya pasó el plazo desde la solicitud, pero solo se marca «segunda revisión».
    expect(await conciliarAnulaciones()).toMatchObject({ vencidas: 0 });
    expect((await devs(t.idCita))[0].estado).toBe('Solicitada');
    const marcar = () => request(app).patch(`/api/v1/devoluciones/${dev.id_devolucion}/devuelta`).set(auth(admin)).send({ nota: 'Transferencia manual' });
    expect((await marcar()).status).toBe(409);
    // Otro intento (reintentar) reemplaza la nota: el plazo vuelve a empezar y la siguiente vuelta del cron NO la deja «Fallida».
    expect((await reintentar(dev.id_devolucion, admin)).status).toBe(200);
    expect(await conciliarAnulaciones()).toMatchObject({ vencidas: 0 });
    expect((await devs(t.idCita))[0].estado).toBe('Solicitada');
    expect((await marcar()).status).toBe(409);
    // Y si Wompi la anula después de todo, se cierra sola y una sola vez.
    w.estado = 'VOIDED';
    expect(await conciliarAnulaciones()).toMatchObject({ cerradas: 1 });
    expect((await devs(t.idCita))[0].estado).toBe('Procesada');
    expect(procesadas(t.correo)).toHaveLength(1);
  });

  it('la tarea periódica (procesarRecordatorios) concilia las devoluciones y, si Wompi no responde, los recordatorios no se detienen', async () => {
    const { t, w } = await anulacionPendiente();
    w.estado = 'VOIDED';
    const ok = await procesarRecordatorios({});
    expect(ok.devoluciones).toMatchObject({ revisadas: 1, cerradas: 1 });
    expect((await devs(t.idCita))[0].estado).toBe('Procesada');

    const otra = await anulacionPendiente();
    otra.w.consulta = 'caida';
    const caida = await procesarRecordatorios({});
    expect(caida.cita24h).toBeDefined();
    expect(caida.salud).toBeDefined();
    expect(caida.devoluciones).toMatchObject({ revisadas: 1, cerradas: 0, sin_respuesta: 1 });
  });

  it('la transacción consultada debe ser la del pago: otra referencia u otro monto → «Fallida» («no coincide»), nunca se cierra', async () => {
    const a = await citaPagada();
    await comoWompi(a);
    const wa = wompiFalso(a, { anular: 'tardio' });
    wa.referencia = 'PC-DE-OTRO-PAGO';
    await cancelar(a, a.idCita);
    expect((await devs(a.idCita))[0]).toMatchObject({ estado: 'Fallida' });
    expect((await devs(a.idCita))[0].nota).toMatch(/no coincide con este pago/);
    expect(await estadoPago(a)).toBe('Aprobado');
    expect(procesadas(a.correo)).toHaveLength(0);

    const b = await citaPagada();
    await comoWompi(b);
    const wb = wompiFalso(b, { anular: 'tardio' });
    wb.monto = 100;
    await cancelar(b, b.idCita);
    expect((await devs(b.idCita))[0].estado).toBe('Fallida');
    expect(await estadoPago(b)).toBe('Aprobado');
  });

  it('con otra pasarela o sin transacción no se llama a Wompi (intentarAutomatica no tiene efecto)', async () => {
    const t = await citaPagada();
    const c = await cancelar(t, t.idCita); // simulada → cola manual
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await intentarAutomatica(c.body.devolucion.id_devolucion)).toBe('sin_efecto');
    expect(f).not.toHaveBeenCalled();
  });

  describe('Qué revisa la conciliación y en qué orden', () => {
    /** Añade a una devolución pendiente `n` más, cada una con su pago y su transacción, sin repetir la reserva por la API. */
    async function copias(n, { estado, hace }) {
      const { t } = await anulacionPendiente();
      const base = (await devs(t.idCita))[0];
      for (let i = 0; i < n; i += 1) {
        const marca = `copia-${base.id_devolucion}-${i}`;
        // El pago copiado queda «Rechazado» para no contar como segundo cobro de la cita: la conciliación no mira ese estado.
        const pago = await query(
          `INSERT INTO pago (id_cita, valor, medio_pago, estado, referencia, proveedor, expira_en, es_prueba, id_transaccion)
           SELECT id_cita, valor, medio_pago, 'Rechazado', $2, proveedor, expira_en, es_prueba, $2 FROM pago WHERE id_pago = $1 RETURNING id_pago`,
          [t.idPago, marca]);
        await query(
          `INSERT INTO devolucion (id_pago, monto, estado, metodo, motivo, fecha_solicitud)
           VALUES ($1, $2, $3, 'pasarela', 'prueba', now() - $4::interval)`, [pago.rows[0].id_pago, base.monto, estado, hace]);
      }
      return { t, base };
    }
    /** Espía de `fetch` sin las llamadas que ya hizo la preparación del caso. */
    const espiar = () => { const f = vi.spyOn(globalThis, 'fetch'); f.mockClear(); return f; };
    const envejecer = (id, hace) => query('UPDATE devolucion SET fecha_solicitud = now() - $2::interval WHERE id_devolucion = $1', [id, hace]);
    const consultadas = (f) => f.mock.calls.map((c) => decodeURIComponent(String(c[0]).split('/transactions/')[1]));

    it('10 «Fallida» recientes no dejan fuera a una «Solicitada» antigua: va primero', async () => {
      const { base } = await copias(10, { estado: 'Fallida', hace: '1 minute' });
      await envejecer(base.id_devolucion, '10 days');
      const f = espiar().mockResolvedValue(respuesta(503, {}));
      expect(await conciliarAnulaciones()).toMatchObject({ revisadas: 10, sin_respuesta: 10 });
      expect(consultadas(f)[0]).toBe('tx-demo');
    });

    it('una «Solicitada» de más de 30 días se revisa; una «Fallida» de más de 30 días no', async () => {
      const { base } = await copias(1, { estado: 'Fallida', hace: '45 days' });
      await envejecer(base.id_devolucion, '45 days');
      const f = espiar().mockResolvedValue(respuesta(503, {}));
      expect(await conciliarAnulaciones()).toMatchObject({ revisadas: 1 });
      expect(consultadas(f)).toEqual(['tx-demo']);
    });

    it('varias «Solicitada» sin respuesta no impiden que otra se revise en pasadas siguientes', async () => {
      const { base } = await copias(3, { estado: 'Solicitada', hace: '2 days' });
      // La original queda en medio (ni la más antigua ni la más reciente): con un orden fijo por antigüedad nunca le tocaría.
      await envejecer(base.id_devolucion, '5 days');
      await query(`UPDATE devolucion SET fecha_solicitud = now() - interval '9 days' WHERE id_devolucion = (SELECT max(id_devolucion) FROM devolucion)`);
      const f = espiar().mockRejectedValue(new TypeError('fetch failed'));
      // Sin azar ni tiempos: una sola por pasada, y el punto de partida recorre por turnos las 4 posiciones.
      const azar = ajustes.azar;
      let turno = 0;
      ajustes.azar = () => (turno++ % 8) / 8; // dos sorteos por pasada («Solicitada» y «Fallida»): 0/4, 1/4, 2/4, 3/4
      try {
        for (let i = 0; i < 4; i += 1) await conciliarAnulaciones({ limite: 1 });
      } finally { ajustes.azar = azar; }
      expect(new Set(consultadas(f)).size).toBe(4); // las cuatro, incluida la original
      expect(consultadas(f)).toContain('tx-demo');
    });

    it('un pago del otro modo (real frente a pruebas) no se consulta', async () => {
      const { t } = await anulacionPendiente();
      await query('UPDATE pago SET es_prueba = $2 WHERE id_pago = $1', [t.idPago, !env.pagos.modoPrueba]);
      const f = espiar().mockResolvedValue(respuesta(404, {}));
      expect(await conciliarAnulaciones()).toMatchObject({ revisadas: 0 });
      expect(f).not.toHaveBeenCalled();
    });

    it('404 frente a tiempo agotado: solo el 404 acaba en «Fallida» (tras las dos revisiones) y tampoco deja marcarla a mano', async () => {
      const { t, dev } = await anulacionPendiente();
      await envejecer(dev.id_devolucion, `${PLAZO_ANULACION_MIN + 5} minutes`);
      const atrasarRevision = () => query(`UPDATE devolucion SET nota = regexp_replace(nota, 'primera revisión [0-9T:Z-]+', 'primera revisión 2020-01-01T00:00:00Z') WHERE id_devolucion = $1`, [dev.id_devolucion]);
      for (const fallo of [() => Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), async () => respuesta(429, {}), async () => respuesta(500, {})]) {
        vi.spyOn(globalThis, 'fetch').mockImplementation(fallo);
        expect(await conciliarAnulaciones()).toMatchObject({ sin_respuesta: 1, vencidas: 0 });
      }
      expect((await devs(t.idCita))[0].estado).toBe('Solicitada');
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta(404, { error: { type: 'NOT_FOUND_ERROR' } }));
      expect(await conciliarAnulaciones()).toMatchObject({ sin_respuesta: 0, vencidas: 0 });
      expect((await devs(t.idCita))[0].estado).toBe('Solicitada');
      await atrasarRevision();
      expect(await conciliarAnulaciones()).toMatchObject({ vencidas: 1 });
      const fila = (await devs(t.idCita))[0];
      expect(fila.estado).toBe('Fallida');
      expect(fila.nota).toMatch(/transacción no existe/);
      const r = await request(app).patch(`/api/v1/devoluciones/${dev.id_devolucion}/devuelta`).set(auth(await loginAdmin())).send({ nota: 'Transferencia manual' });
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('TRANSACCION_NO_ENCONTRADA');
      expect(await estadoPago(t)).toBe('Aprobado');
    });
  });

  describe('«Marcar como devuelta» de un pago de tarjeta en Wompi', () => {
    const marcar = (id, token, nota = 'Devuelto desde el panel de Wompi') => request(app).patch(`/api/v1/devoluciones/${id}/devuelta`).set(auth(token)).send({ nota });
    /** Devolución «Fallida» de un pago de Wompi que sigue aprobado. */
    async function fallida() {
      const t = await citaPagada();
      await comoWompi(t);
      const w = wompiFalso(t, { anular: 'rechaza' });
      await cancelar(t, t.idCita);
      const dev = (await devs(t.idCita))[0];
      expect(dev.estado).toBe('Fallida');
      Object.assign(w, { anular: 'inmediato', anulaciones: 0, consultas: 0 });
      return { t, w, dev };
    }

    it('Wompi ya la anuló (VOIDED): se cierra, se avisa que no se devuelva otra vez y el cliente recibe un solo correo', async () => {
      const { t, w, dev } = await fallida();
      w.estado = 'VOIDED';
      enviadosEnPruebas.length = 0;
      const r = await marcar(dev.id_devolucion, await loginAdmin());
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ estado: 'Procesada', metodo: 'pasarela' });
      expect(r.body.aviso).toMatch(/Wompi ya había devuelto este dinero/);
      expect(r.body.aviso).toMatch(/no lo devuelvas otra vez/);
      expect(await estadoPago(t)).toBe('Reembolsado');
      expect(procesadas(t.correo)).toHaveLength(1);
      expect(w.anulaciones).toBe(0);
      // Marcarla otra vez se rechaza
      expect((await marcar(dev.id_devolucion, await loginAdmin())).status).toBe(409);
      expect(procesadas(t.correo)).toHaveLength(1);
    });

    it('Wompi no responde: no se marca como devuelta y se pide intentarlo más tarde (503)', async () => {
      const { t, w, dev } = await fallida();
      w.consulta = 'caida';
      const r = await marcar(dev.id_devolucion, await loginAdmin());
      expect(r.status).toBe(503);
      expect(r.body.error.code).toBe('PASARELA_NO_RESPONDE');
      expect(r.body.error.message).toMatch(/inténtalo de nuevo/);
      expect((await devs(t.idCita))[0].estado).toBe('Fallida');
      expect(await estadoPago(t)).toBe('Aprobado');
      expect(procesadas(t.correo)).toHaveLength(0);
    });

    it('Wompi confirma que NO la anuló: sí se puede marcar como devuelta a mano', async () => {
      const { t, dev } = await fallida();
      const r = await marcar(dev.id_devolucion, await loginAdmin(), 'Transferencia manual');
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ estado: 'Procesada', metodo: 'manual', nota: 'Transferencia manual' });
      expect(r.body.aviso).toBeUndefined();
      expect(await estadoPago(t)).toBe('Reembolsado');
      expect(procesadas(t.correo)).toHaveLength(1);
    });

    it('la transacción que informa Wompi no es la de este pago: 422 TRANSACCION_NO_COINCIDE y no se marca', async () => {
      const { t, w, dev } = await fallida();
      w.referencia = 'PC-OTRO';
      const r = await marcar(dev.id_devolucion, await loginAdmin());
      expect(r.status).toBe(422);
      expect(r.body.error.code).toBe('TRANSACCION_NO_COINCIDE');
      expect((await devs(t.idCita))[0].estado).toBe('Fallida');
    });
  });
});

describe('Cierre verificado, y modo de prueba frente a modo real', () => {
  const respuesta = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const comoWompi = (t, tx = `tx-${t.idPago}`) => query(`UPDATE pago SET proveedor = 'wompi', medio_pago = 'Tarjeta', id_transaccion = $2 WHERE id_pago = $1`, [t.idPago, tx]);
  const otroModo = (t) => query('UPDATE pago SET es_prueba = $2 WHERE id_pago = $1', [t.idPago, !env.pagos.modoPrueba]);
  const estadoPago = async (t) => (await query('SELECT estado FROM pago WHERE id_pago = $1', [t.idPago])).rows[0].estado;
  const cerrar = (id, token, body = { confirmo: true, nota: 'Revisé el panel: el dinero llegó una sola vez' }) =>
    request(app).patch(`/api/v1/devoluciones/${id}/cierre-verificado`).set(auth(token)).send(body);
  /** Espía de `fetch` que responde siempre lo mismo y olvida las llamadas anteriores. */
  const wompiResponde = (impl) => { const f = vi.spyOn(globalThis, 'fetch'); f.mockClear(); return f.mockImplementation(impl); };
  const no404 = async () => respuesta(404, { error: { type: 'NOT_FOUND_ERROR' } });
  const transaccion = (t, cambios = {}) => async () => respuesta(200, { data: {
    id: `tx-${t.idPago}`, reference: t.ref, amount_in_cents: 6000000, currency: 'COP', status: 'APPROVED', payment_method_type: 'CARD', ...cambios } });

  /** Devolución automática de un pago de Wompi que Wompi rechazó anular: «Fallida». */
  async function fallida() {
    ajustes.esperaConsultaMs = 0;
    const t = await citaPagada();
    await comoWompi(t);
    wompiResponde(async (url, init = {}) => (init.method === 'POST' ? respuesta(422, {}) : transaccion(t)()));
    await cancelar(t, t.idCita);
    const dev = (await devs(t.idCita))[0];
    expect(dev.estado).toBe('Fallida');
    return { t, dev };
  }

  it('con 404 (o transacción que no coincide) se cierra, con quién, cuándo, la nota, un correo y el evento de seguridad', async () => {
    const admin = await loginAdmin();
    for (const [impl, motivo] of [[null, /no encontrada/], ['otra', /no coincide/]]) {
      const { t, dev } = await fallida();
      const f = wompiResponde(impl ? transaccion(t, { reference: 'OTRA-REFERENCIA' }) : no404);
      enviadosEnPruebas.length = 0;
      const r = await cerrar(dev.id_devolucion, admin);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ estado: 'Procesada', metodo: 'manual' });
      expect(r.body.nota).toMatch(motivo);
      expect(r.body.nota).toContain('el dinero llegó una sola vez');
      const fila = (await devs(t.idCita))[0];
      expect(fila.id_procesa).not.toBeNull();
      expect(fila.fecha_proceso).not.toBeNull();
      expect(await estadoPago(t)).toBe('Reembolsado');
      expect(asuntos(t.correo).filter((a) => a.startsWith('Devolución procesada'))).toHaveLength(1);
      expect(f.mock.calls.every((c) => !String(c[0]).endsWith('/void'))).toBe(true);
      expect((await cerrar(dev.id_devolucion, admin)).status).toBe(409);
    }
  });

  it('la API exige la confirmación expresa y la nota, y solo el administrador', async () => {
    const { t, dev } = await fallida();
    wompiResponde(no404);
    const admin = await loginAdmin();
    for (const body of [{ nota: 'Revisé el panel de Wompi' }, { confirmo: false, nota: 'Revisé el panel de Wompi' }, { confirmo: 'true', nota: 'Revisé el panel de Wompi' }, { confirmo: true }, { confirmo: true, nota: '   ' }]) {
      expect((await cerrar(dev.id_devolucion, admin, body)).status).toBe(400);
    }
    expect((await cerrar(dev.id_devolucion, t.token)).status).toBe(403);
    expect((await devs(t.idCita))[0].estado).toBe('Fallida');
  });

  it('nunca con timeout, red, 401, 403, 429, 5xx ni una respuesta a medias; tampoco si Wompi sí la encuentra', async () => {
    const { t, dev } = await fallida();
    const admin = await loginAdmin();
    const fallos = [
      async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); },
      async () => { throw new TypeError('fetch failed'); },
      ...[401, 403, 429, 500, 503].map((s) => async () => respuesta(s, {})),
      async () => respuesta(200, { data: { id: 'x' } }),
    ];
    for (const fallo of fallos) {
      wompiResponde(fallo);
      const r = await cerrar(dev.id_devolucion, admin);
      expect([r.status, r.body.error.code]).toEqual([503, 'PASARELA_NO_RESPONDE']);
    }
    wompiResponde(transaccion(t));
    const r = await cerrar(dev.id_devolucion, admin);
    expect([r.status, r.body.error.code]).toEqual([422, 'CIERRE_VERIFICADO_NO_PERMITIDO']);
    expect((await devs(t.idCita))[0].estado).toBe('Fallida');
    expect(await estadoPago(t)).toBe('Aprobado');
  });

  it('nunca con «Solicitada»; y si Wompi dice VOIDED se cierra por el camino automático', async () => {
    const { t, dev } = await fallida();
    const admin = await loginAdmin();
    await query(`UPDATE devolucion SET estado = 'Solicitada' WHERE id_devolucion = $1`, [dev.id_devolucion]);
    const f = wompiResponde(no404);
    const r = await cerrar(dev.id_devolucion, admin);
    expect([r.status, r.body.error.code]).toEqual([409, 'DEVOLUCION_EN_PROCESO']);
    expect(f).not.toHaveBeenCalled();
    await query(`UPDATE devolucion SET estado = 'Fallida' WHERE id_devolucion = $1`, [dev.id_devolucion]);
    wompiResponde(transaccion(t, { status: 'VOIDED' }));
    const ok = await cerrar(dev.id_devolucion, admin);
    expect(ok.body).toMatchObject({ estado: 'Procesada', metodo: 'pasarela' });
    expect(ok.body.aviso).toMatch(/no lo devuelvas otra vez/);
  });

  it('«Reintentar anulación» no envía el «anular» si la consulta da 404 o no coincide', async () => {
    const admin = await loginAdmin();
    for (const impl of [no404, null]) {
      const { t, dev } = await fallida();
      const f = wompiResponde(impl ?? transaccion(t, { amount_in_cents: 1 }));
      const r = await request(app).post(`/api/v1/devoluciones/${dev.id_devolucion}/reintentar`).set(auth(admin));
      expect(r.status).toBe(200);
      expect(r.body.estado).toBe('Fallida');
      expect(f.mock.calls.filter((c) => String(c[0]).endsWith('/void'))).toHaveLength(0);
    }
  });

  it('la lista y el resumen muestran solo el modo activo, y ninguna acción toca una devolución del otro', async () => {
    const { t, dev } = await fallida();
    const admin = await loginAdmin();
    const resumen = async () => (await request(app).get('/api/v1/devoluciones/resumen').set(auth(admin))).body.pendientes;
    const enLista = async () => (await request(app).get('/api/v1/devoluciones').set(auth(admin))).body.some((d) => d.id_devolucion === dev.id_devolucion);
    const antes = await resumen();
    expect(await enLista()).toBe(true);
    await otroModo(t);
    expect(await resumen()).toBe(antes - 1);
    expect(await enLista()).toBe(false);
    const f = wompiResponde(no404);
    const base = `/api/v1/devoluciones/${dev.id_devolucion}`;
    for (const r of [
      await request(app).patch(`${base}/devuelta`).set(auth(admin)).send({ nota: 'Transferencia' }),
      await request(app).post(`${base}/reintentar`).set(auth(admin)),
      await cerrar(dev.id_devolucion, admin),
    ]) expect([r.status, r.body.error.code]).toEqual([422, 'DEVOLUCION_OTRO_MODO']);
    expect(await intentarAutomatica(dev.id_devolucion)).toBe('sin_efecto');
    expect(f).not.toHaveBeenCalled();
    expect(await estadoPago(t)).toBe('Aprobado');
    expect((await devs(t.idCita))[0].estado).toBe('Fallida');
  });

  it('cancelar una cita pagada en el otro modo funciona sin llamar a Wompi', async () => {
    const t = await citaPagada();
    await comoWompi(t);
    await otroModo(t);
    const f = wompiResponde(no404);
    expect((await cancelar(t, t.idCita)).status).toBe(200);
    expect(f).not.toHaveBeenCalled();
    expect((await devs(t.idCita))[0]).toMatchObject({ estado: 'Pendiente manual', metodo: 'manual' });
  });
});
