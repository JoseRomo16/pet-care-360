import { describe, it, expect, afterAll, vi } from 'vitest';
import request from 'supertest';

// Google simulado (como en activacion_google.test.js): el «credential» es el JSON del payload en base64.
const CLIENT_ID = vi.hoisted(() => {
  process.env.GOOGLE_CLIENT_ID = 'cliente-de-prueba.apps.googleusercontent.com';
  return process.env.GOOGLE_CLIENT_ID;
});
vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    async verifyIdToken({ idToken }) {
      return { getPayload: () => JSON.parse(Buffer.from(idToken, 'base64url').toString()) };
    }
  },
}));

const { app, registrarCliente, loginAdmin } = await import('./helpers.js');
const { closePool, query } = await import('../src/config/db.js');
const { normalizarCelular, normalizarDocumento, validarContacto, MENSAJE_CELULAR, MENSAJES_DOCUMENTO } = await import('../src/utils/datosContacto.js');

// Celular y documento (informe QA P2-6): celular colombiano de 10 dígitos que empieza por 3 (con o sin +57), guardado siempre
// igual; CC de 6 a 10 dígitos; CE y pasaporte alfanuméricos de 5 a 20; sin tarjeta de identidad. Las cuentas con datos
// antiguos siguen entrando y solo se valida el campo que se cambia.
// La base se comparte entre archivos y el personal creado aquí quedaría «Disponible» (otras pruebas suponen un solo estilista): al
// terminar se desactiva.
afterAll(async () => {
  await query(`UPDATE personal SET estado = 'Inactivo' WHERE correo LIKE 'nora_%@demo.co'`);
  await closePool();
});

const auth = (t) => ({ Authorization: `Bearer ${t}` });
let seq = 0;
const unico = () => `${Date.now()}${(seq += 1)}`.slice(-9);

describe('Celular', () => {
  it.each([
    ['3001234567', '3001234567'], ['300 123 4567', '3001234567'], ['300-123-4567', '3001234567'], ['(300) 123 4567', '3001234567'],
    ['+57 300 123 4567', '3001234567'], ['+573001234567', '3001234567'], ['57 300 123 4567', '3001234567'], [' 3101234567 ', '3101234567'],
    ['350.123.4567', '3501234567'],
  ])('acepta «%s» y lo guarda como %s', (escrito, guardado) => {
    expect(normalizarCelular(escrito)).toBe(guardado);
  });

  it.each([
    '2001234567', '300123456', '30012345678', '03001234567', '6012345678', '+1 300 123 4567', '+58 300 123 4567', 'abc', '', '   ', '3001234567x',
    '300 12 34', '+57 2001234567',
  ])('rechaza «%s»', (escrito) => {
    expect(normalizarCelular(escrito)).toBeNull();
  });
});

describe('Documento', () => {
  it.each([
    ['CC', '1085123456', '1085123456'], ['CC', '1.085.123.456', '1085123456'], ['CC', ' 123456 ', '123456'], ['CC', '10 851 234', '10851234'],
    ['CE', 'ab123', 'AB123'], ['CE', '1234567890123456789', '1234567890123456789'], ['PAS', 'p1234567', 'P1234567'], ['PAS', 'AB 12 345', 'AB12345'],
  ])('%s: acepta «%s» y lo guarda como %s', (tipo, escrito, guardado) => {
    expect(normalizarDocumento(tipo, escrito)).toBe(guardado);
  });

  it.each([
    ['CC', '12345'], ['CC', '12345678901'], ['CC', '1234abc'], ['CC', 'ABCDEFG'], ['CC', ''],
    ['CE', '1234'], ['CE', 'AB-123'], ['CE', '123456789012345678901'], ['PAS', 'AB 1'], ['PAS', 'AB#1234'],
    ['TI', '1085123456'], ['XX', '1085123456'], [undefined, '1085123456'],
  ])('%s: rechaza «%s»', (tipo, escrito) => {
    expect(normalizarDocumento(tipo, escrito)).toBeNull();
  });

  it('los mensajes dicen qué se espera', () => {
    expect(MENSAJE_CELULAR).toMatch(/10 dígitos/);
    expect(MENSAJES_DOCUMENTO.CC).toMatch(/6 y 10 dígitos/);
    expect(MENSAJES_DOCUMENTO.CE).toMatch(/5 y 20/);
  });
});

describe('Datos antiguos: solo se valida lo que se cambia', () => {
  it('un celular o documento ya guardado, aunque no cumpla el formato, no se reclama si no se toca', () => {
    const previo = { telefono: '3101234', numero_documento: '123' };
    expect(validarContacto({ telefono: '3101234' }, previo)).toEqual({ datos: { telefono: '3101234' }, errores: [] });
    expect(validarContacto({ tipo_documento: 'CC', numero_documento: '123' }, previo).errores).toEqual([]);
    const cambia = validarContacto({ telefono: '3101235' }, previo);
    expect(cambia.errores.map((e) => e.campo)).toEqual(['telefono']);
    expect(validarContacto({ telefono: '+57 310 123 4567' }, previo).datos.telefono).toBe('3101234567');
  });
});

