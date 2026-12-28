import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { app, registrarCliente, loginAdmin, loginPersonal, agendar, crearHuecos, congelarAhora, conSesionesLargas } from './helpers.js';
import { closePool, query, pool } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { enviadosEnPruebas } from '../src/mail/transporte.js';
import { sumarDiasHabiles } from '../src/utils/diasHabiles.js';
import { ahoraNegocio } from '../src/utils/tiempo.js';
import { autocerrar, depurar, mantenimiento } from '../src/modules/ayuda/ayuda.service.js';

// Spec: specs/features/11-ayuda.md · Migración 021 · «Necesito ayuda» (formulario de clientes y profesionales + bandeja del administrador).
// Seed: carlos.vet = personal 1 (vet) · diana.estetica = personal 2 · servicio 1 = Consulta (vet) · 3 = Baño.
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const SOPORTE = 'soporte.prueba@example.test';
const MARCA = `ayuda${Date.now().toString(36)}`; // distingue lo de ESTA ejecución en la bandeja del administrador
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

let admin;
let carlos;
let diana;
const previo = {};

const cuerpo = (o = {}) => ({ clave: randomUUID(), categoria: 'otro', asunto: `${MARCA} asunto`, mensaje: 'Hola, necesito ayuda con algo de mi cuenta.', ...o });
const crear = (token, o) => request(app).post('/api/v1/ayuda/solicitudes').set(auth(token)).send(cuerpo(o));
const ver = (token, id) => request(app).get(`/api/v1/ayuda/solicitudes/${id}`).set(auth(token));
const responder = (token, id, texto = 'Gracias por escribirnos.', extra = {}) =>
  request(app).post(`/api/v1/ayuda/solicitudes/${id}/mensajes`).set(auth(token)).send({ texto, ...extra });
const accion = (token, id, nombre) => request(app).post(`/api/v1/ayuda/solicitudes/${id}/${nombre}`).set(auth(token));
const lista = (token, qs = '') => request(app).get(`/api/v1/ayuda/solicitudes${qs}`).set(auth(token));
const correosA = (para) => enviadosEnPruebas.filter((m) => m.to === para);
const fila = async (id) => (await query('SELECT * FROM soporte_solicitud WHERE id_solicitud = $1', [id])).rows[0];
const cuantosMensajes = async (id) => (await query('SELECT count(*)::int AS n FROM soporte_mensaje WHERE id_solicitud = $1', [id])).rows[0].n;

/** Cambia los topes mientras dura `fn` y los devuelve a su valor. */
async function conTopes(topes, fn) {
  const antes = { ...env.ayuda };
  Object.assign(env.ayuda, topes);
  try { return await fn(); } finally { Object.assign(env.ayuda, antes); }
}

/** Un cliente nuevo y activo. El registro envía correos (activación, bienvenida): se descartan para contar solo los de «ayuda». */
async function nuevo() {
  const r = await registrarCliente();
  enviadosEnPruebas.length = 0;
  return r;
}

async function clienteConCita(huecos) {
  const { token, usuario } = await nuevo();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre: 'Ayuda', especie: 'Canino', sexo: 'H' });
  const h = huecos();
  const cita = await agendar(token, { id_mascota: m.body.id_mascota, id_servicio: 1, id_personal: 1, fecha: h.fecha, hora_inicio: h.hora_inicio });
  expect(cita.status).toBe(201);
  return { token, usuario, idCita: cita.body.id_cita };
}

beforeAll(async () => {
  admin = await loginAdmin();
  carlos = await loginPersonal();
  diana = await loginPersonal('diana.estetica@vetsur.co');
  previo.soporte = { ...env.soporte };
  previo.ayuda = { ...env.ayuda };
  env.soporte.correo = SOPORTE;
  // Topes sueltos: cada prueba que los ejercita los baja a propósito.
  Object.assign(env.ayuda, {
    maxAbiertas: 1000, maxNuevasDia: 1000, datosMaxAbiertas: 1000, datosMaxNuevasDia: 1000,
    maxMensajesSolicitud: 1000, maxMensajesDia: 1000, avisosMaxHora: 1000, autocierreDias: 14, retencionMeses: 0, retencionDatosMeses: 0,
  });
});
beforeEach(() => { enviadosEnPruebas.length = 0; });
afterAll(async () => {
  Object.assign(env.soporte, previo.soporte);
  Object.assign(env.ayuda, previo.ayuda);
  await closePool();
});

describe('Crear una solicitud', () => {
  it('un cliente la crea: queda Abierta con su mensaje; él recibe la confirmación y soporte el aviso, con «responder a» el cliente', async () => {
    const { token, usuario } = await nuevo();
    const r = await crear(token, { categoria: 'pagos', asunto: `${MARCA} cobro doble`, mensaje: 'Me cobraron dos veces la misma visita.' });
    expect(r.status).toBe(201);
    const id = r.body.id_solicitud;
    expect(r.body).toMatchObject({ estado: 'Abierta', categoria: 'pagos', categoria_nombre: 'Pagos', plazo: null, respuesta_nueva: false, id_cita: null });
    expect(r.body.persona).toBeUndefined(); // la persona no ve el bloque de administración
    expect(r.body.mensajes).toHaveLength(1);
    expect(r.body.mensajes[0]).toMatchObject({ autor: 'persona', texto: 'Me cobraron dos veces la misma visita.' });
    expect(r.body.mensajes[0].id_admin).toBeUndefined();

    const confirmacion = correosA(usuario.correo);
    expect(confirmacion).toHaveLength(1);
    expect(confirmacion[0].subject).toBe(`Recibimos tu solicitud #${id}`);
    expect(confirmacion[0].text).toContain(`/cliente/ayuda/${id}`);
    expect(confirmacion[0].text).not.toContain('días hábiles'); // sin plazo prometido fuera de «datos personales»

    const aviso = correosA(SOPORTE);
    expect(aviso).toHaveLength(1);
    expect(aviso[0].subject).toContain(`Nueva solicitud #${id}`);
    expect(aviso[0].replyTo).toContain(`<${usuario.correo}>`);
    expect(aviso[0].text).toContain('Me cobraron dos veces');
    expect(aviso[0].text).toContain(`/admin/ayuda/${id}`);

    const f = await fila(id);
    expect(f).toMatchObject({ id_usuario: usuario.id_usuario, rol_origen: 'Cliente', estado: 'Abierta', tipo_datos: null, fecha_limite: null });
    expect(f.sin_responder_desde).not.toBeNull();
  });

  it('un profesional también la crea: rol «Personal» y los enlaces van a su área', async () => {
    const r = await crear(carlos, { categoria: 'app', asunto: `${MARCA} agenda profesional` });
    expect(r.status).toBe(201);
    expect((await fila(r.body.id_solicitud)).rol_origen).toBe('Personal');
    expect(correosA('carlos.vet@vetsur.co')[0].text).toContain(`/personal/ayuda/${r.body.id_solicitud}`);
    expect(correosA(SOPORTE)[0].text).toContain('profesional');
    await accion(carlos, r.body.id_solicitud, 'cerrar');
  });

  it('sin sesión es 401 y el administrador no crea solicitudes (403)', async () => {
    expect((await request(app).post('/api/v1/ayuda/solicitudes').send(cuerpo())).status).toBe(401);
    const r = await crear(admin);
    expect(r.status).toBe(403);
    expect((await query('SELECT count(*)::int AS n FROM soporte_solicitud WHERE asunto = $1', [`${MARCA} asunto`])).rows[0].n).toBe(0);
  });

  it('rechaza lo inválido con 400 y no guarda nada', async () => {
    const { token, usuario } = await nuevo();
    const malos = [
      { clave: undefined }, { clave: 'no-es-un-uuid' }, { categoria: 'inventada' }, { asunto: 'ab' }, { asunto: 'x'.repeat(121) },
      { mensaje: 'corto' }, { mensaje: 'x'.repeat(2001) }, { id_cita: 'abc' }, { id_cita: -3 },
      { categoria: 'datos' },                       // falta elegir consulta o reclamo
      { categoria: 'datos', tipo_datos: 'queja' },
      { tipo_datos: 'reclamo' },                    // solo aplica a «datos personales»
      { campo_extra: 1 },
    ];
    for (const malo of malos) {
      const r = await crear(token, malo);
      expect(r.status, JSON.stringify(malo)).toBe(400);
    }
    expect((await query('SELECT count(*)::int AS n FROM soporte_solicitud WHERE id_usuario = $1', [usuario.id_usuario])).rows[0].n).toBe(0);
  });

  it('limpia caracteres de control y marcas invisibles sin alterar el resto, y el correo escapa el HTML', async () => {
    const { token } = await nuevo();
    const r = await crear(token, {
      asunto: `  ${MARCA}\u202E  <b>precio</b>\r\n\tmal  `,
      mensaje: 'Linea uno\u0000 con <script>alert(1)</script>\r\n\r\n\r\n\r\nLinea dos\u200B final.',
    });
    expect(r.status).toBe(201);
    expect(r.body.asunto).toBe(`${MARCA} <b>precio</b> mal`);
    expect(r.body.mensajes[0].texto).toBe('Linea uno con <script>alert(1)</script>\n\nLinea dos final.');
    const html = correosA(SOPORTE)[0].html;
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>precio</b>');
    expect(html).toContain('&lt;b&gt;precio&lt;/b&gt;');
  });

  it('la cita relacionada debe ser de quien escribe: del cliente (su mascota) o del profesional (su agenda)', async () => {
    const huecos = crearHuecos(400);
    const { token, idCita } = await clienteConCita(huecos);
    const otro = await nuevo();

    const propia = await crear(token, { categoria: 'cita', id_cita: idCita });
    expect(propia.status).toBe(201);
    expect(propia.body.cita).toMatchObject({ id_cita: idCita, mascota: 'Ayuda' });
    expect((await crear(otro.token, { categoria: 'cita', id_cita: idCita })).status).toBe(404);      // cita de otro cliente
    expect((await crear(token, { categoria: 'cita', id_cita: 2147483000 })).status).toBe(404);       // no existe

    const deCarlos = await crear(carlos, { categoria: 'cita', id_cita: idCita }); // la cita es de Carlos (id_personal 1)
    expect(deCarlos.status).toBe(201);
    expect((await crear(diana, { categoria: 'cita', id_cita: idCita })).status).toBe(404);           // Diana no la atiende
    const verAdmin = await ver(admin, propia.body.id_solicitud);
    expect(verAdmin.body.cita.id_cita).toBe(idCita);
    await accion(carlos, deCarlos.body.id_solicitud, 'cerrar');
  });

  it('un reintento con la misma clave devuelve LA MISMA solicitud: una fila y un solo correo de cada clase', async () => {
    const { token, usuario } = await nuevo();
    const body = cuerpo({ asunto: `${MARCA} doble clic` });
    const a = await request(app).post('/api/v1/ayuda/solicitudes').set(auth(token)).send(body);
    const b = await request(app).post('/api/v1/ayuda/solicitudes').set(auth(token)).send(body);
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.body.id_solicitud).toBe(a.body.id_solicitud);
    expect((await query('SELECT count(*)::int AS n FROM soporte_solicitud WHERE id_usuario = $1', [usuario.id_usuario])).rows[0].n).toBe(1);
    expect(correosA(usuario.correo)).toHaveLength(1);
    expect(correosA(SOPORTE)).toHaveLength(1);
  });

  it('cinco envíos simultáneos con la misma clave crean una sola solicitud', async () => {
    const { token, usuario } = await nuevo();
    const body = cuerpo({ asunto: `${MARCA} simultáneas` });
    const rs = await Promise.all(Array.from({ length: 5 }, () => request(app).post('/api/v1/ayuda/solicitudes').set(auth(token)).send(body)));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect(rs.filter((r) => r.status === 200)).toHaveLength(4);
    expect(new Set(rs.map((r) => r.body.id_solicitud)).size).toBe(1);
    expect((await query('SELECT count(*)::int AS n FROM soporte_solicitud WHERE id_usuario = $1', [usuario.id_usuario])).rows[0].n).toBe(1);
    expect(correosA(usuario.correo)).toHaveLength(1);
  });

  it('la clave solo es única por persona: dos personas pueden usar la misma', async () => {
    const a = await nuevo();
    const b = await nuevo();
    const clave = randomUUID();
    expect((await crear(a.token, { clave })).status).toBe(201);
    expect((await crear(b.token, { clave })).status).toBe(201);
  });

  it('sin buzón de soporte configurado la solicitud se guarda y la persona recibe su confirmación', async () => {
    const antes = env.soporte.correo;
    env.soporte.correo = '';
    try {
      const { token, usuario } = await nuevo();
      const r = await crear(token);
      expect(r.status).toBe(201);
      expect(correosA(usuario.correo)).toHaveLength(1);
      expect(enviadosEnPruebas.filter((m) => m.to !== usuario.correo)).toHaveLength(0);
    } finally {
      env.soporte.correo = antes;
    }
  });
});

