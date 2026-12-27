// Política de contraseña: ÚNICA definición del servidor. La web tiene una copia con los mismos
// criterios (apps/web/src/lib/contrasena.ts); tests/contrasena.test.js fija ejemplos que ambas
// deben resolver igual para que no se desalineen.
import { z } from 'zod';

export const CONTRASENA_MIN = 8;
// Tope bajo decidido por el dueño (antes 72, límite de bcrypt). Solo aplica a contraseñas NUEVAS:
// el inicio de sesión y la "contraseña actual" siguen aceptando hasta 72 para no dejar fuera
// cuentas creadas con la política anterior.
export const CONTRASENA_MAX = 15;

/** Criterios en el orden en que se muestran al usuario. */
export const REGLAS_CONTRASENA = [
  { id: 'largo_min', texto: `Al menos ${CONTRASENA_MIN} caracteres`, cumple: (v) => v.length >= CONTRASENA_MIN },
  { id: 'letra', texto: 'Una letra', cumple: (v) => /[A-Za-z]/.test(v) },
  { id: 'numero', texto: 'Un número', cumple: (v) => /[0-9]/.test(v) },
  { id: 'largo_max', texto: `Máximo ${CONTRASENA_MAX} caracteres`, cumple: (v) => v.length <= CONTRASENA_MAX },
];

export const contrasenaValida = (v) => REGLAS_CONTRASENA.every((r) => r.cumple(v));

/** Esquema zod de una contraseña NUEVA (registro, restablecer, cambiar, activación de profesional). */
export const contrasenaNueva = z.string()
  .min(CONTRASENA_MIN, `Usa al menos ${CONTRASENA_MIN} caracteres`)
  .max(CONTRASENA_MAX, `Usa máximo ${CONTRASENA_MAX} caracteres`)
  .regex(/[A-Za-z]/, 'Debe contener al menos una letra')
  .regex(/[0-9]/, 'Debe contener al menos un número');