describe('La web valida igual que la API (espejo en apps/web/src/lib/contacto.ts)', () => {
  it('mismos valores normalizados y mismos mensajes para una batería de entradas', async () => {
    const web = await import('../../web/src/lib/contacto.ts');
    const celulares = ['3001234567', '+57 300 123 4567', '57-300-123-4567', '(300) 123 4567', '2001234567', '300123456', '+1 300 123 4567', 'abc', '', ' 3101234567 '];
    for (const v of celulares) expect(web.normalizarCelular(v)).toBe(normalizarCelular(v));
    const documentos = [['CC', '1.085.123.456'], ['CC', '12345'], ['CC', 'ABC123'], ['CE', 'ab123'], ['CE', '1234'], ['PAS', 'p1234567'], ['PAS', 'AB#12'], ['TI', '1085123456']];
    for (const [t, v] of documentos) expect(web.normalizarDocumento(t, v)).toBe(normalizarDocumento(t, v));
    expect(web.MENSAJE_CELULAR).toBe(MENSAJE_CELULAR);
    expect(web.MENSAJES_DOCUMENTO).toEqual(MENSAJES_DOCUMENTO);
    // El mensaje de error del formulario es el mismo que devolvería la API para ese campo.
    expect(web.errorDeCelular('123')).toBe(validarContacto({ telefono: '123' }).errores[0].mensaje);
    expect(web.errorDeDocumento('CC', '12')).toBe(validarContacto({ tipo_documento: 'CC', numero_documento: '12' }).errores[0].mensaje);
    // Y tampoco reclama lo que ya estaba guardado.
    expect(web.errorDeCelular('3101234', '3101234')).toBeUndefined();
  });
});

describe('Registro con contraseña', () => {
  it('guarda el celular y el documento con el formato oficial', async () => {
    const doc = unico();
    const { res } = await registrarCliente({ telefono: '+57 300 123 4567', numero_documento: `${doc.slice(0, 3)}.${doc.slice(3, 6)}.${doc.slice(6)}` });
    expect(res.status).toBe(201);
    expect(res.body.usuario.telefono).toBe('3001234567');
    expect(res.body.usuario.numero_documento).toBe(doc);
  });

  it('rechaza (400) un celular o un documento mal escritos, con el campo señalado', async () => {
    const mal = await registrarCliente({ telefono: '12345' });
    expect(mal.res.status).toBe(400);
    expect(mal.res.body.error.code).toBe('VALIDATION_ERROR');
    expect(mal.res.body.error.details.map((d) => d.campo)).toContain('telefono');
    const doc = await registrarCliente({ numero_documento: '123' });
    expect(doc.res.status).toBe(400);
    expect(doc.res.body.error.details.map((d) => d.campo)).toContain('numero_documento');
    const ti = await registrarCliente({ tipo_documento: 'TI' });
    expect(ti.res.status).toBe(400);
  });

  it('el mismo documento escrito distinto es el mismo documento (409)', async () => {
    const doc = unico();
    expect((await registrarCliente({ numero_documento: doc })).res.status).toBe(201);
    const otra = await registrarCliente({ numero_documento: `${doc.slice(0, 3)}.${doc.slice(3, 6)}.${doc.slice(6)}` });
    expect(otra.res.status).toBe(409);
  });

  it('CE y pasaporte alfanuméricos se guardan en mayúsculas', async () => {
    const { res } = await registrarCliente({ tipo_documento: 'PAS', numero_documento: `ab${unico()}` });
    expect(res.status).toBe(201);
    expect(res.body.usuario.numero_documento).toMatch(/^AB\d{9}$/);
  });
});

describe('Cuentas con datos antiguos', () => {
  it('siguen entrando y editando otros datos; un celular nuevo sí se valida y se guarda normalizado', async () => {
    const { token, usuario } = await registrarCliente();
    // Como las cuentas anteriores a la regla: celular de 7 dígitos y documento corto.
    await query(`UPDATE usuario SET telefono = '3101234', numero_documento = '12345' WHERE id_usuario = $1`, [usuario.id_usuario]);
    const login = await request(app).post('/api/v1/auth/login').send({ correo: usuario.correo, contrasena: 'Secreta123' });
    expect(login.status).toBe(200);
    expect(login.body.usuario.telefono).toBe('3101234');

    const otros = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ direccion: 'Calle 9 # 8-7', telefono: '3101234' });
    expect(otros.status).toBe(200);
    expect(otros.body.telefono).toBe('3101234');

    const nuevoMal = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ telefono: '3101235' });
    expect(nuevoMal.status).toBe(400);
    expect(nuevoMal.body.error.details[0].campo).toBe('telefono');

    const nuevoBien = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ telefono: '+57 310 123 4567' });
    expect(nuevoBien.status).toBe(200);
    expect(nuevoBien.body.telefono).toBe('3101234567');
  });
});