describe('«Mis datos personales»: consulta o reclamo, con su plazo legal', () => {
  it('guarda el tipo y calcula el límite en días hábiles (10 la consulta, 15 el reclamo); el correo lo dice', async () => {
    const { token, usuario } = await nuevo();
    const hoy = ahoraNegocio().fecha;
    const c = await crear(token, { categoria: 'datos', tipo_datos: 'consulta', asunto: `${MARCA} qué datos tienen` });
    expect(c.status).toBe(201);
    expect(c.body).toMatchObject({ tipo_datos: 'consulta', categoria_nombre: 'Mis datos personales' });
    expect(c.body.plazo).toMatchObject({ tipo: 'consulta', dias_plazo: 10, fecha_limite: sumarDiasHabiles(hoy, 10), nivel: 'en_plazo' });
    expect(correosA(usuario.correo)[0].text).toContain('10 días hábiles');

    enviadosEnPruebas.length = 0;
    const r = await crear(token, { categoria: 'datos', tipo_datos: 'reclamo', asunto: `${MARCA} corregir mi teléfono` });
    expect(r.body.plazo).toMatchObject({ tipo: 'reclamo', dias_plazo: 15, fecha_limite: sumarDiasHabiles(hoy, 15) });
    expect(correosA(usuario.correo)[0].text).toContain('15 días hábiles');
    expect((await fila(r.body.id_solicitud)).tipo_datos).toBe('reclamo');
  });

  it('con un calendario conocido (Año Nuevo y Reyes de por medio) el límite es el esperado', async () => {
    const fin = await conSesionesLargas(900);
    const { token } = await nuevo();
    fin();
    const descongelar = await congelarAhora('10:00', '2027-12-20'); // lunes
    try {
      const c = await crear(token, { categoria: 'datos', tipo_datos: 'consulta' });
      const r = await crear(token, { categoria: 'datos', tipo_datos: 'reclamo' });
      expect(c.status).toBe(201);
      expect(c.body.plazo.fecha_limite).toBe('2028-01-03');
      expect(r.body.plazo.fecha_limite).toBe('2028-01-11');
    } finally {
      descongelar();
    }
  });

  it('la bandeja avisa «por vencer» (3 días hábiles o menos) y «vencida», y se apaga al cerrar', async () => {
    const { token } = await nuevo();
    const hoy = ahoraNegocio().fecha;
    const s = (await crear(token, { categoria: 'datos', tipo_datos: 'consulta', asunto: `${MARCA} plazo` })).body.id_solicitud;
    const nivel = async () => (await ver(admin, s)).body.plazo;
    expect(await nivel()).toMatchObject({ nivel: 'en_plazo' });
    await query('UPDATE soporte_solicitud SET fecha_limite = $2 WHERE id_solicitud = $1', [s, sumarDiasHabiles(hoy, 2)]);
    expect(await nivel()).toMatchObject({ nivel: 'por_vencer', dias_habiles: 2 });
    await query(`UPDATE soporte_solicitud SET fecha_limite = (now() AT TIME ZONE 'America/Bogota')::date WHERE id_solicitud = $1`, [s]);
    expect(await nivel()).toMatchObject({ nivel: 'por_vencer', dias_habiles: 0 }); // vence hoy: todavía a tiempo
    await query(`UPDATE soporte_solicitud SET fecha_limite = (now() AT TIME ZONE 'America/Bogota')::date - 7 WHERE id_solicitud = $1`, [s]);
    expect((await nivel())).toMatchObject({ nivel: 'vencida' });
    expect((await nivel()).dias_habiles).toBeLessThan(0);
    expect((await accion(token, s, 'cerrar')).body.plazo).toMatchObject({ nivel: 'cerrada', dias_habiles: null });
  });

  it('en la bandeja van primero, antes que las demás aunque sean más nuevas, ordenadas por su límite', async () => {
    const a = await nuevo();
    const b = await nuevo();
    const c = await nuevo();
    const otra = (await crear(a.token, { asunto: `${MARCA} orden otra` })).body.id_solicitud;
    const reclamo = (await crear(b.token, { categoria: 'datos', tipo_datos: 'reclamo', asunto: `${MARCA} orden reclamo` })).body.id_solicitud;
    const consulta = (await crear(c.token, { categoria: 'datos', tipo_datos: 'consulta', asunto: `${MARCA} orden consulta` })).body.id_solicitud;
    const r = await lista(admin, `?q=${encodeURIComponent(`${MARCA} orden`)}`);
    expect(r.body.items.map((i) => i.id_solicitud)).toEqual([consulta, reclamo, otra]); // la consulta vence antes que el reclamo
  });

  it('«datos personales» no gasta los topes de las demás ni al revés, y tiene los suyos', async () => {
    const { token } = await nuevo();
    await conTopes({ maxAbiertas: 1, maxNuevasDia: 1, datosMaxAbiertas: 2, datosMaxNuevasDia: 5 }, async () => {
      expect((await crear(token)).status).toBe(201);
      expect((await crear(token)).status).toBe(429);                                  // el tope general (1) se cumplió
      expect((await crear(token, { categoria: 'datos', tipo_datos: 'consulta' })).status).toBe(201);   // pero datos tiene el suyo
      expect((await crear(token, { categoria: 'datos', tipo_datos: 'reclamo' })).status).toBe(201);
      const tercera = await crear(token, { categoria: 'datos', tipo_datos: 'reclamo' });
      expect(tercera.status).toBe(429);
      expect(tercera.body.error).toMatchObject({ code: 'LIMITE_SOLICITUDES', details: { tipo: 'abiertas', correo_soporte: SOPORTE } });
      expect(tercera.body.error.message).toContain(SOPORTE); // al llegar al tope se ofrece el correo de soporte
    });
  });
});

