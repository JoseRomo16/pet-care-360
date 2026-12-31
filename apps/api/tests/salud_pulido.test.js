import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginAdmin, loginClienteDemo, loginPersonal, llegaElDiaDe, agendar } from './helpers.js';
import { closePool, query } from '../src/config/db.js';

afterAll(closePool);

// QA PR D («salud y pulido»): vacunas vencidas en el Inicio del cliente, cargo que exige cada servicio, activación que
// devuelve el correo e historial del profesional. Seed: servicio 2 = Vacunación (vet) · 3 = Baño (estilista) · personal 1 = Carlos.
const CARLOS = 'carlos.vet@vetsur.co';
const DIANA = 'diana.estetica@vetsur.co';
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const get = (ruta, token) => request(app).get(`/api/v1${ruta}`).set(auth(token));

function sumarDias(n) {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
  const [y, m, d] = hoy.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

async function clienteConMascota(nombre = 'Pulido') {
  const { token, ...resto } = await registrarCliente();
  const m = await request(app).post('/api/v1/mascotas').set(auth(token)).send({ nombre, especie: 'Canino', sexo: 'M', peso_kg: 10 });
  expect(m.status).toBe(201);
  return { token, idMascota: m.body.id_mascota, ...resto };
}

/** Cita realizada hoy (zona del negocio) con el profesional indicado. */
async function citaRealizada(token, idMascota, { servicio = 2, personal = 1, fecha, hora }) {
  const c = await agendar(token, { id_mascota: idMascota, id_servicio: servicio, id_personal: personal, fecha, hora_inicio: hora });
  expect(c.status, JSON.stringify(c.body)).toBe(201);
  const admin = await loginAdmin();
  await request(app).patch(`/api/v1/citas/${c.body.id_cita}/estado`).set(auth(admin)).send({ estado: 'Confirmada' });
  await llegaElDiaDe(c.body.id_cita);
  const r = await request(app).patch(`/api/v1/citas/${c.body.id_cita}/estado`).set(auth(admin)).send({ estado: 'Realizada' });
  expect(r.status).toBe(200);
  return c.body.id_cita;
}

/** El próximo control debe ser posterior a su visita: para registrar refuerzos ya vencidos, la visita se fecha hace un mes. */
const haceUnMes = (idCita) => query('UPDATE cita SET fecha = $2 WHERE id_cita = $1', [idCita, sumarDias(-30)]);

const aplicar = async (idCita, cuerpo) => {
  const carlos = await loginPersonal(CARLOS);
  const r = await request(app).post(`/api/v1/citas/${idCita}/tratamiento`).set(auth(carlos)).send({ descripcion: 'x', ...cuerpo });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
};

describe('Vacunas vencidas del cliente (P2-8): GET /mascotas/vacunas-pendientes', () => {
  it('lista solo las VENCIDAS de sus mascotas (Firulais del seed: la múltiple; la antirrábica aún está por vencer)', async () => {
    const r = await get('/mascotas/vacunas-pendientes', await loginClienteDemo());
    expect(r.status).toBe(200);
    expect(r.body).toEqual([expect.objectContaining({ id_mascota: 1, mascota: 'Firulais', vacuna: 'Vacuna múltiple', proxima: sumarDias(-10) })]);
  });

  it('una vacuna se pone al día cuando se aplica de nuevo con el mismo nombre; con otro texto la anterior sigue vencida (lo que evita la lista de P2-9)', async () => {
    const { token, idMascota } = await clienteConMascota('Refuerzo');
    const a1 = await citaRealizada(token, idMascota, { fecha: '2036-02-04', hora: '08:00' });
    await haceUnMes(a1);
    await aplicar(a1, { tipo_tratamiento: 'Vacuna antirrábica', proximo_control: sumarDias(-5) });
    await aplicar(a1, { tipo_tratamiento: 'Vacuna múltiple', proximo_control: sumarDias(-3) });
    expect((await get('/mascotas/vacunas-pendientes', token)).body.map((v) => v.vacuna).sort()).toEqual(['Vacuna antirrábica', 'Vacuna múltiple']);

    // Misma vacuna, escrita igual (mayúsculas aparte): la última aplicación manda.
    const a2 = await citaRealizada(token, idMascota, { fecha: '2036-02-05', hora: '09:00' });
    await aplicar(a2, { tipo_tratamiento: 'VACUNA ANTIRRÁBICA', proximo_control: sumarDias(300) });
    // «Vacunación» (el texto que se proponía) NO es «Vacuna múltiple»: la múltiple sigue vencida.
    const a3 = await citaRealizada(token, idMascota, { fecha: '2036-02-06', hora: '10:00' });
    await aplicar(a3, { tipo_tratamiento: 'Vacunación', proximo_control: sumarDias(300) });
    const r = await get('/mascotas/vacunas-pendientes', token);
    expect(r.body).toEqual([expect.objectContaining({ id_mascota: idMascota, mascota: 'Refuerzo', vacuna: 'Vacuna múltiple' })]);
  });

  it('nunca muestra mascotas de otro cliente ni de una mascota dada de baja', async () => {
    const dueno = await clienteConMascota('Ajena');
    const c = await citaRealizada(dueno.token, dueno.idMascota, { fecha: '2036-02-07', hora: '08:00' });
    await haceUnMes(c);
    await aplicar(c, { tipo_tratamiento: 'Vacuna antirrábica', proximo_control: sumarDias(-2) });
    const otro = await registrarCliente();
    expect((await get('/mascotas/vacunas-pendientes', otro.token)).body).toEqual([]);
    expect((await get('/mascotas/vacunas-pendientes', dueno.token)).body).toHaveLength(1);

    await query(`UPDATE mascota SET estado = 'Inactiva' WHERE id_mascota = $1`, [dueno.idMascota]);
    expect((await get('/mascotas/vacunas-pendientes', dueno.token)).body).toEqual([]);
  });

  it('solo para Cliente con sesión', async () => {
    expect((await request(app).get('/api/v1/mascotas/vacunas-pendientes')).status).toBe(401);
    expect((await get('/mascotas/vacunas-pendientes', await loginAdmin())).status).toBe(403);
    expect((await get('/mascotas/vacunas-pendientes', await loginPersonal(DIANA))).status).toBe(403);
  });
});

describe('Activación de cuenta (P3-1): devuelve el correo para que la web inicie sesión por el flujo normal', () => {
  it('con la contraseña correcta responde 200 con el correo; con una incorrecta o con el enlace ya usado no revela nada', async () => {
    const correo = `act_${Date.now()}@demo.co`;
    const reg = await request(app).post('/api/v1/auth/register').send({
      tipo_documento: 'CC', numero_documento: String(Date.now()).slice(-9), nombres: 'Act', apellidos: 'Ivación', correo,
      telefono: '3001234567', direccion: 'Calle 1', ciudad: 'Pasto', contrasena: 'Secreta123',
      autoriza_datos: true, acepta_terminos: true, declara_mayor_edad: true,
    });
    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    const t = reg.body.token_dev;

    const mala = await request(app).post('/api/v1/auth/activar').send({ token: t, contrasena: 'Otra12345' });
    expect(mala.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(mala.body)).not.toContain(correo);

    const ok = await request(app).post('/api/v1/auth/activar').send({ token: t, contrasena: 'Secreta123' });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ mensaje: 'Cuenta activada. Ya puedes iniciar sesión.', correo });
    expect(ok.body.token).toBeUndefined();          // activar NO abre sesión: la web usa el inicio de sesión normal
    expect(ok.headers['set-cookie']).toBeUndefined();

    const otra = await request(app).post('/api/v1/auth/activar').send({ token: t, contrasena: 'Secreta123' });
    expect(otra.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(otra.body)).not.toContain(correo);
    const login = await request(app).post('/api/v1/auth/login').send({ correo, contrasena: 'Secreta123' });
    expect(login.status).toBe(200);
  });
});

