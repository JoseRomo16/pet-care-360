// Requisitos de una contraseña NUEVA. Espejo de apps/api/src/utils/politicaContrasena.js (la API
// manda): apps/api/tests/contrasena.test.js importa este archivo y comprueba que ambos lados
// aceptan y rechazan lo mismo, para que no se desalineen.

export interface Requisito { id: string; texto: string; cumple: (v: string) => boolean }

export const CONTRASENA_MIN = 8
export const CONTRASENA_MAX = 72

export const REQUISITOS_CONTRASENA: Requisito[] = [
  { id: 'largo_min', texto: `Al menos ${CONTRASENA_MIN} caracteres`, cumple: (v) => v.length >= CONTRASENA_MIN },
  { id: 'letra', texto: 'Una letra', cumple: (v) => /[A-Za-z]/.test(v) },
  { id: 'numero', texto: 'Un número', cumple: (v) => /[0-9]/.test(v) },
  { id: 'largo_max', texto: `Máximo ${CONTRASENA_MAX} caracteres`, cumple: (v) => v.length <= CONTRASENA_MAX },
]

export const contrasenaCumple = (v: string) => REQUISITOS_CONTRASENA.every((r) => r.cumple(v))