describe('Quién ve qué', () => {
  it('una persona solo ve, responde, cierra y marca como vista lo SUYO; lo ajeno es 404 igual que lo que no existe', async () => {
    const a = await nuevo();
    const b = await nuevo();
    const delA = (await crear(a.token, { asunto: `${MARCA} privada de A` })).body.id_solicitud;
    for (const [metodo, ruta, cuerpoEnvio] of [
      ['get', `/api/v1/ayuda/solicitudes/${delA}`],
      ['post', `/api/v1/ayuda/solicitudes/${delA}/mensajes`, { texto: 'intruso' }],
      ['post', `/api/v1/ayuda/solicitudes/${delA}/cerrar`],
      ['post', `/api/v1/ayuda/solicitudes/${delA}/visto`],
    ]) {
      const r = await request(app)[metodo](ruta).set(auth(b.token)).send(cuerpoEnvio);
      expect(r.status, `${metodo} ${ruta}`).toBe(404);
      expect(r.body.error.code).toBe('NO_ENCONTRADO');
    }
    // Un profesional tampoco ve lo de un cliente.
    expect((await ver(carlos, delA)).status).toBe(404);
    // Y nada cambió.
    expect(await cuantosMensajes(delA)).toBe(1);
    expect((await fila(delA)).estado).toBe('Abierta');
    // Lo que no existe responde igual.
    expect((await ver(a.token, 2147483000)).status).toBe(404);
  });

  it('la lista de una persona solo trae lo suyo (el filtro sale de la sesión); el administrador ve todo, con la persona', async () => {
    const a = await nuevo();
    const b = await nuevo();
    const sa = (await crear(a.token, { asunto: `${MARCA} lista A`, categoria: 'cuenta' })).body.id_solicitud;
    const sb = (await crear(b.token, { asunto: `${MARCA} lista B`, categoria: 'pagos' })).body.id_solicitud;
    const q = `?q=${encodeURIComponent(`${MARCA} lista`)}`;

    const deA = await lista(a.token, q);
    expect(deA.body.items.map((i) => i.id_solicitud)).toEqual([sa]);
    expect(deA.body.items[0].persona).toBeUndefined();
    expect(deA.body.items[0]).toMatchObject({ respuesta_nueva: false, categoria_nombre: 'Mi cuenta', extracto: expect.any(String) });
    // Intentar pedir lo de otro no sirve: un parámetro de más se rechaza y los demás se ignoran.
    expect((await lista(a.token, `${q}&id_usuario=${b.usuario.id_usuario}`)).status).toBe(400);

    const todas = await lista(admin, q);
    expect(todas.body.total).toBe(2);
    expect(todas.body.items.map((i) => i.id_solicitud).sort()).toEqual([sa, sb].sort());
    const deB = todas.body.items.find((i) => i.id_solicitud === sb);
    expect(deB.persona).toMatchObject({ rol: 'Cliente', correo: b.usuario.correo });
    expect(deB.persona.nombre).toContain('Test');
  });

  it('solo el administrador reabre: el cliente y el profesional reciben 403', async () => {
    const a = await nuevo();
    const s = (await crear(a.token)).body.id_solicitud;
    await accion(a.token, s, 'cerrar');
    expect((await accion(a.token, s, 'reabrir')).status).toBe(403);
    expect((await accion(carlos, s, 'reabrir')).status).toBe(403);
    expect((await accion('', s, 'reabrir')).status).toBe(401);
    expect((await fila(s)).estado).toBe('Cerrada');
  });

  it('el administrador filtra por vista, categoría, nombre, correo y asunto; un comodín (%) no devuelve todo', async () => {
    const a = await nuevo();
    const b = await nuevo();
    const sa = (await crear(a.token, { asunto: `${MARCA} filtro A`, categoria: 'cuenta' })).body.id_solicitud;
    const sb = (await crear(b.token, { asunto: `${MARCA} filtro B`, categoria: 'datos', tipo_datos: 'consulta' })).body.id_solicitud;
    const base = `?q=${encodeURIComponent(`${MARCA} filtro`)}`;
    const ids = async (qs) => (await lista(admin, `${base}${qs}`)).body.items.map((i) => i.id_solicitud).sort();

    expect(await ids('&vista=por_atender')).toEqual([sa, sb].sort());
    expect(await ids('&vista=respondidas')).toEqual([]);
    expect(await ids('&categoria=datos')).toEqual([sb]);
    expect((await lista(admin, `?q=${encodeURIComponent(b.usuario.correo)}`)).body.items.map((i) => i.id_solicitud)).toEqual([sb]);
    expect((await lista(admin, `?q=${encodeURIComponent(a.usuario.correo.slice(0, 8))}`)).body.total).toBeGreaterThanOrEqual(1);
    expect((await lista(admin, `?q=${encodeURIComponent('100%')}`)).body.total).toBe(0);

    await responder(admin, sa);     // A → Respondida (sale de «por atender», entra en «respondidas»)
    await responder(admin, sb);     // B es de datos: responder NO la saca de «por atender»
    expect(await ids('&vista=respondidas')).toEqual([sa]);
    expect(await ids('&vista=por_atender')).toEqual([sb]);
    await accion(admin, sb, 'cerrar');
    expect(await ids('&vista=cerradas')).toEqual([sb]);
    expect(await ids('&vista=por_atender')).toEqual([]);
  });

  it('pagina el resultado', async () => {
    const a = await nuevo();
    for (let i = 0; i < 3; i += 1) await crear(a.token, { asunto: `${MARCA} pagina ${i}` });
    const q = `?q=${encodeURIComponent(`${MARCA} pagina`)}&limite=2`;
    const p1 = await lista(admin, `${q}&pagina=1`);
    const p2 = await lista(admin, `${q}&pagina=2`);
    expect(p1.body).toMatchObject({ total: 3, pagina: 1, limite: 2 });
    expect(p1.body.items).toHaveLength(2);
    expect(p2.body.items).toHaveLength(1);
    expect((await lista(admin, `${q}&pagina=9`)).body).toMatchObject({ total: 3, items: [] });
  });
});