describe('Catálogo (P3-7): cada servicio dice qué cargo exige, igual que la API al asignar', () => {
  it('cargo_requerido: Veterinario para los que lo requieren, Estilista para Estética y null (cualquiera) para el resto', async () => {
    const admin = await loginAdmin();
    const r = await get('/servicios', admin);
    expect(r.status).toBe(200);
    const porNombre = Object.fromEntries(r.body.map((s) => [s.nombre, s.cargo_requerido]));
    expect(porNombre['Consulta general']).toBe('Médico veterinario');
    expect(porNombre['Vacunación']).toBe('Médico veterinario');
    expect(porNombre['Baño y peluquería']).toBe('Estilista');
    for (const s of r.body) {
      const esperado = s.requiere_veterinario ? 'Médico veterinario' : s.categoria === 'Estética' ? 'Estilista' : null;
      expect(s.cargo_requerido, s.nombre).toBe(esperado);
    }
  });
});

/** Todas las visitas del historial, página por página: otras pruebas dejan visitas del mismo profesional con fechas lejanas y la mía puede no estar en la primera. */
async function todasLasVisitas(token) {
  const filas = [];
  for (let page = 1; ; page += 1) {
    const r = await get(`/citas/historial?limit=50&page=${page}`, token);
    expect(r.status).toBe(200);
    filas.push(...r.body.data);
    if (filas.length >= r.body.meta.total || r.body.data.length === 0) return { filas, resumen: r.body.resumen };
  }
}

