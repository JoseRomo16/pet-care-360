import { describe, it, expect } from 'vitest';
import { REGLAS_CONTRASENA, contrasenaValida, contrasenaNueva } from '../src/utils/politicaContrasena.js';
import { registerSchema, resetPasswordSchema } from '../src/modules/auth/auth.schema.js';
import { contrasenaSchema } from '../src/modules/perfil/perfil.schema.js';

// Ejemplos que ambos lados (API y web) deben resolver igual.
const EJEMPLOS = [
  ['abc12345', true],
  ['Secreta123', true],
  ['a'.repeat(71) + '1', true],          // 72 exactos
  ['a'.repeat(72) + '1', false],         // 73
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
      'Al menos 8 caracteres', 'Una letra', 'Un número', 'Máximo 72 caracteres',
    ]);
  });
});