describe('Estados, respuestas y correos', () => {
  it('Abierta → Respondida → Abierta → Cerrada → (admin) Abierta, con sus correos y sin repetir ninguno', async () => {
    const { token, usuario } = await nuevo();
    const s = (await crear(token, { asunto: `${MARCA} flujo` })).body.id_solicitud;
    enviadosEnPruebas.length = 0;

    // El equipo responde: la solicitud pasa a Respondida y a la persona le llega el texto.
    const r1 = await responder(admin, s, 'Ya revisamos tu caso.\n\nTe cuento qué hacer.');
    expect(r1.status).toBe(201);
    expect(r1.body.estado).toBe('Respondida');
    expect(r1.body.mensajes.map((m) => m.autor)).toEqual(['persona', 'equipo']);
    expect(r1.body.mensajes[1].id_admin).toBeUndefined();   // la persona no sabe QUÉ administrador respondió
    expect(r1.body.persona).toBeDefined();                    // el administrador sí ve a la persona
    const f1 = await fila(s);
    expect(f1.sin_responder_desde).toBeNull();
    expect(f1.primera_respuesta_en).not.toBeNull();
    const respuesta = correosA(usuario.correo);
    expect(respuesta).toHaveLength(1);
    expect(respuesta[0].subject).toBe(`Respuesta a tu solicitud #${s}`);
    expect(respuesta[0].text).toContain('Ya revisamos tu caso.');
    expect(respuesta[0].text).toContain('Te cuento qué hacer.');
    expect(respuesta[0].text).toContain(`/cliente/ayuda/${s}`);
    expect(respuesta[0].replyTo).toContain(SOPORTE);          // contestar el correo escribe al buzón de soporte
    expect(correosA(SOPORTE)).toHaveLength(0);

    // La persona ve «Respuesta nueva» hasta que la abre.
    expect((await ver(token, s)).body.respuesta_nueva).toBe(true);
    expect((await lista(token, `?q=${MARCA}%20flujo`)).body.items[0].respuesta_nueva).toBe(true);
    const antes = (await fila(s)).actualizada_en;
    expect((await accion(token, s, 'visto')).body).toEqual({ ok: true });
    expect((await ver(token, s)).body.respuesta_nueva).toBe(false);
    expect((await fila(s)).actualizada_en).toEqual(antes);    // ver no es actividad

    // La persona contesta: vuelve a Abierta y soporte recibe UN aviso («responder a» la persona).
    enviadosEnPruebas.length = 0;
    const r2 = await responder(token, s, 'Gracias, una duda más.');
    expect(r2.status).toBe(201);
    expect(r2.body.estado).toBe('Abierta');
    expect((await fila(s)).sin_responder_desde).not.toBeNull();
    expect(correosA(SOPORTE)).toHaveLength(1);
    expect(correosA(SOPORTE)[0].subject).toContain(`Nuevo mensaje en la solicitud #${s}`);
    expect(correosA(SOPORTE)[0].replyTo).toContain(`<${usuario.correo}>`);

    // Si escribe otra vez mientras espera, NO hay otro correo: el aviso sigue pendiente en la bandeja.
    enviadosEnPruebas.length = 0;
    expect((await responder(token, s, 'Otro dato que olvidé.')).status).toBe(201);
    expect(enviadosEnPruebas).toHaveLength(0);

    // La persona cierra («Ya quedó resuelta»): ya no admite mensajes.
    const cierre = await accion(token, s, 'cerrar');
    expect(cierre.status).toBe(200);
    expect(cierre.body).toMatchObject({ estado: 'Cerrada', cerrada_por: 'persona' });
    for (const quien of [token, admin]) {
      const r = await responder(quien, s, 'Esto ya no entra.');
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('SOLICITUD_CERRADA');
    }
    expect(await cuantosMensajes(s)).toBe(4);

    // Solo el administrador reabre, y vuelve a la lista de lo que hay que atender.
    const reabierta = await accion(admin, s, 'reabrir');
    expect(reabierta.body).toMatchObject({ estado: 'Abierta', cerrada_en: null, cerrada_por: null });
    expect((await fila(s)).sin_responder_desde).not.toBeNull();
    expect((await responder(admin, s, 'Reabrí tu solicitud.')).status).toBe(201);
  });

  it('en «datos personales» el correo a la persona NO lleva la respuesta, solo el aviso y el enlace; el de soporte tampoco lleva el mensaje', async () => {
    const { token, usuario } = await nuevo();
    const s = (await crear(token, { categoria: 'datos', tipo_datos: 'reclamo', asunto: `${MARCA} reclamo`, mensaje: 'SECRETO-DEL-RECLAMO quiero corregir mi dirección.' })).body.id_solicitud;
    expect(correosA(SOPORTE)[0].text).not.toContain('SECRETO-DEL-RECLAMO');
    expect(correosA(SOPORTE)[0].text).toContain('solo se ve en la bandeja');
    expect(correosA(SOPORTE)[0].text).toContain('15 días hábiles');
    enviadosEnPruebas.length = 0;

    await responder(admin, s, 'SECRETO-DE-LA-RESPUESTA ya la corregimos.');
    const correo = correosA(usuario.correo)[0];
    expect(correo.text).not.toContain('SECRETO-DE-LA-RESPUESTA');
    expect(correo.text).toContain(`/cliente/ayuda/${s}`);
    expect(correo.text).toContain('datos personales');
    // Dentro de la app sí se ve.
    expect((await ver(token, s)).body.mensajes.at(-1).texto).toContain('SECRETO-DE-LA-RESPUESTA');
  });

  it('«datos personales» nunca se cierra sola (la prueba del autocierre está en Mantenimiento) y la persona sí puede cerrarla', async () => {
    const { token } = await nuevo();
    const s = (await crear(token, { categoria: 'datos', tipo_datos: 'consulta' })).body.id_solicitud;
    expect((await accion(token, s, 'cerrar')).body.cerrada_por).toBe('persona');
  });

  it('cerrar dos veces no es un error; reabrir una abierta tampoco', async () => {
    const { token } = await nuevo();
    const s = (await crear(token)).body.id_solicitud;
    expect((await accion(admin, s, 'reabrir')).body.estado).toBe('Abierta');
    expect((await accion(token, s, 'cerrar')).body.estado).toBe('Cerrada');
    const otra = await accion(token, s, 'cerrar');
    expect(otra.status).toBe(200);
    expect(otra.body.cerrada_por).toBe('persona');
  });

  it('el administrador también puede cerrar: queda «equipo»', async () => {
    const { token } = await nuevo();
    const s = (await crear(token)).body.id_solicitud;
    expect((await accion(admin, s, 'cerrar')).body).toMatchObject({ estado: 'Cerrada', cerrada_por: 'equipo' });
  });

  it('el mismo mensaje reenviado con la misma clave no se duplica ni repite el correo', async () => {
    const { token, usuario } = await nuevo();
    const s = (await crear(token)).body.id_solicitud;
    await responder(admin, s);
    enviadosEnPruebas.length = 0;
    const clave = randomUUID();
    const a = await responder(admin, s, 'Respuesta única.', { clave });
    const b = await responder(admin, s, 'Respuesta única.', { clave });
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(await cuantosMensajes(s)).toBe(3);
    expect(correosA(usuario.correo)).toHaveLength(1);
    // Aun cerrada, repetir el envío ya guardado no da error.
    await accion(admin, s, 'cerrar');
    expect((await responder(admin, s, 'Respuesta única.', { clave })).status).toBe(200);
  });

  it('valida el mensaje: obligatorio, hasta 2000 caracteres y sin campos de más', async () => {
    const { token } = await nuevo();
    const s = (await crear(token)).body.id_solicitud;
    for (const malo of [{}, { texto: '' }, { texto: ' ' }, { texto: 'x'.repeat(2001) }, { texto: 'hola', otro: 1 }, { texto: 'hola', clave: 'nada' }]) {
      const r = await request(app).post(`/api/v1/ayuda/solicitudes/${s}/mensajes`).set(auth(token)).send(malo);
      expect(r.status, JSON.stringify(malo).slice(0, 40)).toBe(400);
    }
    expect(await cuantosMensajes(s)).toBe(1);
  });

  it('el resumen: la persona ve sus respuestas nuevas; el administrador, lo que hay por atender y los plazos', async () => {
    const { token } = await nuevo();
    const s = (await crear(token, { asunto: `${MARCA} resumen` })).body.id_solicitud;
    const base = (await request(app).get('/api/v1/ayuda/resumen').set(auth(admin))).body;
    expect(base).toMatchObject({ por_atender: expect.any(Number), respondidas: expect.any(Number), datos_abiertas: expect.any(Number), datos_por_vencer: expect.any(Number), datos_vencidas: expect.any(Number) });
    expect((await request(app).get('/api/v1/ayuda/resumen').set(auth(token))).body).toEqual({ respuestas_nuevas: 0, abiertas: 1 });

    await responder(admin, s);
    expect((await request(app).get('/api/v1/ayuda/resumen').set(auth(token))).body).toEqual({ respuestas_nuevas: 1, abiertas: 1 });
    const despues = (await request(app).get('/api/v1/ayuda/resumen').set(auth(admin))).body;
    expect(despues.por_atender).toBe(base.por_atender - 1);
    expect(despues.respondidas).toBe(base.respondidas + 1);
    expect((await request(app).get('/api/v1/ayuda/resumen')).status).toBe(401);
  });
});