describe('Historial del profesional (P3-9): GET /citas/historial', () => {
  it('muestra sus visitas atendidas con la calificación y su promedio; solo lo suyo y sin datos del cliente', async () => {
    const carlos = await loginPersonal(CARLOS);
    const diana = await loginPersonal(DIANA);
    const antes = (await get('/citas/historial', carlos)).body.resumen.calificacion.cantidad;

    const { token, idMascota } = await clienteConMascota('Historia');
    const c1 = await citaRealizada(token, idMascota, { servicio: 1, personal: 1, fecha: '2036-02-10', hora: '08:00' });
    const c2 = await citaRealizada(token, idMascota, { servicio: 3, personal: 2, fecha: '2036-02-10', hora: '10:00' });
    const k = await request(app).post(`/api/v1/citas/${c1}/calificacion`).set(auth(token)).send({ puntaje: 4, comentario: 'Muy amable con Historia' });
    expect(k.status, JSON.stringify(k.body)).toBe(201);

    const h = { body: await todasLasVisitas(carlos) };
    const fila = h.body.filas.find((v) => v.id_cita === c1);
    expect(fila).toEqual({
      id_cita: c1, fecha: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), hora_inicio: expect.any(String), estado: 'Realizada', motivo: null,
      servicio: 'Consulta general', mascota: 'Historia', calificacion: { puntaje: 4, comentario: 'Muy amable con Historia' },
    });
    expect(h.body.filas.find((v) => v.id_cita === c2)).toBeUndefined();           // la visita de Diana no es de Carlos
    expect(h.body.resumen.calificacion.cantidad).toBe(antes + 1);
    expect(h.body.resumen.calificacion.promedio).toBeGreaterThan(0);
    expect(h.body.resumen.realizadas).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(h.body.filas)).not.toMatch(/@|telefono|direccion|Calle Falsa/i); // ni contacto ni dirección del cliente

    const d = await todasLasVisitas(diana);
    expect(d.filas.find((v) => v.id_cita === c2)).toMatchObject({ servicio: 'Baño y peluquería', calificacion: null });
    expect(d.filas.find((v) => v.id_cita === c1)).toBeUndefined();
  });

  it('ordena de la más reciente a la más antigua y pagina', async () => {
    const { token, idMascota } = await clienteConMascota('Pagina');
    const ids = [];
    for (const [i, hora] of ['08:00', '10:00', '12:00'].entries()) ids.push(await citaRealizada(token, idMascota, { servicio: 3, personal: 2, fecha: `2036-02-1${1 + i}`, hora }));
    const diana = await loginPersonal(DIANA);
    const uno = await get('/citas/historial?limit=1', diana);
    expect(uno.status).toBe(200);
    expect(uno.body.data).toHaveLength(1);
    expect(uno.body.meta).toMatchObject({ page: 1, limit: 1 });
    expect(uno.body.meta.total).toBeGreaterThanOrEqual(3);
    const dos = await get('/citas/historial?limit=1&page=2', diana);
    expect(dos.body.data).toHaveLength(1);
    expect(dos.body.data[0].id_cita).not.toBe(uno.body.data[0].id_cita);
    const todas = (await todasLasVisitas(diana)).filas;
    const orden = todas.map((v) => `${v.fecha} ${v.hora_inicio}`);
    expect([...orden].sort().reverse()).toEqual(orden);
    for (const id of ids) expect(todas.some((v) => v.id_cita === id)).toBe(true);
    // Validación de la paginación.
    expect((await get('/citas/historial?limit=500', diana)).status).toBe(400);
    expect((await get('/citas/historial?page=0', diana)).status).toBe(400);
  });

  it('solo para Personal con sesión: el administrador y el cliente no', async () => {
    expect((await request(app).get('/api/v1/citas/historial')).status).toBe(401);
    expect((await get('/citas/historial', await loginAdmin())).status).toBe(403);
    expect((await get('/citas/historial', await loginClienteDemo())).status).toBe(403);
  });
});
