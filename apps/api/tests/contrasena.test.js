import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app, registrarCliente } from './helpers.js';
import { query, closePool } from '../src/config/db.js';
import { hashPassword } from '../src/utils/password.js';
import { REGLAS_CONTRASENA, contrasenaValida, contrasenaNueva } from '../src/utils/politicaContrasena.js';
import { registerSchema, resetPasswordSchema } from '../src/modules/auth/auth.schema.js';
import { contrasenaSchema } from '../src/modules/perfil/perfil.schema.js';

// Ejemplos que ambos lados (API y web) deben resolver igual.
const EJEMPLOS = [
  ['abc12345', true],
  ['Secreta123', true],
  ['a'.repeat(14) + '1', true],          // 15 exactos
  ['a'.repeat(15) + '1', false],         // 16
  ['a'.repeat(71) + '1', false],         // 72 (antes válido)
  ['abc1234', false],                    // 7
  ['abcdefgh', false],                   // sin número
  ['12345678', false],                   // sin letra
  ['', false],
];

describe('Política de contraseña (única definición del servidor)', () => {
  it.each(EJEMPLOS)('%j → %s', (valor, esperado) => {
    expect(contrasenaValida(valor)).toBe(esperado);
    expect(contrasenaNueva.safeParse(valor).success).toBe(esperado);
  });

  it('todos los esquemas de contraseña nueva aceptan y rechazan lo mismo', () => {
    for (const [valor, esperado] of EJEMPLOS) {
      expect(resetPasswordSchema.shape.contrasena.safeParse(valor).success).toBe(esperado);
      expect(contrasenaSchema.shape.nueva.safeParse(valor).success).toBe(esperado);
      expect(registerSchema.shape.contrasena.safeParse(valor).success).toBe(esperado);
    }
  });

  it('la copia de la web (apps/web/src/lib/contrasena.ts) resuelve igual cada ejemplo', async () => {
    const web = await import('../../web/src/lib/contrasena.ts');
    for (const [valor, esperado] of EJEMPLOS) expect(web.contrasenaCumple(valor)).toBe(esperado);
    expect(web.REQUISITOS_CONTRASENA.map((r) => r.texto)).toEqual(REGLAS_CONTRASENA.map((r) => r.texto));
    for (const [valor] of EJEMPLOS) {
      expect(web.REQUISITOS_CONTRASENA.map((r) => r.cumple(valor))).toEqual(REGLAS_CONTRASENA.map((r) => r.cumple(valor)));
    }
  });

  it('expone los cuatro criterios en el orden en que se muestran', () => {
    expect(REGLAS_CONTRASENA.map((r) => r.texto)).toEqual([
      'Al menos 8 caracteres', 'Una letra', 'Un número', 'Máximo 15 caracteres',
    ]);
  });
});

afterAll(closePool);

describe('Tope de 15 caracteres: solo al crear o cambiar; el acceso no limita el largo', () => {
  it('el registro con 16 caracteres se rechaza con mensaje claro y con 15 se acepta', async () => {
    const mal = await registrarCliente({ contrasena: 'Abcdefghijklmn12' }); // 16
    expect(mal.res.status).toBe(400);
    expect(JSON.stringify(mal.res.body)).toContain('Usa máximo 15 caracteres');
    const bien = await registrarCliente({ contrasena: 'Abcdefghijklm12' });
    expect(bien.res.status).toBe(201);
  });

  it('una cuenta con contraseña antigua de 40 caracteres sigue iniciando sesión', async () => {
    const larga = 'ContrasenaAntiguaMuyLarga1234567890ab'; // 37
    const { usuario } = await registrarCliente();
    await query('UPDATE usuario SET contrasena_hash = $1 WHERE id_usuario = $2', [await hashPassword(larga), usuario.id_usuario]);
    const r = await request(app).post('/api/v1/auth/login').send({ correo: usuario.correo, contrasena: larga });
    expect(r.status).toBe(200);
    // Y al cambiarla, la nueva sí debe respetar el tope.
    const cambio = await request(app).post('/api/v1/perfil/contrasena')
      .set('Authorization', `Bearer ${r.body.token}`).send({ actual: larga, nueva: 'Nueva1234567890ab' });
    expect(cambio.status).toBe(400);
  });
});