describe('Dos acciones a la vez', () => {
  it('respuesta y cierre simultáneos nunca dejan un estado a medias (8 rondas)', async () => {
    const { token } = await nuevo();
    for (let i = 0; i < 8; i += 1) {
      const s = (await crear(token, { asunto: `${MARCA} carrera ${i}` })).body.id_solicitud;
      const [resp, cierre] = await Promise.all([responder(admin, s, `Respuesta ${i}`), accion(token, s, 'cerrar')]);
      expect([201, 409], `respuesta ronda ${i}`).toContain(resp.status);
      expect(cierre.status, `cierre ronda ${i}`).toBe(200);
      const f = await fila(s);
      expect(f.estado).toBe('Cerrada');                   // el cierre siempre gana al final
      expect(f.cerrada_en).not.toBeNull();
      expect(f.cerrada_por).toBe('persona');
      expect(await cuantosMensajes(s)).toBe(resp.status === 201 ? 2 : 1); // un 409 no deja mensaje; un 201 sí
    }
  });

  it('dos cierres a la vez cierran una sola vez', async () => {
    const { token } = await nuevo();
    const s = (await crear(token)).body.id_solicitud;
    const [a, b] = await Promise.all([accion(token, s, 'cerrar'), accion(admin, s, 'cerrar')]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect((await fila(s)).estado).toBe('Cerrada');
  });

  it('responder, cerrar y reabrir ESPERAN a quien tiene bloqueada la fila (SELECT … FOR UPDATE), y después completan', async () => {
    const { token } = await nuevo();
    const s = (await crear(token, { asunto: `${MARCA} bloqueo` })).body.id_solicitud;
    await responder(admin, s); // Respondida
    const c = await pool.connect();
    const terminadas = [];
    try {
      await c.query('BEGIN');
      await c.query('SELECT 1 FROM soporte_solicitud WHERE id_solicitud = $1 FOR UPDATE', [s]);
      const lanzar = (nombre, peticion) => peticion.then((r) => { terminadas.push(nombre); return r; });
      const pendientes = [
        lanzar('responder', responder(admin, s, 'Respuesta bloqueada.')),
        lanzar('cerrar', accion(token, s, 'cerrar')),
        lanzar('reabrir', accion(admin, s, 'reabrir')),
      ];
      await dormir(500);
      expect(terminadas).toEqual([]);          // ninguna avanzó: todas están esperando la fila
      await c.query('COMMIT');
      const [r1, r2, r3] = await Promise.all(pendientes);
      expect([r1.status, r2.status, r3.status].every((x) => x < 500)).toBe(true);
    } finally {
      c.release();
    }
    const f = await fila(s);
    expect((f.estado === 'Cerrada') === (f.cerrada_en !== null)).toBe(true);
    expect((f.estado === 'Cerrada') === (f.cerrada_por !== null)).toBe(true);
  });
});

describe('Topes contra el abuso', () => {
  it('solicitudes sin cerrar: al llegar al tope responde 429 con el correo de soporte; cerrar una libera el cupo; y NO se pierde lo escrito', async () => {
    const { token } = await nuevo();
    await conTopes({ maxAbiertas: 2, maxNuevasDia: 100 }, async () => {
      const primera = (await crear(token, { asunto: `${MARCA} tope 1` })).body.id_solicitud;
      expect((await crear(token, { asunto: `${MARCA} tope 2` })).status).toBe(201);

      const lo_escrito = cuerpo({ asunto: `${MARCA} tope 3`, mensaje: 'Mensaje largo que la persona NO debe perder al llegar al tope.' });
      const bloqueada = await request(app).post('/api/v1/ayuda/solicitudes').set(auth(token)).send(lo_escrito);
      expect(bloqueada.status).toBe(429);
      expect(bloqueada.body.error).toMatchObject({ code: 'LIMITE_SOLICITUDES', details: { tipo: 'abiertas', correo_soporte: SOPORTE } });
      expect(bloqueada.body.error.message).toContain(SOPORTE);
      expect((await query('SELECT count(*)::int AS n FROM soporte_solicitud WHERE asunto = $1', [lo_escrito.asunto])).rows[0].n).toBe(0);

      await accion(token, primera, 'cerrar');
      // El MISMO envío (misma clave) entra ahora, sin que la persona reescriba nada.
      const reintento = await request(app).post('/api/v1/ayuda/solicitudes').set(auth(token)).send(lo_escrito);
      expect(reintento.status).toBe(201);
      expect(reintento.body.mensajes[0].texto).toBe(lo_escrito.mensaje);
    });
  });

  it('un reintento de lo que YA se guardó no choca con el tope', async () => {
    const { token } = await nuevo();
    await conTopes({ maxAbiertas: 1 }, async () => {
      const body = cuerpo({ asunto: `${MARCA} tope reintento` });
      expect((await request(app).post('/api/v1/ayuda/solicitudes').set(auth(token)).send(body)).status).toBe(201);
      expect((await request(app).post('/api/v1/ayuda/solicitudes').set(auth(token)).send(body)).status).toBe(200);
    });
  });

  it('solicitudes nuevas en 24 horas', async () => {
    const { token } = await nuevo();
    await conTopes({ maxAbiertas: 100, maxNuevasDia: 2 }, async () => {
      const a = (await crear(token)).body.id_solicitud;
      const b = (await crear(token)).body.id_solicitud;
      await accion(token, a, 'cerrar');
      await accion(token, b, 'cerrar');
      const r = await crear(token);
      expect(r.status).toBe(429);
      expect(r.body.error.details.tipo).toBe('diario');
    });
  });

  it('mensajes por solicitud y por día; la respuesta del equipo no cuenta', async () => {
    const { token } = await nuevo();
    await conTopes({ maxMensajesSolicitud: 3 }, async () => {
      const s = (await crear(token)).body.id_solicitud;              // mensaje 1 de la persona
      for (let i = 0; i < 3; i += 1) await responder(admin, s);       // el equipo no cuenta
      expect((await responder(token, s, 'segundo')).status).toBe(201);
      expect((await responder(token, s, 'tercero')).status).toBe(201);
      const r = await responder(token, s, 'cuarto');
      expect(r.status).toBe(429);
      expect(r.body.error.details).toMatchObject({ tipo: 'mensajes_solicitud', correo_soporte: SOPORTE });
      expect((await responder(admin, s, 'el equipo sigue pudiendo')).status).toBe(201);
    });
    const otra = await nuevo();
    await conTopes({ maxMensajesDia: 2, maxMensajesSolicitud: 100 }, async () => {
      const s = (await crear(otra.token)).body.id_solicitud;
      expect((await responder(otra.token, s, 'dos')).status).toBe(201);
      const r = await responder(otra.token, s, 'tres');
      expect(r.status).toBe(429);
      expect(r.body.error.details.tipo).toBe('mensajes_dia');
      // Los mensajes de «datos personales» cuentan aparte: un reclamo no se bloquea por haber hablado mucho de lo demás.
      expect((await crear(otra.token, { categoria: 'datos', tipo_datos: 'consulta' })).status).toBe(201);
    });
  });

  it('los topes son por persona: lo que gaste una no afecta a otra', async () => {
    const a = await nuevo();
    const b = await nuevo();
    await conTopes({ maxAbiertas: 1 }, async () => {
      expect((await crear(a.token)).status).toBe(201);
      expect((await crear(a.token)).status).toBe(429);
      expect((await crear(b.token)).status).toBe(201);
    });
  });

  it('con topes bajos y dos peticiones a la vez, el tope se cumple exacto (no se cuela una de más)', async () => {
    const { token, usuario } = await nuevo();
    await conTopes({ maxAbiertas: 2 }, async () => {
      const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => crear(token, { asunto: `${MARCA} exacto ${i}` })));
      expect(rs.filter((r) => r.status === 201)).toHaveLength(2);
      expect(rs.filter((r) => r.status === 429)).toHaveLength(4);
      expect((await query('SELECT count(*)::int AS n FROM soporte_solicitud WHERE id_usuario = $1', [usuario.id_usuario])).rows[0].n).toBe(2);
    });
  });

  it('el aviso a soporte tiene tope por hora: lo que sobra se queda en la bandeja, sin correo', async () => {
    await query(`DELETE FROM notificacion_enviada WHERE tipo = 'ayuda_aviso_soporte'`);
    const a = await nuevo();
    const b = await nuevo();
    await conTopes({ avisosMaxHora: 1 }, async () => {
      expect((await crear(a.token, { asunto: `${MARCA} aviso 1` })).status).toBe(201);
      const segunda = await crear(b.token, { asunto: `${MARCA} aviso 2` });
      expect(segunda.status).toBe(201);
      expect(correosA(SOPORTE)).toHaveLength(1);
      expect(correosA(b.usuario.correo)).toHaveLength(1);            // la persona sí recibe su confirmación
      expect((await ver(admin, segunda.body.id_solicitud)).status).toBe(200); // y el administrador la ve en la bandeja
    });
  });
});

describe('Mantenimiento: cierre automático y retención', () => {
  /** Una solicitud Respondida (o Cerrada) con su fecha de actividad movida al pasado. */
  async function respondida(token, { dias, datos = false } = {}) {
    const s = (await crear(token, datos ? { categoria: 'datos', tipo_datos: 'reclamo' } : {})).body.id_solicitud;
    await responder(admin, s);
    await query(`UPDATE soporte_solicitud SET ultima_respuesta_en = now() - make_interval(days => $2::int) WHERE id_solicitud = $1`, [s, dias]);
    return s;
  }
  async function cerradaHace(token, meses, { datos = false } = {}) {
    const s = (await crear(token, datos ? { categoria: 'datos', tipo_datos: 'consulta' } : {})).body.id_solicitud;
    await accion(token, s, 'cerrar');
    await query(`UPDATE soporte_solicitud SET cerrada_en = now() - make_interval(months => $2::int) WHERE id_solicitud = $1`, [s, meses]);
    return s;
  }

  it('cierra las Respondidas sin contestar tras 14 días; no toca las recientes, las Abiertas ni «datos personales»', async () => {
    const { token } = await nuevo();
    const vieja = await respondida(token, { dias: 15 });
    const reciente = await respondida(token, { dias: 13 });
    const datos = await respondida(token, { dias: 90, datos: true });
    const abierta = (await crear(token)).body.id_solicitud;
    await query(`UPDATE soporte_solicitud SET creada_en = now() - interval '90 days', sin_responder_desde = now() - interval '90 days' WHERE id_solicitud = $1`, [abierta]);

    const cerradas = await autocerrar();
    expect(cerradas).toBeGreaterThanOrEqual(1);
    expect(await fila(vieja)).toMatchObject({ estado: 'Cerrada', cerrada_por: 'sistema' });
    expect((await fila(vieja)).cerrada_en).not.toBeNull();
    expect((await fila(reciente)).estado).toBe('Respondida');
    expect((await fila(datos)).estado).toBe('Respondida');      // «datos personales» NUNCA se cierra sola
    expect((await fila(abierta)).estado).toBe('Abierta');
    expect((await ver(token, vieja)).body).toMatchObject({ estado: 'Cerrada', cerrada_por: 'sistema' });
  });

  it('AYUDA_AUTOCIERRE_DIAS=0 lo apaga', async () => {
    const { token } = await nuevo();
    const vieja = await respondida(token, { dias: 400 });
    await conTopes({ autocierreDias: 0 }, async () => expect(await autocerrar()).toBe(0));
    expect((await fila(vieja)).estado).toBe('Respondida');
    await autocerrar(); // la deja cerrada para no ensuciar el resto
  });

  it('la retención está APAGADA por defecto: sin variable configurada no borra nada, ni siquiera lo muy viejo', async () => {
    const { token } = await nuevo();
    const vieja = await cerradaHace(token, 60);
    const vieja2 = await cerradaHace(token, 60, { datos: true });
    const r = await depurar();
    expect(r).toEqual({ activa: false, simulacro: false, generales: 0, datos: 0, borradas: 0 });
    expect(await fila(vieja)).toBeDefined();
    expect(await fila(vieja2)).toBeDefined();
  });

  it('el simulacro solo CUENTA: con la propuesta de 12 y 24 meses si no hay variables, o con las configuradas; no borra nada', async () => {
    const { token } = await nuevo();
    const antes = await depurar({ simulacro: true });
    const g13 = await cerradaHace(token, 13);
    const g6 = await cerradaHace(token, 6);
    const d25 = await cerradaHace(token, 25, { datos: true });
    const d13 = await cerradaHace(token, 13, { datos: true });
    const despues = await depurar({ simulacro: true });
    expect(despues).toMatchObject({ activa: false, simulacro: true, borradas: 0 });
    expect(despues.generales - antes.generales).toBe(1);   // g13 (g6 no llega a 12 meses)
    expect(despues.datos - antes.datos).toBe(1);           // d25 (d13 no llega a 24 meses)
    // Con 3 meses configurados para las generales cuenta g13 y g6.
    await conTopes({ retencionMeses: 3 }, async () => {
      const conf = await depurar({ simulacro: true });
      expect(conf.activa).toBe(true);
      expect(conf.generales - antes.generales).toBe(2);
    });
    for (const id of [g13, g6, d25, d13]) expect(await fila(id)).toBeDefined(); // nada se borró
  });

  it('activada, borra SOLO las cerradas que superan los meses de su clase, con sus mensajes y avisos; nunca las abiertas ni las respondidas', async () => {
    const { token } = await nuevo();
    const viejaGeneral = await cerradaHace(token, 14);
    const recienteGeneral = await cerradaHace(token, 2);
    const viejaDatos = await cerradaHace(token, 30, { datos: true });
    const datosIntermedia = await cerradaHace(token, 14, { datos: true });  // más vieja que las generales, menos que su propio plazo
    const abiertaVieja = (await crear(token)).body.id_solicitud;
    await query(`UPDATE soporte_solicitud SET creada_en = now() - interval '5 years' WHERE id_solicitud = $1`, [abiertaVieja]);
    const respondidaVieja = await respondida(token, { dias: 1 });
    await query(`UPDATE soporte_solicitud SET creada_en = now() - interval '5 years' WHERE id_solicitud = $1`, [respondidaVieja]);

    expect((await query(`SELECT count(*)::int AS n FROM notificacion_enviada WHERE tipo = 'ayuda_recibida' AND id_entidad = $1`, [viejaGeneral])).rows[0].n).toBe(1);

    const r = await conTopes({ retencionMeses: 12, retencionDatosMeses: 24 }, () => depurar());
    expect(r).toMatchObject({ activa: true, simulacro: false });
    expect(r.generales).toBeGreaterThanOrEqual(1);
    expect(r.datos).toBeGreaterThanOrEqual(1);
    expect(r.borradas).toBe(r.generales + r.datos);

    expect(await fila(viejaGeneral)).toBeUndefined();
    expect(await fila(viejaDatos)).toBeUndefined();
    expect(await cuantosMensajes(viejaGeneral)).toBe(0);                  // los mensajes se van con la solicitud
    expect((await query(`SELECT count(*)::int AS n FROM notificacion_enviada WHERE tipo LIKE 'ayuda_%' AND id_entidad = ANY($1)`, [[viejaGeneral, viejaDatos]])).rows[0].n).toBe(0);
    for (const id of [recienteGeneral, datosIntermedia, abiertaVieja, respondidaVieja]) expect(await fila(id), `id ${id}`).toBeDefined();
  });

  it('solo se configura una clase: la otra no se toca', async () => {
    const { token } = await nuevo();
    const general = await cerradaHace(token, 40);
    const datos = await cerradaHace(token, 40, { datos: true });
    await conTopes({ retencionMeses: 12, retencionDatosMeses: 0 }, () => depurar());
    expect(await fila(general)).toBeUndefined();
    expect(await fila(datos)).toBeDefined();
    await conTopes({ retencionMeses: 0, retencionDatosMeses: 24 }, () => depurar());
    expect(await fila(datos)).toBeUndefined();
  });

  it('el planificador (POST /internal/recordatorios) también corre el mantenimiento, apagada la retención, y no rompe los recordatorios', async () => {
    const antes = env.cronSecret;
    env.cronSecret = 's'.repeat(40);
    try {
      const { token } = await nuevo();
      const vieja = await respondida(token, { dias: 20 });
      const r = await request(app).post('/api/v1/internal/recordatorios').set('X-Cron-Secret', env.cronSecret).send({});
      expect(r.status).toBe(200);
      expect(r.body).toHaveProperty('cita24h');
      expect(r.body.ayuda.autocierre).toBeGreaterThanOrEqual(1);
      expect(r.body.ayuda.depuracion).toMatchObject({ activa: false, borradas: 0 });
      expect((await fila(vieja)).estado).toBe('Cerrada');
      const sim = await request(app).post('/api/v1/internal/recordatorios').set('X-Cron-Secret', env.cronSecret).send({ simulacro_ayuda: true });
      expect(sim.body.ayuda.depuracion.simulacro).toBe(true);
    } finally {
      env.cronSecret = antes;
    }
  });

  it('mantenimiento() devuelve ambos resultados', async () => {
    const r = await mantenimiento({ simulacro: true });
    expect(r).toMatchObject({ autocierre: expect.any(Number), depuracion: { simulacro: true } });
  });
});

