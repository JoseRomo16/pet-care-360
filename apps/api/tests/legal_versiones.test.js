import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente } from './helpers.js';
import { closePool, query } from '../src/config/db.js';
import { VERSIONES } from '../src/modules/consentimientos/versiones.js';

// Versiones de los documentos legales (QA PR B): lo que ve la persona en la web y lo que la API pide aceptar deben ser lo mismo,
// y los cambios de versión determinan a quién se le vuelve a pedir la aceptación.
afterAll(closePool);

const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('Versiones legales', () => {
  it('la web (responsable.ts) y la API (versiones.js) publican las mismas versiones', async () => {
    const web = await import('../../web/src/legal/responsable.ts');
    expect(web.VERSIONES_LEGALES.terminos.version).toBe(VERSIONES.terminos);
    expect(web.VERSIONES_LEGALES.privacidad.version).toBe(VERSIONES.datos_personales);
  });

  it('QA PR B subió Términos y Política de datos; la autorización de datos de las mascotas no cambió', () => {
    expect(VERSIONES.terminos).toBe('2026-12-28');
    expect(VERSIONES.datos_personales).toBe('2026-12-28');
    expect(VERSIONES.datos_mascota).toBe('2026-12-21');
  });

  it('los datos de la web ya no dejan nada inventado ni el texto interno del abogado', async () => {
    const web = await import('../../web/src/legal/responsable.ts');
    const r = web.RESPONSABLE;
    expect(r.ciudadJurisdiccion).toBe('Pasto, Nariño'); // sin «sujeta a revisión del abogado»: es una nota interna
    expect(r.zonasCobertura).toBe('Pasto, Nariño');
    expect(r.correoDatos).toBe(r.correoSoporte);
    expect(r.areaDatos).toBe('Soporte PetCare 360');
    expect(r.pasarelaPagos).toBe('Wompi');
    expect(r.proveedorCorreo).toBe('Brevo');
    for (const v of Object.values(r)) expect(v).not.toMatch(/abogado/i);
    // Lo que sigue sin dato real no se inventa: queda «POR COMPLETAR» y la web solo avisa.
    expect(web.PENDIENTES.sort()).toEqual(['domicilio', 'horarioAtencion', 'nit', 'razonSocial', 'registroRNBD', 'telefono']);
    expect(web.LEGAL_COMPLETO).toBe(false);
  });
});

describe('A quién se le pide aceptar de nuevo', () => {
  it('las cuentas demo del seed (administrador, cliente y profesionales) ya traen las versiones vigentes y no se vuelven a preguntar', async () => {
    const entradas = [
      ['admin@petcare360.co', 'Admin123*'], ['cliente@demo.co', 'Cliente123*'],
      ['carlos.vet@vetsur.co', 'Personal123*'], ['diana.estetica@vetsur.co', 'Personal123*'],
    ];
    for (const [correo, contrasena] of entradas) {
      const login = await request(app).post('/api/v1/auth/login').send({ correo, contrasena });
      expect(login.status).toBe(200);
      const e = await request(app).get('/api/v1/consentimientos').set(auth(login.body.token));
      expect(e.body.pendientes, correo).toEqual([]);
      const mascota = e.body.consentimientos.find((c) => c.tipo === 'datos_mascota');
      expect(mascota.vigente, correo).toBe(true);
    }
  });

  it('una cuenta que aceptó las versiones de PR A (Términos 2026-12-27, datos 2026-12-21) debe aceptar Términos y datos personales, no los de mascotas', async () => {
    const { token, usuario } = await registrarCliente();
    await query(`UPDATE consentimiento SET version = '2026-12-27' WHERE id_usuario = $1 AND tipo = 'terminos'`, [usuario.id_usuario]);
    await query(`UPDATE consentimiento SET version = '2026-12-21' WHERE id_usuario = $1 AND tipo IN ('datos_personales', 'datos_mascota')`, [usuario.id_usuario]);
    const e = await request(app).get('/api/v1/consentimientos').set(auth(token));
    expect(e.body.pendientes.sort()).toEqual(['datos_personales', 'terminos']);
    expect(e.body.consentimientos.find((c) => c.tipo === 'datos_mascota').vigente).toBe(true);
    // Aceptar las vigentes lo resuelve.
    await request(app).post('/api/v1/consentimientos').set(auth(token)).send({ tipos: ['terminos', 'datos_personales'], origen: 'reaceptacion' });
    expect((await request(app).get('/api/v1/consentimientos').set(auth(token))).body.pendientes).toEqual([]);
  });

  it('una cuenta nueva acepta las versiones vigentes al registrarse', async () => {
    const { token } = await registrarCliente();
    expect((await request(app).get('/api/v1/consentimientos').set(auth(token))).body.pendientes).toEqual([]);
  });
});
