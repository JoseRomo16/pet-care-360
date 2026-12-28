import { describe, it, expect, afterAll, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginPersonal, agendar, llegaElDiaDe, diaAtendible, congelarAhora } from './helpers.js';
import { closePool, pool, query } from '../src/config/db.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';
import { env } from '../src/config/env.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';

// QA PR C («roles conectados»): P2-1 a P2-5 y P2-7. Seed: servicio 1 = consulta (40 min, veterinario), 3 = baño (estilista);
// personal 1 = Carlos (veterinario), 2 = Diana (estilista). Cada escenario usa un día propio, lejano, para no chocar con otros archivos.
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (m, ruta, token) => { const r = request(app)[m](`/api/v1${ruta}`); return token ? r.set(auth(token)) : r; };
const asuntos = (para) => enviadosEnPruebas.filter((m) => m.to === para).map((m) => m.subject);

const DIAS = [];
for (let d = 700; DIAS.length < 120; d += 1) { const f = diaAtendible(d); if (!DIAS.includes(f)) DIAS.push(f); }
let siguiente = 0;
const dia = () => DIAS[siguiente++];

let admin;
let carlos;
const profesionalesCreados = [];
let seq = 0;
const unico = () => `${Date.now()}${(seq += 1)}`.slice(-9);

/** Profesional con cuenta creado por el administrador; con `activar` fija su clave (queda asignable). */
async function crearProfesional({ cargo = 'Médico veterinario', conCuenta = true, activar = false } = {}) {
  const u = unico();
  const r = await api('post', '/personal', admin).send({
    numero_documento: u, nombres: 'Prueba', apellidos: `Roles${u.slice(-4)}`, cargo, telefono: '3001234567',
    correo: `rol_${u}@demo.co`, ...(cargo === 'Médico veterinario' ? { tarjeta_profesional: `TP-${u}` } : {}),
    ...(conCuenta ? { cuenta: { direccion: 'Calle 1', ciudad: 'Pasto', autoriza_datos: true } } : {}),
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  profesionalesCreados.push(r.body.id_personal);
  const correo = `rol_${u}@demo.co`;
  let token = null;
  if (conCuenta && activar) {
    expect((await api('post', '/auth/activar').send({ token: r.body.token_dev, contrasena: 'ClavePropia9' })).status).toBe(200);
    token = (await api('post', '/auth/login').send({ correo, contrasena: 'ClavePropia9' })).body.token;
  }
  return { id: r.body.id_personal, correo, tokenActivacion: r.body.token_dev, token, nombre: `Prueba Roles${u.slice(-4)}` };
}

/** Cliente con mascota y una cita de consulta con Carlos a las 10:00 de un día propio. */
async function escenario({ hora = '10:00', personal = 1, servicio = 1 } = {}) {
  const { token, usuario } = await registrarCliente();
  const m = await api('post', '/mascotas', token).send({ nombre: 'Rocky', especie: 'Canino', sexo: 'M', condiciones_medicas: 'Alergia a la penicilina' });
  expect(m.status, JSON.stringify(m.body)).toBe(201);
  const fecha = dia();
  const cita = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: servicio, id_personal: personal, fecha, hora_inicio: hora });
  expect(cita.status, JSON.stringify(cita.body)).toBe(201);
  return { token, correo: usuario.correo, idMascota: m.body.id_mascota, idCita: cita.body.id_cita, fecha, hora };
}
const estado = async (id) => (await query('SELECT estado, id_personal, no_puede_motivo, no_puede_en FROM cita WHERE id_cita = $1', [id])).rows[0];
const patchEstado = (token, id, e, extra = {}) => api('patch', `/citas/${id}/estado`, token).send({ estado: e, ...extra });

beforeAll(async () => {
  admin = await loginAdmin();
  carlos = await loginPersonal();
});
beforeEach(() => { enviadosEnPruebas.length = 0; env.adminAvisosCorreo = ''; });
afterAll(async () => {
  env.adminAvisosCorreo = '';
  // La base se comparte: los profesionales de esta prueba no deben seguir recibiendo visitas en las demás.
  if (profesionalesCreados.length > 0) {
    await query(`UPDATE usuario SET estado = 'Inactivo' WHERE id_usuario IN (SELECT id_usuario FROM personal WHERE id_personal = ANY($1) AND id_usuario IS NOT NULL)`, [profesionalesCreados]);
    await query(`UPDATE personal SET estado = 'Inactivo' WHERE id_personal = ANY($1)`, [profesionalesCreados]);
  }
  await closePool();
});