describe('«Mis datos personales»: cierre, plazo respondido y correos sin asunto', () => {
  const datos = (token, o = {}) => crear(token, { categoria: 'datos', tipo_datos: 'consulta', asunto: `${MARCA} datos`, ...o });
  const resumenAdmin = async () => (await request(app).get('/api/v1/ayuda/resumen').set(auth(admin))).body;

  it('el administrador NO puede cerrar una de datos personales que el equipo no ha respondido (409 claro); la persona sí cierra la suya', async () => {
    const { token } = await nuevo();
    const s = (await datos(token)).body.id_solicitud;
    const r = await accion(admin, s, 'cerrar');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('DATOS_SIN_RESPUESTA');
    expect(r.body.error.message).toContain('aún no la ha respondido');
    expect(await fila(s)).toMatchObject({ estado: 'Abierta', cerrada_en: null, cerrada_por: null }); // no cambió nada

    // Un mensaje de la PERSONA no cuenta como respuesta del equipo.
    await responder(token, s, 'Otro mensaje mío.');
    expect((await accion(admin, s, 'cerrar')).status).toBe(409);

    // Ya respondida, el administrador puede cerrarla.
    expect((await responder(admin, s, 'Aquí está la respuesta.')).status).toBe(201);
    expect((await accion(admin, s, 'cerrar')).body).toMatchObject({ estado: 'Cerrada', cerrada_por: 'equipo' });

    // La persona cierra la suya aunque nadie la haya respondido.
    const propia = (await datos(token, { asunto: `${MARCA} datos propia` })).body.id_solicitud;
    expect((await accion(token, propia, 'cerrar')).body).toMatchObject({ estado: 'Cerrada', cerrada_por: 'persona' });
  });

  it('el límite solo aplica a «datos personales»: el administrador sí cierra las demás sin respuesta, y reabrir una de datos respondida la deja cerrable', async () => {
    const { token } = await nuevo();
    const otra = (await crear(token, { asunto: `${MARCA} otra sin respuesta` })).body.id_solicitud;
    expect((await accion(admin, otra, 'cerrar')).status).toBe(200);
    const s = (await datos(token)).body.id_solicitud;
    await responder(admin, s);
    await accion(token, s, 'cerrar');
    expect((await accion(admin, s, 'reabrir')).status).toBe(200);
    expect((await accion(admin, s, 'cerrar')).status).toBe(200); // ya hubo respuesta del equipo: sigue siendo cerrable
  });

  it('respuesta y cierre del administrador a la vez: nunca queda cerrada sin respuesta (10 rondas, orden mezclado)', async () => {
    const { token } = await nuevo();
    let cerrada = 0;
    let rechazada = 0;
    for (let i = 0; i < 10; i += 1) {
      const s = (await datos(token, { asunto: `${MARCA} carrera datos ${i}` })).body.id_solicitud;
      const lanzar = [() => responder(admin, s, `Respuesta ${i}`), () => accion(admin, s, 'cerrar')];
      if (i % 2) lanzar.reverse();
      const rs = await Promise.all(lanzar.map((f) => f()));
      const resp = i % 2 ? rs[1] : rs[0];
      const cierre = i % 2 ? rs[0] : rs[1];
      const f = await fila(s);
      expect([201, 409], `respuesta ronda ${i}`).toContain(resp.status);
      expect([200, 409], `cierre ronda ${i}`).toContain(cierre.status);
      if (cierre.status === 200) {
        // El cierre ganó DESPUÉS de la respuesta: por eso quedó cerrada y hay respuesta del equipo.
        cerrada += 1;
        expect(resp.status).toBe(201);
        expect(f).toMatchObject({ estado: 'Cerrada', cerrada_por: 'equipo' });
        expect(f.primera_respuesta_en).not.toBeNull();
        expect(await cuantosMensajes(s)).toBe(2);
      } else {
        // El cierre llegó ANTES: se rechazó y la respuesta quedó guardada.
        rechazada += 1;
        expect(cierre.body.error.code).toBe('DATOS_SIN_RESPUESTA');
        expect(resp.status).toBe(201);
        expect(f).toMatchObject({ estado: 'Respondida', cerrada_en: null });
        expect(await cuantosMensajes(s)).toBe(2);
      }
      // Invariante: una cerrada por el equipo siempre tiene respuesta del equipo.
      expect(f.estado === 'Cerrada' && !f.primera_respuesta_en).toBe(false);
    }
    expect(cerrada + rechazada).toBe(10);
  });

  it('con la fila bloqueada, el cierre del administrador espera y se decide con lo que quedó guardado', async () => {
    const { token } = await nuevo();
    const s = (await datos(token)).body.id_solicitud;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT 1 FROM soporte_solicitud WHERE id_solicitud = $1 FOR UPDATE', [s]);
      const cierre = accion(admin, s, 'cerrar').then((r) => r); // queda esperando el bloqueo
      await dormir(300);
      // Mientras tanto otra sesión registra la respuesta del equipo y confirma.
      await c.query(`UPDATE soporte_solicitud SET primera_respuesta_en = now(), ultima_respuesta_en = now(), estado = 'Respondida' WHERE id_solicitud = $1`, [s]);
      await c.query('COMMIT');
      const r = await cierre;
      expect(r.status).toBe(200); // vio la respuesta ya confirmada, no la fila vieja
      expect(r.body.estado).toBe('Cerrada');
    } finally {
      c.release();
    }
  });

  it('desde la primera respuesta el plazo deja de correr: «respondida», sin «por vencer» ni «vencida»; sigue visible hasta cerrarla', async () => {
    const { token } = await nuevo();
    const s = (await datos(token)).body.id_solicitud;
    await query(`UPDATE soporte_solicitud SET fecha_limite = (now() AT TIME ZONE 'America/Bogota')::date - 7 WHERE id_solicitud = $1`, [s]);
    expect((await ver(admin, s)).body.plazo).toMatchObject({ nivel: 'vencida' });
    const antes = await resumenAdmin();

    await responder(admin, s, 'Respondida con retraso.');
    for (const quien of [admin, token]) {
      const d = (await ver(quien, s)).body;
      expect(d.estado).toBe('Respondida');
      expect(d.plazo).toMatchObject({ tipo: 'consulta', nivel: 'respondida', dias_habiles: null });
      expect(d.plazo.respondida_en).toBe(d.primera_respuesta_en);
      expect(d.plazo.fecha_limite).toBeTruthy();
    }
    // En la lista también, y sigue en «por atender» hasta que se cierre.
    const enLista = (await lista(admin, `?vista=por_atender&q=${encodeURIComponent(`${MARCA} datos`)}`)).body.items.find((i) => i.id_solicitud === s);
    expect(enLista.plazo.nivel).toBe('respondida');

    // El resumen separa lo vencido SIN responder de lo respondido por cerrar.
    const despues = await resumenAdmin();
    expect(despues.datos_vencidas).toBe(antes.datos_vencidas - 1);
    expect(despues.datos_sin_responder).toBe(antes.datos_sin_responder - 1);
    expect(despues.datos_respondidas).toBe(antes.datos_respondidas + 1);
    expect(despues.datos_abiertas).toBe(antes.datos_abiertas);

    // Si la persona vuelve a escribir, el plazo SIGUE cumplido (no vuelve a «vencida»).
    await responder(token, s, 'Una duda más.');
    expect((await ver(admin, s)).body).toMatchObject({ estado: 'Abierta', plazo: { nivel: 'respondida' } });
    await accion(admin, s, 'cerrar');
    expect((await ver(admin, s)).body.plazo).toMatchObject({ nivel: 'cerrada' });
  });

  it('en la bandeja, las de datos SIN responder van primero; las ya respondidas pasan al orden normal', async () => {
    const a = await nuevo();
    const b = await nuevo();
    const sinResponder = (await datos(a.token, { asunto: `${MARCA} orden2 sin` })).body.id_solicitud;
    const respondida = (await datos(b.token, { tipo_datos: 'reclamo', asunto: `${MARCA} orden2 resp` })).body.id_solicitud;
    const otra = (await crear(a.token, { asunto: `${MARCA} orden2 otra` })).body.id_solicitud;
    await responder(admin, respondida);
    const r = await lista(admin, `?q=${encodeURIComponent(`${MARCA} orden2`)}`);
    const ids = r.body.items.map((i) => i.id_solicitud);
    expect(ids[0]).toBe(sinResponder);
    expect(ids.indexOf(otra)).toBeLessThan(ids.indexOf(respondida)); // la respondida ya no tiene prioridad sobre lo que espera al equipo
  });

  it('los TRES correos de «datos personales» llevan número, tipo, plazo y enlace, pero NUNCA el asunto que escribió la persona', async () => {
    const { token, usuario } = await nuevo();
    const ASUNTO = `${MARCA} ASUNTO-PRIVADO-DEL-TITULAR`;
    const s = (await datos(token, { tipo_datos: 'reclamo', asunto: ASUNTO, mensaje: 'MENSAJE-PRIVADO quiero revocar mi autorización.' })).body.id_solicitud;
    const completo = (m) => [m.subject, m.text, m.html].join('\n');

    // 1) A la persona: «Recibimos tu solicitud».
    const recibida = correosA(usuario.correo);
    expect(recibida).toHaveLength(1);
    expect(completo(recibida[0])).not.toContain('ASUNTO-PRIVADO');
    expect(completo(recibida[0])).not.toContain('MENSAJE-PRIVADO');
    expect(recibida[0].subject).toBe(`Recibimos tu solicitud #${s}`);
    expect(recibida[0].text).toContain('reclamo');
    expect(recibida[0].text).toContain('15 días hábiles');
    expect(recibida[0].text).toContain(`/cliente/ayuda/${s}`);

    // 2) A soporte: «Nueva solicitud» (sin asunto, ni en el título del correo ni en el cuerpo; tampoco el texto).
    const aviso = correosA(SOPORTE);
    expect(aviso).toHaveLength(1);
    expect(completo(aviso[0])).not.toContain('ASUNTO-PRIVADO');
    expect(completo(aviso[0])).not.toContain('MENSAJE-PRIVADO');
    expect(aviso[0].subject).toBe(`Nueva solicitud #${s} · datos personales (reclamo)`);
    expect(aviso[0].text).toContain('15 días hábiles');
    expect(aviso[0].text).toContain('a más tardar el');
    expect(aviso[0].text).not.toContain('antes del');
    expect(aviso[0].text).toContain(`/admin/ayuda/${s}`);

    // 3) A la persona: «Respondimos tu solicitud» (sin el texto de la respuesta ni el asunto).
    enviadosEnPruebas.length = 0;
    await responder(admin, s, 'RESPUESTA-PRIVADA ya lo hicimos.');
    const respuesta = correosA(usuario.correo);
    expect(respuesta).toHaveLength(1);
    expect(completo(respuesta[0])).not.toContain('ASUNTO-PRIVADO');
    expect(completo(respuesta[0])).not.toContain('RESPUESTA-PRIVADA');
    expect(respuesta[0].text).toContain(`#${s}`);
    expect(respuesta[0].text).toContain('reclamo');
    expect(respuesta[0].text).toContain(`/cliente/ayuda/${s}`);

    // Y cuando la persona vuelve a escribir, el aviso a soporte tampoco lleva asunto ni texto, y ya no pide plazo.
    enviadosEnPruebas.length = 0;
    await responder(token, s, 'OTRO-MENSAJE-PRIVADO una duda.');
    const volvio = correosA(SOPORTE);
    expect(volvio).toHaveLength(1);
    expect(completo(volvio[0])).not.toContain('ASUNTO-PRIVADO');
    expect(completo(volvio[0])).not.toContain('OTRO-MENSAJE-PRIVADO');
    expect(volvio[0].subject).toBe(`Nuevo mensaje en la solicitud #${s} · datos personales (reclamo)`);
    expect(volvio[0].text).toContain('ya respondió');
  });

  it('las demás categorías NO cambian: su correo sigue llevando el asunto y el texto', async () => {
    const { token, usuario } = await nuevo();
    const s = (await crear(token, { categoria: 'pagos', asunto: `${MARCA} ASUNTO-VISIBLE`, mensaje: 'TEXTO-VISIBLE del cobro.' })).body.id_solicitud;
    expect(correosA(usuario.correo)[0].text).toContain('ASUNTO-VISIBLE');
    expect(correosA(SOPORTE)[0].subject).toContain('ASUNTO-VISIBLE');
    expect(correosA(SOPORTE)[0].text).toContain('TEXTO-VISIBLE');
    enviadosEnPruebas.length = 0;
    await responder(admin, s, 'RESPUESTA-VISIBLE.');
    expect(correosA(usuario.correo)[0].text).toContain('RESPUESTA-VISIBLE');
  });
});

