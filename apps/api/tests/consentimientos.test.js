import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente, loginClienteDemo, aceptarConsentimientos } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { VERSIONES } from '../src/modules/consentimientos/versiones.js';

afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const mascota = { nombre: 'Luna', especie: 'Canino', sexo: 'H' };

describe('Consentimientos (Ley 1581)', () => {
  it('el registro exige aceptar Términos y Condiciones además de autorizar los datos', async () => {
    const sin = await registrarCliente({ acepta_terminos: false });
    expect(sin.res.status).toBe(422);
    expect(sin.res.body.error.code).toBe('CONSENTIMIENTO_REQUERIDO');
    const falta = await registrarCliente({ acepta_terminos: undefined });
    expect(falta.res.status).toBe(400);
  });

  it('solo mayores de edad: sin la declaración, con false o con tipo TI el registro se rechaza (400)', async () => {
    for (const extra of [{ declara_mayor_edad: undefined }, { declara_mayor_edad: false }, { declara_mayor_edad: 'true' }, { tipo_documento: 'TI' }]) {
      const { res } = await registrarCliente(extra);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    const sin = await registrarCliente({ declara_mayor_edad: undefined });
    expect(sin.res.body.error.details.map((d) => d.campo)).toContain('declara_mayor_edad');
  });

  it('un adulto con CC, CE o PAS se registra', async () => {
    for (const tipo_documento of ['CC', 'CE', 'PAS']) {
      const { res } = await registrarCliente({ tipo_documento });
      expect(res.status).toBe(201);
    }
  });

  it('el registro deja constancia versionada de términos y datos personales', async () => {
    const { usuario } = await registrarCliente({}, { conConsentimientoMascota: false });
    const r = await query(
      'SELECT tipo, version, aceptado, origen FROM consentimiento WHERE id_usuario = $1 ORDER BY tipo', [usuario.id_usuario]);
    expect(r.rows).toEqual([
      { tipo: 'datos_personales', version: VERSIONES.datos_personales, aceptado: true, origen: 'registro' },
      { tipo: 'terminos', version: VERSIONES.terminos, aceptado: true, origen: 'registro' },
    ]);
  });

  it('no se crea una mascota sin el consentimiento de salud; con él sí', async () => {
    const { token } = await registrarCliente({}, { conConsentimientoMascota: false });
    const sin = await request(app).post('/api/v1/mascotas').set(auth(token)).send(mascota);
    expect(sin.status).toBe(403);
    expect(sin.body.error.code).toBe('CONSENTIMIENTO_REQUERIDO');

    const ok = await request(app).post('/api/v1/consentimientos').set(auth(token))
      .send({ tipos: ['datos_mascota'], origen: 'mascota' });
    expect(ok.status).toBe(201);
    const crea = await request(app).post('/api/v1/mascotas').set(auth(token)).send(mascota);
    expect(crea.status).toBe(201);
  });

  it('retirar el consentimiento de salud bloquea mascotas nuevas y queda en el historial', async () => {
    const { token } = await registrarCliente();
    const r = await request(app).delete('/api/v1/consentimientos/datos_mascota').set(auth(token));
    expect(r.status).toBe(200);
    expect(r.body.consentimientos.find((c) => c.tipo === 'datos_mascota').vigente).toBe(false);
    expect((await request(app).post('/api/v1/mascotas').set(auth(token)).send(mascota)).status).toBe(403);
    const datos = await request(app).get('/api/v1/perfil/mis-datos').set(auth(token));
    expect(datos.body.consentimientos.map((c) => `${c.tipo}:${c.aceptado}`))
      .toEqual(['terminos:true', 'datos_personales:true', 'datos_mascota:true', 'datos_mascota:false']);
  });

  it('los términos y la autorización de datos no se retiran desde el perfil', async () => {
    const { token } = await registrarCliente();
    for (const tipo of ['terminos', 'datos_personales']) {
      const r = await request(app).delete(`/api/v1/consentimientos/${tipo}`).set(auth(token));
      expect(r.status).toBe(400);
    }
  });

  it('una versión anterior queda pendiente hasta aceptar la vigente', async () => {
    const { token, usuario } = await registrarCliente();
    await query(`UPDATE consentimiento SET version = 'previa' WHERE id_usuario = $1 AND tipo = 'terminos'`, [usuario.id_usuario]);
    const antes = await request(app).get('/api/v1/consentimientos').set(auth(token));
    expect(antes.body.pendientes).toEqual(['terminos']);
    const acepta = await request(app).post('/api/v1/consentimientos').set(auth(token))
      .send({ tipos: ['terminos'], origen: 'reaceptacion' });
    expect(acepta.body.pendientes).toEqual([]);
  });

  it('un usuario existente sin registros debe aceptar las versiones vigentes', async () => {
    const token = await loginClienteDemo(); // ya aceptó en el helper; se limpia para simular una cuenta previa
    await query(`DELETE FROM consentimiento WHERE id_usuario = (SELECT id_usuario FROM usuario WHERE correo = 'cliente@demo.co')`);
    const r = await request(app).get('/api/v1/consentimientos').set(auth(token));
    expect(r.body.pendientes).toEqual(['terminos', 'datos_personales']);
    await aceptarConsentimientos(token);
  });

  it('exige sesión y rechaza tipos o campos desconocidos', async () => {
    expect((await request(app).get('/api/v1/consentimientos')).status).toBe(401);
    const { token } = await registrarCliente();
    expect((await request(app).post('/api/v1/consentimientos').set(auth(token)).send({ tipos: ['x'] })).status).toBe(400);
    expect((await request(app).post('/api/v1/consentimientos').set(auth(token)).send({ tipos: ['terminos'], ip: '1' })).status).toBe(400);
  });
});