describe('Registro con Google', () => {
  const credencial = () => Buffer.from(JSON.stringify({
    iss: 'https://accounts.google.com', aud: CLIENT_ID, email_verified: true, sub: `sub-${unico()}`, email: `g_${unico()}@gmail.com`,
    given_name: 'Gabi', family_name: 'Mora',
  })).toString('base64url');
  const datos = (extra = {}) => ({
    tipo_documento: 'CC', numero_documento: unico(), nombres: 'Gabi', apellidos: 'Mora', telefono: '300 123 4567', direccion: 'Calle 1', ciudad: 'pasto',
    autoriza_datos: true, acepta_terminos: true, declara_mayor_edad: true, ...extra,
  });

  it('valida y normaliza igual que el registro normal', async () => {
    const c = credencial();
    const mal = await request(app).post('/api/v1/auth/google/registro').send(datos({ credential: c, telefono: '999' }));
    expect(mal.status).toBe(400);
    expect(mal.body.error.details.map((d) => d.campo)).toContain('telefono');
    const ok = await request(app).post('/api/v1/auth/google/registro').send(datos({ credential: c }));
    expect(ok.status).toBe(201);
    expect(ok.body.usuario.telefono).toBe('3001234567');
    expect(ok.body.usuario.ciudad).toBe('Pasto');
  });
});

describe('Personal (administrador)', () => {
  const base = () => { const u = unico(); return { numero_documento: u, nombres: 'Nora', apellidos: 'Equipo', cargo: 'Estilista', telefono: '3001234567', correo: `nora_${u}@demo.co` }; };

  it('rechaza un celular o un documento mal escritos y normaliza los buenos', async () => {
    const admin = await loginAdmin();
    const crear = (extra) => request(app).post('/api/v1/personal').set(auth(admin)).send({ ...base(), ...extra });
    const mal = await crear({ telefono: '4001234567' });
    expect(mal.status).toBe(400);
    expect(mal.body.error.details.map((d) => d.campo)).toContain('telefono');
    expect((await crear({ numero_documento: 'AB' })).status).toBe(400);
    expect((await crear({ tipo_documento: 'TI' })).status).toBe(400);
    const bien = await crear({ telefono: '+57 320 000 0009' });
    expect(bien.status).toBe(201);
    expect(bien.body.telefono).toBe('3200000009');
  });

  it('con cuenta, guarda el tipo de documento elegido (por defecto CC) y la ciudad con su nombre oficial', async () => {
    const admin = await loginAdmin();
    const cuenta = { direccion: 'Calle 1', ciudad: ' pasto', autoriza_datos: true };
    const ce = { ...base(), tipo_documento: 'CE', numero_documento: `ce${unico()}`, cuenta };
    expect((await request(app).post('/api/v1/personal').set(auth(admin)).send(ce)).status).toBe(201);
    const fila = (await query('SELECT tipo_documento, numero_documento, ciudad FROM usuario WHERE correo = $1', [ce.correo])).rows[0];
    expect(fila).toMatchObject({ tipo_documento: 'CE', ciudad: 'Pasto' });
    expect(fila.numero_documento).toMatch(/^CE\d{9}$/);
    const cc = { ...base(), cuenta };
    expect((await request(app).post('/api/v1/personal').set(auth(admin)).send(cc)).status).toBe(201);
    expect((await query('SELECT tipo_documento FROM usuario WHERE correo = $1', [cc.correo])).rows[0].tipo_documento).toBe('CC');
  });

  it('editar la ficha sin tocar el celular antiguo no lo reclama; cambiarlo sí se valida', async () => {
    const admin = await loginAdmin();
    const creado = await request(app).post('/api/v1/personal').set(auth(admin)).send(base());
    await query(`UPDATE personal SET telefono = '3020000' WHERE id_personal = $1`, [creado.body.id_personal]);
    const ruta = `/api/v1/personal/${creado.body.id_personal}`;
    expect((await request(app).patch(ruta).set(auth(admin)).send({ zona_cobertura: 'Norte', telefono: '3020000' })).status).toBe(200);
    expect((await request(app).patch(ruta).set(auth(admin)).send({ telefono: '3020001' })).status).toBe(400);
    const ok = await request(app).patch(ruta).set(auth(admin)).send({ telefono: '320 000 0010' });
    expect(ok.status).toBe(200);
    expect(ok.body.telefono).toBe('3200000010');
  });
});