describe('Simulacro: no modifica NADA (ni el autocierre)', () => {
  /** Una «huella» de todo lo que el mantenimiento podría tocar: las filas, los mensajes y los avisos enviados. */
  const huella = async () => (await query(
    `SELECT (SELECT md5(coalesce(string_agg(t::text, '|' ORDER BY id_solicitud), '')) FROM soporte_solicitud t) AS solicitudes,
            (SELECT md5(coalesce(string_agg(m::text, '|' ORDER BY id_mensaje), '')) FROM soporte_mensaje m) AS mensajes,
            (SELECT md5(coalesce(string_agg(n::text, '|' ORDER BY id_notificacion), '')) FROM notificacion_enviada n
               WHERE n.tipo IN ('ayuda_recibida','ayuda_aviso_soporte','ayuda_respuesta')) AS avisos,
            (SELECT count(*)::int FROM soporte_solicitud) AS total`)).rows[0];

  async function escenario() {
    const { token } = await nuevo();
    const viejaRespondida = (await crear(token, { asunto: `${MARCA} simulacro vieja` })).body.id_solicitud;
    await responder(admin, viejaRespondida);
    await query(`UPDATE soporte_solicitud SET ultima_respuesta_en = now() - interval '30 days' WHERE id_solicitud = $1`, [viejaRespondida]);
    const cerradaVieja = (await crear(token, { asunto: `${MARCA} simulacro cerrada` })).body.id_solicitud;
    await accion(token, cerradaVieja, 'cerrar');
    await query(`UPDATE soporte_solicitud SET cerrada_en = now() - interval '30 months' WHERE id_solicitud = $1`, [cerradaVieja]);
    return { viejaRespondida, cerradaVieja };
  }

  it('mantenimiento({ simulacro: true }): cuenta lo que cerraría y borraría, y la base queda IDÉNTICA (con y sin retención configurada)', async () => {
    const { viejaRespondida, cerradaVieja } = await escenario();
    for (const topes of [{}, { retencionMeses: 1, retencionDatosMeses: 1 }]) {
      await conTopes(topes, async () => {
        const antes = await huella();
        const r = await mantenimiento({ simulacro: true });
        expect(r.autocierre).toBeGreaterThanOrEqual(1);        // cuenta la vieja respondida
        expect(r.depuracion.simulacro).toBe(true);
        expect(r.depuracion.borradas).toBe(0);
        expect(await huella()).toEqual(antes);                  // ni una fila, mensaje ni aviso distinto
        expect((await fila(viejaRespondida)).estado).toBe('Respondida');
        expect(await fila(cerradaVieja)).toBeDefined();
      });
    }
    // Sin simulacro SÍ cierra (el control: la prueba de arriba no pasa por no hacer nada nunca).
    expect(await autocerrar()).toBeGreaterThanOrEqual(1);
    expect((await fila(viejaRespondida)).estado).toBe('Cerrada');
  });

  it('autocerrar({ simulacro: true }) cuenta lo mismo que cerraría autocerrar() y no cierra nada', async () => {
    const { viejaRespondida } = await escenario();
    const antes = await huella();
    const n = await autocerrar({ simulacro: true });
    expect(await huella()).toEqual(antes);
    expect((await fila(viejaRespondida)).estado).toBe('Respondida');
    expect(await autocerrar()).toBe(n);                         // lo que contó es lo que cierra de verdad
  });

  it('el planificador con simulacro_ayuda: true no modifica la base; sin él, sí cierra', async () => {
    const antesSecreto = env.cronSecret;
    env.cronSecret = 's'.repeat(40);
    try {
      const { viejaRespondida } = await escenario();
      const antes = await huella();
      const sim = await request(app).post('/api/v1/internal/recordatorios').set('X-Cron-Secret', env.cronSecret).send({ simulacro_ayuda: true });
      expect(sim.status).toBe(200);
      expect(sim.body.ayuda.autocierre).toBeGreaterThanOrEqual(1);
      expect(sim.body.ayuda.depuracion.simulacro).toBe(true);
      // Los recordatorios de citas son otra cosa (pueden registrar avisos de citas); aquí solo importa lo de «ayuda».
      expect(await huella()).toEqual(antes);
      expect((await fila(viejaRespondida)).estado).toBe('Respondida');

      const real = await request(app).post('/api/v1/internal/recordatorios').set('X-Cron-Secret', env.cronSecret).send({});
      expect(real.body.ayuda.autocierre).toBeGreaterThanOrEqual(1);
      expect((await fila(viejaRespondida)).estado).toBe('Cerrada');
    } finally {
      env.cronSecret = antesSecreto;
    }
  });

  it('el script ayuda:mantenimiento -- --simulacro avisa que no modifica nada', () => {
    const codigo = readFileSync(new URL('../scripts/ayuda-mantenimiento.js', import.meta.url), 'utf8');
    expect(codigo).toContain("process.argv.includes('--simulacro')");
    expect(codigo).toContain('mantenimiento({ simulacro })');
    expect(codigo).toContain('NO modifica nada');
  });
});