describe('P2-1 · el comprobante del pago dice quién atenderá', () => {
  it('el pago de una atención devuelve el nombre del profesional y la cita queda «Programada», no «Confirmada»', async () => {
    const { token } = await registrarCliente();
    const m = await api('post', '/mascotas', token).send({ nombre: 'Solo', especie: 'Canino', sexo: 'M' });
    const fecha = dia();
    const r = await api('post', '/pagos/checkout-cita', token).send({
      id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, medio_pago: 'Tarjeta', fecha, hora_inicio: '14:00' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect((await api('post', `/pagos/${r.body.pago.referencia}/simular`, token).send({ resultado: 'aprobado' })).status).toBe(200);
    const pago = await api('get', `/pagos/${r.body.pago.referencia}`, token);
    expect(pago.body).toMatchObject({ estado: 'Aprobado', tipo: 'cita', estado_cita: 'Programada' });
    expect(pago.body.profesional).toMatch(/^Carlos /);
    const lista = await api('get', '/pagos', token);
    expect(lista.body[0].profesional).toMatch(/^Carlos /);
  });
});

describe('P2-2 · avisos al cliente cuando el profesional confirma y cuando la visita termina', () => {
  it('al confirmar llega un correo con el nombre del profesional; confirmar de nuevo no lo repite', async () => {
    const e = await escenario();
    enviadosEnPruebas.length = 0;
    expect((await patchEstado(carlos, e.idCita, 'Confirmada')).status).toBe(200);
    const mails = enviadosEnPruebas.filter((m) => m.to === e.correo);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toMatch(/Carlos confirmó tu visita/);
    expect(mails[0].text).toContain(`/cliente/citas/${e.idCita}`);
    // Una segunda confirmación es un error de estado y no manda otro correo.
    expect((await patchEstado(carlos, e.idCita, 'Confirmada')).status).toBe(422);
    expect(enviadosEnPruebas.filter((m) => m.to === e.correo)).toHaveLength(1);
  });

  it('si el cliente reprograma, la visita vuelve a «Programada» y la nueva confirmación se vuelve a avisar', async () => {
    const e = await escenario();
    await patchEstado(carlos, e.idCita, 'Confirmada');
    const otraFecha = dia();
    const rp = await api('patch', `/citas/${e.idCita}/reprogramar`, e.token).send({ fecha: otraFecha, hora: '10:00' });
    expect(rp.status, JSON.stringify(rp.body)).toBe(200);
    enviadosEnPruebas.length = 0;
    // Carlos sigue libre en el nuevo horario, así que la conserva; vuelve a «Programada» y debe reconfirmarla.
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Programada', id_personal: 1 });
    expect((await patchEstado(carlos, e.idCita, 'Confirmada')).status).toBe(200);
    expect(asuntos(e.correo).filter((s) => /confirmó tu visita/.test(s))).toHaveLength(1);
  });

  it('al terminar la visita llega el resumen con la invitación a calificar, una sola vez, también si luego registra el tratamiento', async () => {
    const e = await escenario();
    await patchEstado(carlos, e.idCita, 'Confirmada');
    await llegaElDiaDe(e.idCita);
    enviadosEnPruebas.length = 0;
    expect((await patchEstado(carlos, e.idCita, 'Realizada')).status).toBe(200);
    const mails = enviadosEnPruebas.filter((m) => m.to === e.correo);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toMatch(/Terminó la visita de Rocky/);
    expect(mails[0].text).toContain('Carlos');
    expect(mails[0].text).toContain(`/cliente/citas/${e.idCita}`);
    const t = await api('post', `/citas/${e.idCita}/tratamiento`, carlos).send({ tipo_tratamiento: 'Consulta', descripcion: 'Todo bien' });
    expect(t.status).toBe(201);
    expect(enviadosEnPruebas.filter((m) => m.to === e.correo)).toHaveLength(1);
  });

  it('respeta la preferencia del cliente: sin avisos de cita no recibe ni la confirmación ni el cierre', async () => {
    const e = await escenario();
    await api('patch', '/perfil/preferencias', e.token).send({ correo_recordatorio_cita: false });
    await patchEstado(carlos, e.idCita, 'Confirmada');
    await llegaElDiaDe(e.idCita);
    await patchEstado(carlos, e.idCita, 'Realizada');
    expect(asuntos(e.correo).filter((s) => /confirmó|Terminó la visita/.test(s))).toEqual([]);
  });
});

describe('P2-3 · «No puedo atenderla»: el profesional avisa a la administración, sin decidir por ella', () => {
  it('guarda el motivo, no cambia el estado, no avisa al cliente y avisa al administrador', async () => {
    env.adminAvisosCorreo = 'avisos-admin@demo.co';
    const e = await escenario();
    enviadosEnPruebas.length = 0;
    const r = await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Tengo una urgencia familiar <b>ese día</b>' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ estado: 'Programada', no_puede_motivo: 'Tengo una urgencia familiar <b>ese día</b>' });
    expect(r.body.no_puede_en).toBeTruthy();
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Programada', id_personal: 1 });
    // El cliente no se entera: ni correo ni dato en su cita o su lista.
    expect(enviadosEnPruebas.filter((m) => m.to === e.correo)).toHaveLength(0);
    const delCliente = await api('get', `/citas/${e.idCita}`, e.token);
    expect(delCliente.body).not.toHaveProperty('no_puede_motivo');
    expect(delCliente.body).not.toHaveProperty('no_puede_en');
    const listaCliente = await api('get', '/citas', e.token);
    expect(listaCliente.body[0]).not.toHaveProperty('no_puede_en');
    // La administración recibe el correo (con el motivo escapado) y lo ve en la cita y en la lista.
    const aAdmin = enviadosEnPruebas.filter((m) => m.to === 'avisos-admin@demo.co');
    expect(aAdmin).toHaveLength(1);
    expect(aAdmin[0].subject).toMatch(/no puede atender/);
    expect(aAdmin[0].html).not.toContain('<b>ese día</b>');
    expect(aAdmin[0].html).toContain('&lt;b&gt;');
    expect(aAdmin[0].text).toContain(`/admin/citas/${e.idCita}`);
    const det = await api('get', `/citas/${e.idCita}`, admin);
    expect(det.body.no_puede_motivo).toContain('urgencia familiar');
    const lista = await api('get', '/citas', admin).query({ fecha: e.fecha });
    expect(lista.body.find((c) => c.id_cita === e.idCita).no_puede_en).toBeTruthy();
  });

  it('sin correo de administración configurado igual queda registrado y visible; no falla', async () => {
    const e = await escenario();
    enviadosEnPruebas.length = 0;
    const r = await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Me enfermé, no podré ir' });
    expect(r.status).toBe(200);
    expect(enviadosEnPruebas).toHaveLength(0); // ni al cliente ni a nadie: no hay correo de administración configurado
    expect((await estado(e.idCita)).no_puede_motivo).toBe('Me enfermé, no podré ir');
  });

  it('doble clic o solicitudes simultáneas: un solo aviso y un solo correo; el segundo recibe 409', async () => {
    env.adminAvisosCorreo = 'avisos-admin@demo.co';
    const e = await escenario();
    enviadosEnPruebas.length = 0;
    const [a, b] = await Promise.all([
      api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Primer motivo válido' }),
      api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Segundo motivo válido' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const perdedor = a.status === 409 ? a : b;
    expect(perdedor.body.error.code).toBe('YA_AVISADO');
    expect(enviadosEnPruebas.filter((m) => m.to === 'avisos-admin@demo.co')).toHaveLength(1);
    // El motivo guardado es el del que ganó, no una mezcla.
    const guardado = (await estado(e.idCita)).no_puede_motivo;
    expect(['Primer motivo válido', 'Segundo motivo válido']).toContain(guardado);
  });

  it('permisos: solo el profesional asignado; ni el cliente, ni el administrador, ni otro profesional', async () => {
    const e = await escenario();
    const diana = await loginPersonal('diana.estetica@vetsur.co');
    const motivo = { motivo: 'No podré ir esa hora' };
    expect((await api('post', `/citas/${e.idCita}/no-puedo`, diana).send(motivo)).status).toBe(404); // cita ajena: no existe para ella
    expect((await api('post', `/citas/${e.idCita}/no-puedo`, e.token).send(motivo)).status).toBe(403);
    expect((await api('post', `/citas/${e.idCita}/no-puedo`, admin).send(motivo)).status).toBe(403);
    expect((await api('post', `/citas/${e.idCita}/no-puedo`).send(motivo)).status).toBe(401);
    expect((await estado(e.idCita)).no_puede_en).toBeNull();
  });

  it('validación: el motivo es obligatorio (mínimo 5 letras, máximo 500) y no admite campos de más', async () => {
    const e = await escenario();
    for (const cuerpo of [{}, { motivo: '' }, { motivo: '   ' }, { motivo: 'abc' }, { motivo: 'x'.repeat(501) }, { motivo: 'Motivo válido', estado: 'Cancelada' }]) {
      const r = await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send(cuerpo);
      expect(r.status, JSON.stringify(cuerpo).slice(0, 40)).toBe(400);
    }
    expect((await estado(e.idCita)).no_puede_en).toBeNull();
  });

  it('solo en visitas abiertas: una cancelada o realizada responde 422 y no deja nada guardado', async () => {
    const e = await escenario();
    expect((await patchEstado(admin, e.idCita, 'Cancelada', { nota: 'Pruebas' })).status).toBe(200);
    const r = await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Ya no importa' });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('ESTADO_INVALIDO');
    expect((await estado(e.idCita)).no_puede_en).toBeNull();
  });

  it('si el profesional (o la administración) confirma la visita, el aviso queda resuelto', async () => {
    const e = await escenario();
    await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Creí que no podría' });
    expect((await patchEstado(admin, e.idCita, 'Confirmada')).status).toBe(200);
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Confirmada', no_puede_motivo: null, no_puede_en: null });
  });

  it('si la administración resuelve el caso moviendo la visita a otro horario, el aviso (que era de ese horario) se retira', async () => {
    const e = await escenario();
    await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Ese día tengo otra cosa' });
    expect((await estado(e.idCita)).no_puede_en).toBeTruthy();
    const rp = await api('patch', `/citas/${e.idCita}/reprogramar`, admin).send({ fecha: dia(), hora: '10:00' });
    expect(rp.status, JSON.stringify(rp.body)).toBe(200);
    expect(await estado(e.idCita)).toMatchObject({ no_puede_motivo: null, no_puede_en: null });
    // Y el profesional puede volver a avisar si tampoco puede en el nuevo horario.
    expect((await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Tampoco ese día' })).status).toBe(200);
  });
});

describe('P2-4 · el administrador cambia al profesional de una visita', () => {
  it('pasa la visita a otro veterinario libre: misma fecha y hora, vuelve a «Programada», avisa a los tres y limpia el aviso «no puedo»', async () => {
    const nuevo = await crearProfesional({ activar: true });
    const e = await escenario();
    await patchEstado(carlos, e.idCita, 'Confirmada');
    await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Me surgió algo importante' });
    // El administrador ve quién podría tomarla (no incluye al actual).
    const op = await api('get', `/citas/${e.idCita}/profesionales`, admin);
    expect(op.status, JSON.stringify(op.body)).toBe(200);
    expect(op.body.map((p) => p.id_personal)).toContain(nuevo.id);
    expect(op.body.map((p) => p.id_personal)).not.toContain(1);
    expect(op.body.every((p) => p.cargo === 'Médico veterinario')).toBe(true);
    enviadosEnPruebas.length = 0;
    const r = await api('patch', `/citas/${e.idCita}/profesional`, admin).send({ id_personal: nuevo.id });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ id_personal: nuevo.id, estado: 'Programada', no_puede_motivo: null, no_puede_en: null });
    expect(String(r.body.fecha).slice(0, 10)).toBe(e.fecha);
    expect(String(r.body.hora_inicio).slice(0, 5)).toBe(e.hora);
    // Cliente (aunque tenga los recordatorios al día: cambia quién llega a su casa), nuevo profesional y anterior.
    expect(asuntos(e.correo).some((s) => /Cambió tu profesional/.test(s))).toBe(true);
    expect(asuntos(nuevo.correo).some((s) => /Nueva cita asignada/.test(s))).toBe(true);
    expect(asuntos('carlos.vet@vetsur.co').length).toBeGreaterThan(0);
    // La agenda de cada uno: el nuevo la ve; Carlos ya no.
    expect((await api('get', `/citas/${e.idCita}`, nuevo.token)).status).toBe(200);
    expect((await api('get', `/citas/${e.idCita}`, carlos)).status).toBe(404);
    // El nuevo la confirma y el cliente recibe la confirmación con SU nombre (el aviso del anterior no cuenta).
    enviadosEnPruebas.length = 0;
    expect((await patchEstado(nuevo.token, e.idCita, 'Confirmada')).status).toBe(200);
    expect(asuntos(e.correo).some((s) => /Prueba confirmó tu visita/.test(s))).toBe(true);
  });

  it('el cambio es del administrador: ni cliente ni profesional pueden pedirlo ni ver las opciones', async () => {
    const nuevo = await crearProfesional({ activar: true });
    const e = await escenario();
    for (const t of [e.token, carlos, nuevo.token]) {
      expect((await api('patch', `/citas/${e.idCita}/profesional`, t).send({ id_personal: nuevo.id })).status).toBe(403);
      expect((await api('get', `/citas/${e.idCita}/profesionales`, t)).status).toBe(403);
    }
    expect((await estado(e.idCita)).id_personal).toBe(1);
  });

  it('rechaza lo que no se puede: mismo profesional, otro cargo, sin activar, inactivo, ocupado o inexistente', async () => {
    const e = await escenario();
    const pendiente = await crearProfesional({ activar: false });
    const inactivo = await crearProfesional({ activar: true });
    await api('patch', `/personal/${inactivo.id}`, admin).send({ estado: 'Inactivo' });
    const ocupado = await crearProfesional({ activar: true });
    // El «ocupado» ya tiene otra visita a esa misma hora (otro cliente, agendada por el administrador).
    const otro = await registrarCliente();
    const m2 = await api('post', '/mascotas', otro.token).send({ nombre: 'Lola', especie: 'Felino', sexo: 'H' });
    const choque = await api('post', '/citas', admin).send({
      id_mascota: m2.body.id_mascota, id_servicio: 1, id_personal: ocupado.id, fecha: e.fecha, hora_inicio: e.hora });
    expect(choque.status, JSON.stringify(choque.body)).toBe(201);

    const cambiar = (id) => api('patch', `/citas/${e.idCita}/profesional`, admin).send({ id_personal: id });
    expect((await cambiar(1)).body.error.code).toBe('PROFESIONAL_SIN_CAMBIOS');
    expect((await cambiar(2)).body.error.code).toBe('PROFESIONAL_NO_DISPONIBLE'); // Diana es estilista: el servicio exige veterinario
    for (const p of [pendiente, inactivo, ocupado]) {
      const r = await cambiar(p.id);
      expect(r.status, p.correo).toBe(422);
      expect(r.body.error.code).toBe('PROFESIONAL_NO_DISPONIBLE');
    }
    expect((await cambiar(999999)).body.error.code).toBe('PROFESIONAL_NO_DISPONIBLE');
    expect((await api('patch', `/citas/${e.idCita}/profesional`, admin).send({ id_personal: 'x' })).status).toBe(400);
    expect((await api('patch', `/citas/${e.idCita}/profesional`, admin).send({})).status).toBe(400);
    expect((await estado(e.idCita)).id_personal).toBe(1);
    // Las opciones tampoco ofrecen a ninguno de esos.
    const ids = (await api('get', `/citas/${e.idCita}/profesionales`, admin)).body.map((p) => p.id_personal);
    for (const p of [pendiente, inactivo, ocupado]) expect(ids).not.toContain(p.id);
  });

  it('una visita cerrada no cambia de profesional', async () => {
    const nuevo = await crearProfesional({ activar: true });
    const e = await escenario();
    await patchEstado(admin, e.idCita, 'Cancelada', { nota: 'Pruebas' });
    const r = await api('patch', `/citas/${e.idCita}/profesional`, admin).send({ id_personal: nuevo.id });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CITA_NO_REASIGNABLE');
    expect((await api('get', `/citas/${e.idCita}/profesionales`, admin)).status).toBe(422);
  });

  it('dos cambios simultáneos al mismo profesional y la misma hora: solo uno se queda con el horario', async () => {
    const libre = await crearProfesional({ activar: true });
    // Dos visitas a la misma hora con dos veterinarios distintos, el mismo día.
    const otroVet = await crearProfesional({ activar: true });
    const a = await escenario();
    const b = await escenario();
    // b se mueve al día de a, con otro veterinario, para que coincidan en fecha y hora.
    await query('UPDATE cita SET fecha = $2, id_personal = $3 WHERE id_cita = $1', [b.idCita, a.fecha, otroVet.id]);
    const [x, y] = await Promise.all([
      api('patch', `/citas/${a.idCita}/profesional`, admin).send({ id_personal: libre.id }),
      api('patch', `/citas/${b.idCita}/profesional`, admin).send({ id_personal: libre.id }),
    ]);
    expect([x.status, y.status].sort(), JSON.stringify([x.body, y.body])).toEqual([200, 422]);
    const perdedor = x.status === 422 ? x : y;
    expect(perdedor.body.error.code).toBe('PROFESIONAL_NO_DISPONIBLE');
    const quedan = await query('SELECT count(*)::int AS n FROM cita WHERE id_personal = $1 AND fecha = $2 AND hora_inicio = $3', [libre.id, a.fecha, `${a.hora}:00`]);
    expect(quedan.rows[0].n).toBe(1);
  });
});

describe('P2-4 · «Nueva cita» del administrador: búsqueda de la mascota del cliente', () => {
  it('encuentra por mascota o propietario, solo el administrador, con lo mínimo para elegir', async () => {
    const { token, usuario } = await registrarCliente({ nombres: 'Zoraida', apellidos: 'Buscable' });
    const m = await api('post', '/mascotas', token).send({ nombre: 'Pelusilla', especie: 'Felino', sexo: 'H' });
    const porMascota = await api('get', '/mascotas/buscar', admin).query({ q: 'pelusil' });
    expect(porMascota.status).toBe(200);
    expect(porMascota.body.find((x) => x.id_mascota === m.body.id_mascota)).toMatchObject({
      nombre: 'Pelusilla', especie: 'Felino', propietario: 'Zoraida Buscable' });
    const porDueno = await api('get', '/mascotas/buscar', admin).query({ q: 'Zoraida Bus' });
    expect(porDueno.body.some((x) => x.id_mascota === m.body.id_mascota)).toBe(true);
    // No se filtran datos de contacto.
    for (const fila of porMascota.body) expect(Object.keys(fila).sort()).toEqual(['ciudad', 'especie', 'id_mascota', 'nombre', 'propietario', 'raza']);
    expect(JSON.stringify(porMascota.body)).not.toContain(usuario.correo);
    // Permisos y validación.
    expect((await api('get', '/mascotas/buscar', token).query({ q: 'pelusil' })).status).toBe(403);
    expect((await api('get', '/mascotas/buscar', carlos).query({ q: 'pelusil' })).status).toBe(403);
    expect((await api('get', '/mascotas/buscar').query({ q: 'pelusil' })).status).toBe(401);
    expect((await api('get', '/mascotas/buscar', admin).query({ q: 'p' })).status).toBe(400);
    expect((await api('get', '/mascotas/buscar', admin)).status).toBe(400);
    // Los comodines no vuelcan la lista completa.
    expect((await api('get', '/mascotas/buscar', admin).query({ q: '%%' })).body).toEqual([]);
    expect((await api('get', '/mascotas/buscar', admin).query({ q: '__' })).body).toEqual([]);
  });

  it('con la mascota elegida, el administrador agenda sin cobro y la visita queda «Programada» a nombre del cliente', async () => {
    const { token } = await registrarCliente({ nombres: 'Ximena', apellidos: 'Agendable' });
    const m = await api('post', '/mascotas', token).send({ nombre: 'Tobi', especie: 'Canino', sexo: 'M' });
    const hallada = (await api('get', '/mascotas/buscar', admin).query({ q: 'Ximena Agend' })).body.find((x) => x.id_mascota === m.body.id_mascota);
    expect(hallada).toBeTruthy();
    const fecha = dia();
    const r = await api('post', '/citas', admin).send({ id_mascota: hallada.id_mascota, id_servicio: 1, id_personal: 1, fecha, hora_inicio: '16:00' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.estado).toBe('Programada');
    const detalle = await api('get', `/citas/${r.body.id_cita}`, token);
    expect(detalle.status).toBe(200); // el cliente la ve en su cuenta
    expect(detalle.body.cobro).toBeNull();
    expect(detalle.body.plan).toBeNull();
  });
});

describe('P2-5 · la lista del administrador muestra el cliente (los demás no lo reciben)', () => {
  it('el administrador recibe el nombre del cliente; el profesional y el cliente no', async () => {
    const e = await escenario();
    const lista = await api('get', '/citas', admin).query({ fecha: e.fecha });
    expect(lista.body.find((c) => c.id_cita === e.idCita).cliente).toMatch(/^Test Cliente/);
    const agenda = await api('get', '/citas', carlos).query({ fecha: e.fecha });
    expect(agenda.body.find((c) => c.id_cita === e.idCita)).not.toHaveProperty('cliente');
    const suya = await api('get', '/citas', e.token);
    expect(suya.body[0]).not.toHaveProperty('cliente');
  });

  it('el detalle del administrador trae profesional, plan o pago y calificación de la misma cita', async () => {
    const e = await escenario();
    await patchEstado(carlos, e.idCita, 'Confirmada');
    await llegaElDiaDe(e.idCita);
    await patchEstado(carlos, e.idCita, 'Realizada');
    expect((await api('post', `/citas/${e.idCita}/calificacion`, e.token).send({ puntaje: 5, comentario: 'Muy atento' })).status).toBe(201);
    const d = (await api('get', `/citas/${e.idCita}`, admin)).body;
    expect(d.personal).toMatchObject({ cargo: 'Médico veterinario' });
    expect(d.personal.nombre).toMatch(/^Carlos /);
    expect(d.plan).toMatchObject({ nombre: 'Plan de pruebas (inactivo)', uso: 'incluido' });
    expect(d.calificacion).toMatchObject({ puntaje: 5, comentario: 'Muy atento' });
    expect(d.cliente).toMatchObject({ nombres: 'Test', apellidos: 'Cliente' });
  });
});

describe('P2-7 · solo reciben visitas los profesionales que ya pueden trabajar', () => {
  it('un profesional invitado que no activó su cuenta no recibe visitas; al activarla, sí', async () => {
    const p = await crearProfesional({ activar: false });
    const e = await escenario();
    const agendarCon = (id, hora) => api('post', '/citas', admin).send({
      id_mascota: e.idMascota, id_servicio: 1, id_personal: id, fecha: dia(), hora_inicio: hora });
    const antes = await agendarCon(p.id, '09:00');
    expect(antes.status).toBe(422);
    expect(antes.body.error.code).toBe('PERSONAL_NO_DISPONIBLE');
    // No aparece como opción en ninguna parte: ni en «Cambiar profesional» ni en la disponibilidad.
    expect((await api('get', `/citas/${e.idCita}/profesionales`, admin)).body.map((x) => x.id_personal)).not.toContain(p.id);
    const disp = await api('get', '/citas/disponibilidad', admin).query({ id_servicio: 1, fecha: dia() });
    expect(disp.body.horarios.some((h) => h.id_personal === p.id)).toBe(false);
    // Activa su cuenta con el enlace de la invitación: ya puede recibir visitas.
    expect((await api('post', '/auth/activar').send({ token: p.tokenActivacion, contrasena: 'ClavePropia9' })).status).toBe(200);
    const despues = await agendarCon(p.id, '09:00');
    expect(despues.status, JSON.stringify(despues.body)).toBe(201);
  });

  it('una cuenta desactivada tampoco; y una ficha sin cuenta habilitada (Disponible) sí', async () => {
    const e = await escenario();
    const agendarCon = (id, hora) => api('post', '/citas', admin).send({
      id_mascota: e.idMascota, id_servicio: 1, id_personal: id, fecha: dia(), hora_inicio: hora });
    const activo = await crearProfesional({ activar: true });
    expect((await agendarCon(activo.id, '11:00')).status).toBe(201);
    await api('patch', `/personal/${activo.id}`, admin).send({ estado: 'Inactivo' });
    expect((await agendarCon(activo.id, '11:00')).status).toBe(422);
    // El estado de la ficha manda: reactivarla la habilita de nuevo.
    await api('patch', `/personal/${activo.id}`, admin).send({ estado: 'Disponible' });
    expect((await agendarCon(activo.id, '11:00')).status).toBe(201);
    // Una ficha sin cuenta (sin acceso a la app) se asigna mientras el administrador la deje «Disponible».
    const sinCuenta = await crearProfesional({ conCuenta: false });
    expect((await agendarCon(sinCuenta.id, '13:00')).status).toBe(201);
    await api('patch', `/personal/${sinCuenta.id}`, admin).send({ estado: 'Inactivo' });
    expect((await agendarCon(sinCuenta.id, '13:00')).status).toBe(422);
  });

  it('un servicio sin profesional que pueda atenderlo se marca como no atendible (no cuenta a los invitados sin activar)', async () => {
    // Mientras exista al menos un profesional veterinario activado (Carlos), la consulta es atendible: el catálogo lo informa.
    const servicios = await api('get', '/servicios', admin);
    expect(servicios.body.find((s) => s.id_servicio === 1).atendible).toBe(true);
    // Si el único veterinario fuera uno sin activar, no contaría: se comprueba con el criterio compartido.
    const { personalAsignableSql } = await import('../src/modules/personal/asignable.js');
    const pend = await crearProfesional({ activar: false });
    const r = await query(`SELECT p.id_personal FROM personal p WHERE p.id_personal = $1 AND ${personalAsignableSql('p')}`, [pend.id]);
    expect(r.rowCount).toBe(0);
  });
});

describe('Reasignación en medio de una acción del profesional (el profesional ya no es el dueño de la visita)', () => {
  /**
   * Simula a la administración cambiando de profesional justo mientras el profesional actual actúa: una conexión aparte
   * bloquea la fila de la cita, espera a que la solicitud del profesional ya esté detenida en ese bloqueo (ya autorizada con
   * la vista vieja), cambia al profesional con SQL y confirma. Así la carrera es determinista. Devuelve la respuesta de la solicitud.
   */
  async function conReasignacionEnMedio(idCita, idNuevo, solicitud) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT 1 FROM cita WHERE id_cita = $1 FOR UPDATE', [idCita]);
      const respuesta = Promise.resolve(solicitud()); // supertest es perezoso: esto la lanza
      for (let i = 0; i < 100; i += 1) {
        const w = await c.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()");
        if (w.rows[0].n > 0) break;
        await new Promise((r) => { setTimeout(r, 50); });
      }
      await c.query("UPDATE cita SET id_personal = $2, estado = 'Programada', en_camino_desde = NULL, llegada_estimada = NULL WHERE id_cita = $1", [idCita, idNuevo]);
      await c.query('COMMIT');
      return await respuesta;
    } catch (err) {
      await c.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      c.release();
    }
  }

  it('confirmar: si la visita pasó a otro profesional mientras tanto, la solicitud del anterior responde 404 y no la toca', async () => {
    const e = await escenario();
    const nuevo = await crearProfesional({ activar: true });
    const r = await conReasignacionEnMedio(e.idCita, nuevo.id, () => patchEstado(carlos, e.idCita, 'Confirmada'));
    expect(r.status, JSON.stringify(r.body)).toBe(404);
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Programada', id_personal: nuevo.id });
  });

  it('«no puedo atenderla»: si la visita ya es de otro profesional, no le deja el aviso a él', async () => {
    const e = await escenario();
    const nuevo = await crearProfesional({ activar: true });
    const r = await conReasignacionEnMedio(e.idCita, nuevo.id, () => api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Ya no me corresponde' }));
    expect(r.status, JSON.stringify(r.body)).toBe(404);
    expect(await estado(e.idCita)).toMatchObject({ id_personal: nuevo.id, no_puede_motivo: null, no_puede_en: null });
  });

  it('«voy en camino»: si la visita ya es de otro profesional, no le pone la hora de llegada', async () => {
    const e = await escenario();
    const nuevo = await crearProfesional({ activar: true });
    await query("UPDATE cita SET estado = 'Confirmada', fecha = $2 WHERE id_cita = $1", [e.idCita, ahoraNegocio().fecha]);
    const r = await conReasignacionEnMedio(e.idCita, nuevo.id, () => api('post', `/citas/${e.idCita}/en-camino`, carlos).send({ minutos: 20 }));
    expect(r.status, JSON.stringify(r.body)).toBe(404);
    const f = (await query('SELECT id_personal, en_camino_desde, llegada_estimada FROM cita WHERE id_cita = $1', [e.idCita])).rows[0];
    expect(f).toMatchObject({ id_personal: nuevo.id, en_camino_desde: null, llegada_estimada: null });
  });
});

describe('«No puedo atenderla»: cada aviso nuevo le llega a la administración (y el doble clic sigue sin duplicar)', () => {
  const CORREO_ADMIN = 'avisos-admin@demo.co';
  const noPuedo = (idCita, token, motivo) => api('post', `/citas/${idCita}/no-puedo`, token).send({ motivo });
  /** Correos de «no puede atender» que recibió la administración. */
  const avisosAdmin = () => enviadosEnPruebas.filter((m) => m.to === CORREO_ADMIN && /no puede atender/.test(m.subject));

  it('A avisa, la administración la pasa a B y B avisa: la administración recibe los dos correos; el doble clic de B no suma un tercero', async () => {
    env.adminAvisosCorreo = CORREO_ADMIN;
    const b = await crearProfesional({ activar: true });
    const e = await escenario();
    enviadosEnPruebas.length = 0;
    expect((await noPuedo(e.idCita, carlos, 'No puedo ese día, tengo otra visita')).status).toBe(200);
    expect(avisosAdmin()).toHaveLength(1);
    expect(avisosAdmin()[0].subject).toMatch(/^Carlos /);

    expect((await api('patch', `/citas/${e.idCita}/profesional`, admin).send({ id_personal: b.id })).status).toBe(200);
    expect(await estado(e.idCita)).toMatchObject({ id_personal: b.id, no_puede_motivo: null, no_puede_en: null });
    // B también avisa, esta vez con dos solicitudes a la vez: una pasa y la otra recibe 409.
    const [x, y] = await Promise.all([noPuedo(e.idCita, b.token, 'Me surgió una urgencia'), noPuedo(e.idCita, b.token, 'Otro motivo válido')]);
    expect([x.status, y.status].sort(), JSON.stringify([x.body, y.body])).toEqual([200, 409]);
    expect((x.status === 409 ? x : y).body.error.code).toBe('YA_AVISADO');
    expect(avisosAdmin()).toHaveLength(2);
    expect(avisosAdmin()[1].subject).toContain(b.nombre);
    // Un tercer toque (ya con el aviso registrado) tampoco suma correo.
    expect((await noPuedo(e.idCita, b.token, 'Sigo sin poder ir')).status).toBe(409);
    expect(avisosAdmin()).toHaveLength(2);
  });

  it('A avisa, la administración reprograma y A vuelve a avisar para el nuevo horario: llegan los dos correos', async () => {
    env.adminAvisosCorreo = CORREO_ADMIN;
    const e = await escenario();
    enviadosEnPruebas.length = 0;
    expect((await noPuedo(e.idCita, carlos, 'Ese día no puedo')).status).toBe(200);
    expect(avisosAdmin()).toHaveLength(1);

    const rp = await api('patch', `/citas/${e.idCita}/reprogramar`, admin).send({ fecha: dia(), hora: '10:00' });
    expect(rp.status, JSON.stringify(rp.body)).toBe(200);
    expect(await estado(e.idCita)).toMatchObject({ id_personal: 1, no_puede_motivo: null, no_puede_en: null }); // Carlos la conserva
    const [x, y] = await Promise.all([noPuedo(e.idCita, carlos, 'Tampoco puedo ese día'), noPuedo(e.idCita, carlos, 'Tampoco puedo ese día (2)')]);
    expect([x.status, y.status].sort(), JSON.stringify([x.body, y.body])).toEqual([200, 409]);
    expect(avisosAdmin()).toHaveLength(2);
  });

  it('si el aviso se retira al confirmar la visita y luego el profesional vuelve a avisar, también llega el segundo correo', async () => {
    env.adminAvisosCorreo = CORREO_ADMIN;
    const e = await escenario();
    enviadosEnPruebas.length = 0;
    expect((await noPuedo(e.idCita, carlos, 'Creo que no podré')).status).toBe(200);
    expect((await patchEstado(admin, e.idCita, 'Confirmada')).status).toBe(200); // el aviso queda resuelto
    expect((await estado(e.idCita)).no_puede_en).toBeNull();
    expect((await noPuedo(e.idCita, carlos, 'Ahora sí es seguro: no puedo')).status).toBe(200);
    expect(avisosAdmin()).toHaveLength(2);
  });
});

describe('Una visita que ya empezó no se declina ni se reasigna (reloj congelado)', () => {
  /** Mueve la cita a HOY con esa hora (la API no deja crearla en el pasado). */
  const hoyA = (idCita, ini = '10:00', fin = '10:40') =>
    query('UPDATE cita SET fecha = $1, hora_inicio = $3, hora_fin = $4 WHERE id_cita = $2', [ahoraNegocio().fecha, idCita, ini, fin]);
  /** Ejecuta `fn` con el reloj de la API congelado en `hhmm` (hora de Bogotá de hoy). */
  const conReloj = async (hhmm, fn) => {
    const restaurar = await congelarAhora(hhmm);
    try { return await fn(); } finally { restaurar(); }
  };
  const avisosAdmin = () => enviadosEnPruebas.filter((m) => m.to === 'avisos-admin@demo.co');

  it('«no puedo atenderla»: un minuto antes de la hora se acepta; desde la hora de inicio responde 422 CITA_YA_INICIADA sin guardar ni avisar', async () => {
    env.adminAvisosCorreo = 'avisos-admin@demo.co';
    const antes = await escenario();
    const despues = await escenario();
    await hoyA(antes.idCita);
    await hoyA(despues.idCita);
    enviadosEnPruebas.length = 0;

    const ok = await conReloj('09:59', () => api('post', `/citas/${antes.idCita}/no-puedo`, carlos).send({ motivo: 'Un minuto antes de la hora' }));
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(avisosAdmin()).toHaveLength(1);

    for (const hhmm of ['10:00', '10:30', '23:30']) {
      const r = await conReloj(hhmm, () => api('post', `/citas/${despues.idCita}/no-puedo`, carlos).send({ motivo: 'Ya empezó la visita' }));
      expect(r.status, hhmm).toBe(422);
      expect(r.body.error.code, hhmm).toBe('CITA_YA_INICIADA');
      expect(r.body.error.message).toMatch(/ya empezó/);
    }
    expect(await estado(despues.idCita)).toMatchObject({ estado: 'Programada', id_personal: 1, no_puede_motivo: null, no_puede_en: null });
    expect(avisosAdmin()).toHaveLength(1); // ninguno de los rechazos mandó correo
  });

  it('«cambiar profesional»: antes de la hora se cambia; desde la hora de inicio responde 422 CITA_YA_INICIADA (también al pedir las opciones) y nada cambia', async () => {
    const nuevo = await crearProfesional({ activar: true });
    const antes = await escenario();
    const despues = await escenario();
    await hoyA(antes.idCita);
    await hoyA(despues.idCita);

    const opciones = await conReloj('09:59', () => api('get', `/citas/${antes.idCita}/profesionales`, admin));
    expect(opciones.status, JSON.stringify(opciones.body)).toBe(200);
    expect(opciones.body.map((p) => p.id_personal)).toContain(nuevo.id);
    const ok = await conReloj('09:59', () => api('patch', `/citas/${antes.idCita}/profesional`, admin).send({ id_personal: nuevo.id }));
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await estado(antes.idCita)).id_personal).toBe(nuevo.id);

    enviadosEnPruebas.length = 0;
    for (const hhmm of ['10:00', '10:30', '23:30']) {
      const ver = await conReloj(hhmm, () => api('get', `/citas/${despues.idCita}/profesionales`, admin));
      expect(ver.status, hhmm).toBe(422);
      expect(ver.body.error.code, hhmm).toBe('CITA_YA_INICIADA');
      const r = await conReloj(hhmm, () => api('patch', `/citas/${despues.idCita}/profesional`, admin).send({ id_personal: nuevo.id }));
      expect(r.status, hhmm).toBe(422);
      expect(r.body.error.code, hhmm).toBe('CITA_YA_INICIADA');
      expect(r.body.error.message).toMatch(/ya empezó/);
    }
    expect(await estado(despues.idCita)).toMatchObject({ estado: 'Programada', id_personal: 1 });
    expect(enviadosEnPruebas).toHaveLength(0); // ni al cliente, ni a los profesionales
  });

  it('una visita de un día anterior que sigue abierta tampoco se declina ni se reasigna (con el reloj real)', async () => {
    const nuevo = await crearProfesional({ activar: true });
    const e = await escenario();
    await query(`UPDATE cita SET fecha = ($1::date - 1) WHERE id_cita = $2`, [ahoraNegocio().fecha, e.idCita]);
    const declinar = await api('post', `/citas/${e.idCita}/no-puedo`, carlos).send({ motivo: 'Ayer no pude ir' });
    expect(declinar.body.error.code).toBe('CITA_YA_INICIADA');
    const cambiar = await api('patch', `/citas/${e.idCita}/profesional`, admin).send({ id_personal: nuevo.id });
    expect(cambiar.body.error.code).toBe('CITA_YA_INICIADA');
    expect((await estado(e.idCita)).id_personal).toBe(1);
  });
});

describe('Retirar el aviso «no puedo atenderla» («Sí puedo atenderla» / «Retirar aviso»)', () => {
  const CORREO_ADMIN = 'avisos-admin@demo.co';
  const noPuedo = (idCita, token, motivo = 'No podré atender esta visita') => api('post', `/citas/${idCita}/no-puedo`, token).send({ motivo });
  const retirar = (idCita, token) => api('post', `/citas/${idCita}/retirar-aviso`, token);
  const avisosAdmin = () => enviadosEnPruebas.filter((m) => m.to === CORREO_ADMIN && /no puede atender/.test(m.subject));
  const hoyA = (idCita, ini = '10:00', fin = '10:40') =>
    query('UPDATE cita SET fecha = $1, hora_inicio = $3, hora_fin = $4 WHERE id_cita = $2', [ahoraNegocio().fecha, idCita, ini, fin]);
  const conReloj = async (hhmm, fn) => {
    const restaurar = await congelarAhora(hhmm);
    try { return await fn(); } finally { restaurar(); }
  };
  /** Visita con el aviso ya hecho; `confirmada` la deja Confirmada (el caso que antes no tenía salida). */
  async function conAviso({ confirmada = false } = {}) {
    const e = await escenario();
    if (confirmada) expect((await patchEstado(carlos, e.idCita, 'Confirmada')).status).toBe(200);
    expect((await noPuedo(e.idCita, carlos)).status).toBe(200);
    return e;
  }

  it('el profesional retira su aviso en una visita Confirmada: se limpian motivo y fecha, el estado no cambia y no sale ningún correo', async () => {
    env.adminAvisosCorreo = CORREO_ADMIN;
    const e = await conAviso({ confirmada: true });
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Confirmada', no_puede_motivo: 'No podré atender esta visita' });
    enviadosEnPruebas.length = 0;
    const r = await retirar(e.idCita, carlos);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ estado: 'Confirmada', no_puede_motivo: null, no_puede_en: null });
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Confirmada', id_personal: 1, no_puede_motivo: null, no_puede_en: null });
    expect(enviadosEnPruebas).toHaveLength(0); // ni al cliente ni a la administración
  });

  it('la administración retira el aviso en una visita Programada y en una Confirmada, sin cambiar el estado ni mandar correos', async () => {
    env.adminAvisosCorreo = CORREO_ADMIN;
    for (const confirmada of [false, true]) {
      const e = await conAviso({ confirmada });
      enviadosEnPruebas.length = 0;
      const r = await retirar(e.idCita, admin);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toMatchObject({ estado: confirmada ? 'Confirmada' : 'Programada', no_puede_motivo: null, no_puede_en: null });
      expect(await estado(e.idCita)).toMatchObject({ estado: confirmada ? 'Confirmada' : 'Programada', id_personal: 1, no_puede_en: null });
      expect(enviadosEnPruebas).toHaveLength(0);
      // El cliente nunca vio el aviso y tampoco ve que se retiró.
      const delCliente = await api('get', `/citas/${e.idCita}`, e.token);
      expect(delCliente.body).not.toHaveProperty('no_puede_en');
    }
  });

  it('avisar, retirar y avisar de nuevo: la administración recibe los dos correos (uno por aviso), y retirar no suma ninguno', async () => {
    env.adminAvisosCorreo = CORREO_ADMIN;
    const e = await escenario();
    expect((await patchEstado(carlos, e.idCita, 'Confirmada')).status).toBe(200);
    enviadosEnPruebas.length = 0;
    expect((await noPuedo(e.idCita, carlos, 'Primer aviso: no puedo')).status).toBe(200);
    expect(avisosAdmin()).toHaveLength(1);
    expect((await retirar(e.idCita, carlos)).status).toBe(200);
    expect(avisosAdmin()).toHaveLength(1);
    // Segundo aviso de la misma visita: es otro aviso, llega. Y se puede retirar de nuevo (esta vez, la administración).
    expect((await noPuedo(e.idCita, carlos, 'Segundo aviso: sigo sin poder')).status).toBe(200);
    expect(avisosAdmin()).toHaveLength(2);
    expect((await estado(e.idCita)).no_puede_motivo).toBe('Segundo aviso: sigo sin poder');
    expect((await retirar(e.idCita, admin)).status).toBe(200);
    expect((await noPuedo(e.idCita, carlos, 'Tercer aviso: ahora sí es definitivo')).status).toBe(200);
    expect(avisosAdmin()).toHaveLength(3);
    // El doble clic de avisar sigue sin duplicar.
    expect((await noPuedo(e.idCita, carlos, 'Cuarto intento seguido')).status).toBe(409);
    expect(avisosAdmin()).toHaveLength(3);
    // El cliente no recibió nada de todo esto (solo el correo de que el profesional confirmó, que se limpió antes).
    expect(enviadosEnPruebas.filter((m) => m.to === e.correo)).toHaveLength(0);
  });

  it('doble clic o solicitudes simultáneas: una retira y la otra recibe 409 SIN_AVISO (también profesional y administración a la vez)', async () => {
    const e = await conAviso({ confirmada: true });
    const [a, b] = await Promise.all([retirar(e.idCita, carlos), retirar(e.idCita, carlos)]);
    expect([a.status, b.status].sort(), JSON.stringify([a.body, b.body])).toEqual([200, 409]);
    expect((a.status === 409 ? a : b).body.error.code).toBe('SIN_AVISO');
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Confirmada', no_puede_en: null });

    const f = await conAviso();
    const [x, y] = await Promise.all([retirar(f.idCita, carlos), retirar(f.idCita, admin)]);
    expect([x.status, y.status].sort(), JSON.stringify([x.body, y.body])).toEqual([200, 409]);
    expect((x.status === 409 ? x : y).body.error.code).toBe('SIN_AVISO');
    // Un tercer toque, ya sin aviso, sigue siendo 409 y no cambia nada.
    expect((await retirar(f.idCita, carlos)).status).toBe(409);
    expect(await estado(f.idCita)).toMatchObject({ estado: 'Programada', id_personal: 1, no_puede_en: null });
  });

  it('sin aviso activo no hay nada que retirar: 409 SIN_AVISO para el profesional y para la administración', async () => {
    const e = await escenario();
    for (const token of [carlos, admin]) {
      const r = await retirar(e.idCita, token);
      expect(r.status, JSON.stringify(r.body)).toBe(409);
      expect(r.body.error.code).toBe('SIN_AVISO');
    }
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Programada', id_personal: 1, no_puede_en: null });
  });

  it('permisos: el profesional asignado y la administración sí; otro profesional (404), el cliente (403) y sin sesión (401) no, y el aviso sigue', async () => {
    const e = await conAviso({ confirmada: true });
    const diana = await loginPersonal('diana.estetica@vetsur.co');
    expect((await retirar(e.idCita, diana)).status).toBe(404); // cita ajena: no existe para ella
    expect((await retirar(e.idCita, e.token)).status).toBe(403);
    expect((await retirar(e.idCita)).status).toBe(401);
    expect(await estado(e.idCita)).toMatchObject({ no_puede_motivo: 'No podré atender esta visita' });
    expect((await estado(e.idCita)).no_puede_en).toBeTruthy();
    expect((await retirar(e.idCita, admin)).status).toBe(200);
    // Una cita que no existe no revela nada: 404 para el administrador y para el profesional.
    expect((await retirar(2147483000, admin)).status).toBe(404);
    expect((await retirar(2147483000, carlos)).status).toBe(404);
  });

  it('solo en visitas abiertas: una cancelada responde 422 ESTADO_INVALIDO y no cambia nada', async () => {
    const e = await conAviso();
    expect((await patchEstado(admin, e.idCita, 'Cancelada', { nota: 'Pruebas' })).status).toBe(200);
    for (const token of [carlos, admin]) {
      const r = await retirar(e.idCita, token);
      expect(r.status, JSON.stringify(r.body)).toBe(422);
      expect(r.body.error.code).toBe('ESTADO_INVALIDO');
    }
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Cancelada' });
  });

  it('otro profesional: si la administración reasigna la visita, el anterior ya no la ve (404) y el nuevo no hereda el aviso (409)', async () => {
    const b = await crearProfesional({ activar: true });
    const e = await conAviso({ confirmada: true });
    expect((await api('patch', `/citas/${e.idCita}/profesional`, admin).send({ id_personal: b.id })).status).toBe(200);
    expect(await estado(e.idCita)).toMatchObject({ estado: 'Programada', id_personal: b.id, no_puede_en: null });
    expect((await retirar(e.idCita, carlos)).status).toBe(404);
    const r = await retirar(e.idCita, b.token);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('SIN_AVISO');
    // B avisa por su cuenta y B (no Carlos) es quien puede retirarlo.
    expect((await noPuedo(e.idCita, b.token, 'Yo tampoco puedo, lo siento')).status).toBe(200);
    expect((await retirar(e.idCita, carlos)).status).toBe(404);
    expect((await retirar(e.idCita, b.token)).status).toBe(200);
    expect((await estado(e.idCita)).no_puede_en).toBeNull();
  });

  it('visita que ya empezó (reloj congelado): un minuto antes se retira; desde la hora de inicio responde 422 CITA_YA_INICIADA y el aviso sigue', async () => {
    const antes = await conAviso({ confirmada: true });
    const despues = await conAviso({ confirmada: true });
    const programada = await conAviso();
    await hoyA(antes.idCita);
    await hoyA(despues.idCita);
    await hoyA(programada.idCita);

    const ok = await conReloj('09:59', () => retirar(antes.idCita, carlos));
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await estado(antes.idCita)).no_puede_en).toBeNull();

    for (const hhmm of ['10:00', '10:30', '23:30']) {
      for (const [idCita, token] of [[despues.idCita, carlos], [despues.idCita, admin], [programada.idCita, carlos], [programada.idCita, admin]]) {
        const r = await conReloj(hhmm, () => retirar(idCita, token));
        expect(r.status, `${hhmm} ${idCita}`).toBe(422);
        expect(r.body.error.code, hhmm).toBe('CITA_YA_INICIADA');
        expect(r.body.error.message).toMatch(/ya empezó/);
      }
    }
    expect((await estado(despues.idCita)).no_puede_en).toBeTruthy();
    expect((await estado(programada.idCita)).no_puede_en).toBeTruthy();
  });

  it('una visita de un día anterior que sigue abierta tampoco permite retirar el aviso (con el reloj real)', async () => {
    const e = await conAviso();
    await query(`UPDATE cita SET fecha = ($1::date - 1) WHERE id_cita = $2`, [ahoraNegocio().fecha, e.idCita]);
    const r = await retirar(e.idCita, admin);
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('CITA_YA_INICIADA');
    expect((await estado(e.idCita)).no_puede_en).toBeTruthy();
  });
});