describe('Migración 021 (solicitudes de ayuda)', () => {
  const sql = readFileSync(new URL('../db/migrations/021_ayuda_solicitudes.sql', import.meta.url), 'utf8');

  it('es aditiva e idempotente, activa RLS, protege los datos con restricciones y NO borra la constancia al borrar un usuario', async () => {
    const c = await pool.connect();
    try {
      await c.query('DROP SCHEMA IF EXISTS mig021 CASCADE');
      await c.query('CREATE SCHEMA mig021');
      await c.query('SET search_path TO mig021');
      // Forma de las tablas que referencia (solo lo que la migración necesita).
      await c.query(`CREATE TABLE usuario (id_usuario SERIAL PRIMARY KEY);
                     CREATE TABLE cita (id_cita SERIAL PRIMARY KEY);
                     INSERT INTO usuario DEFAULT VALUES; INSERT INTO usuario DEFAULT VALUES; INSERT INTO cita DEFAULT VALUES;`);
      await c.query(sql);
      await c.query(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, id_cita, clave_cliente)
                     VALUES (1, 'Cliente', 'otro', 'Asunto de prueba', 1, '11111111-1111-4111-8111-111111111111')`);
      await c.query(`INSERT INTO soporte_mensaje (id_solicitud, autor, texto) VALUES (1, 'persona', 'Hola equipo')`);
      await c.query(sql);
      await c.query(sql);   // repetir no falla ni pierde datos
      expect((await c.query('SELECT count(*)::int AS n FROM soporte_solicitud')).rows[0].n).toBe(1);
      expect((await c.query('SELECT count(*)::int AS n FROM soporte_mensaje')).rows[0].n).toBe(1);

      const rls = (await c.query(`SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = 'mig021'::regnamespace AND relname IN ('soporte_solicitud','soporte_mensaje') ORDER BY 1`)).rows;
      expect(rls).toEqual([{ relname: 'soporte_mensaje', relrowsecurity: true }, { relname: 'soporte_solicitud', relrowsecurity: true }]);
      const idx = (await c.query(`SELECT indexname FROM pg_indexes WHERE schemaname = 'mig021' ORDER BY 1`)).rows.map((r) => r.indexname);
      expect(idx).toEqual(expect.arrayContaining(['idx_soporte_solicitud_usuario', 'idx_soporte_solicitud_bandeja', 'idx_soporte_solicitud_plazo', 'idx_soporte_mensaje_solicitud', 'uq_soporte_mensaje_clave']));

      await c.query('BEGIN');
      const falla = async (texto) => { await c.query('SAVEPOINT s'); try { await c.query(texto); return false; } catch { return true; } finally { await c.query('ROLLBACK TO s'); } };
      const nueva = (campos, valores) => `INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente, ${campos}) VALUES (2, 'Cliente', 'otro', 'Asunto válido', gen_random_uuid(), ${valores})`;
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente) VALUES (2, 'Administrador', 'otro', 'Asunto válido', gen_random_uuid())`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente) VALUES (2, 'Cliente', 'inventada', 'Asunto válido', gen_random_uuid())`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente) VALUES (2, 'Cliente', 'otro', '  a ', gen_random_uuid())`)).toBe(true);
      expect(await falla(nueva('estado', `'Perdida'`))).toBe(true);
      // «datos»: tipo y fecha límite van juntos, y solo ahí.
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente) VALUES (2, 'Cliente', 'datos', 'Asunto válido', gen_random_uuid())`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, tipo_datos, asunto, clave_cliente) VALUES (2, 'Cliente', 'datos', 'consulta', 'Asunto válido', gen_random_uuid())`)).toBe(true);
      expect(await falla(nueva('fecha_limite', `'2035-01-02'`))).toBe(true);
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, tipo_datos, fecha_limite, asunto, clave_cliente) VALUES (2, 'Cliente', 'datos', 'queja', '2035-01-02', 'Asunto válido', gen_random_uuid())`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, tipo_datos, fecha_limite, asunto, clave_cliente) VALUES (2, 'Cliente', 'datos', 'reclamo', '2035-01-02', 'Asunto válido', gen_random_uuid())`)).toBe(false); // el válido sí entra
      // «Cerrada» y su fecha y autor van juntos.
      expect(await falla(nueva('estado', `'Cerrada'`))).toBe(true);
      expect(await falla(nueva('estado, cerrada_en', `'Cerrada', now()`))).toBe(true);
      expect(await falla(nueva('cerrada_en, cerrada_por', `now(), 'persona'`))).toBe(true);
      expect(await falla(nueva('estado, cerrada_en, cerrada_por', `'Cerrada', now(), 'robot'`))).toBe(true);
      expect(await falla(nueva('estado, cerrada_en, cerrada_por', `'Cerrada', now(), 'sistema'`))).toBe(false);
      // La clave es única por persona.
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente) VALUES (1, 'Cliente', 'otro', 'Otro asunto', '11111111-1111-4111-8111-111111111111')`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente) VALUES (2, 'Cliente', 'otro', 'Otro asunto', '11111111-1111-4111-8111-111111111111')`)).toBe(false);
      // Mensajes.
      expect(await falla(`INSERT INTO soporte_mensaje (id_solicitud, autor, texto) VALUES (1, 'robot', 'hola')`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_mensaje (id_solicitud, autor, texto) VALUES (1, 'persona', ' ')`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_mensaje (id_solicitud, autor, texto) VALUES (1, 'persona', '${'x'.repeat(2001)}')`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_mensaje (id_solicitud, autor, id_admin, texto) VALUES (1, 'persona', 2, 'hola')`)).toBe(true);   // solo el equipo lleva administrador
      expect(await falla(`INSERT INTO soporte_mensaje (id_solicitud, autor, id_admin, texto) VALUES (1, 'equipo', 2, 'hola')`)).toBe(false);
      expect(await falla(`INSERT INTO soporte_mensaje (id_solicitud, autor, texto, clave_cliente) VALUES (1, 'persona', 'a1', '22222222-2222-4222-8222-222222222222'), (1, 'persona', 'a2', '22222222-2222-4222-8222-222222222222')`)).toBe(true);
      expect(await falla(`INSERT INTO soporte_mensaje (id_solicitud, autor, texto) VALUES (999, 'persona', 'hola')`)).toBe(true);           // solicitud inexistente
      // La constancia se conserva: la base se NIEGA a borrar un usuario que tiene solicitudes (RESTRICT, no CASCADE).
      expect(await falla('DELETE FROM usuario WHERE id_usuario = 1')).toBe(true);
      // Borrar la cita solo suelta el vínculo; borrar la solicitud se lleva sus mensajes.
      await c.query('DELETE FROM cita WHERE id_cita = 1');
      expect((await c.query('SELECT id_cita FROM soporte_solicitud WHERE id_solicitud = 1')).rows[0].id_cita).toBeNull();
      await c.query('DELETE FROM soporte_solicitud WHERE id_solicitud = 1');
      expect((await c.query('SELECT count(*)::int AS n FROM soporte_mensaje WHERE id_solicitud = 1')).rows[0].n).toBe(0);
      await c.query('ROLLBACK');
    } finally {
      await c.query('ROLLBACK').catch(() => {});
      await c.query('RESET search_path');
      await c.query('DROP SCHEMA IF EXISTS mig021 CASCADE');
      c.release();
    }
  });

  it('las tablas reales (las que dejó el arranque de las pruebas) tienen RLS activo', async () => {
    const r = await query(`SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relname IN ('soporte_solicitud','soporte_mensaje') ORDER BY 1`);
    expect(r.rows).toEqual([{ relname: 'soporte_mensaje', relrowsecurity: true }, { relname: 'soporte_solicitud', relrowsecurity: true }]);
  });
});
