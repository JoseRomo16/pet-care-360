// Formato del celular y del documento (informe QA P2-6). ÚNICA definición del servidor; la web tiene una copia
// (apps/web/src/lib/contacto.ts) y tests/contacto.test.js fija ejemplos que ambas deben resolver igual.
//
//  · Celular: colombiano de 10 dígitos que empieza por 3, con o sin +57 (se aceptan espacios, guiones, puntos y
//    paréntesis al escribir). Se GUARDA siempre como los 10 dígitos, sin prefijo ni separadores: 3001234567.
//  · Documento: CC de 6 a 10 dígitos (se aceptan puntos y espacios al escribir); CE y pasaporte, alfanuméricos de 5 a 20
//    caracteres (se guardan en mayúsculas). No hay tarjeta de identidad: la app es solo para mayores de edad (migración 011).
//
// Las cuentas con datos anteriores siguen entrando: nada de esto se valida al iniciar sesión ni al editar campos
// que no son estos; solo se valida el campo cuando la persona lo cambia (`cambio` abajo).

import { AppError } from './AppError.js';

export const TIPOS_DOCUMENTO = ['CC', 'CE', 'PAS'];

export const MENSAJE_CELULAR = 'Escribe un celular colombiano de 10 dígitos que empiece por 3 (con o sin +57), por ejemplo 300 123 4567.';
export const MENSAJES_DOCUMENTO = {
  CC: 'La cédula de ciudadanía tiene entre 6 y 10 dígitos, sin letras.',
  CE: 'La cédula de extranjería tiene entre 5 y 20 letras o números, sin símbolos.',
  PAS: 'El pasaporte tiene entre 5 y 20 letras o números, sin símbolos.',
};

/** «+57 300-123 4567» → «3001234567»; null si no es un celular colombiano válido. */
export function normalizarCelular(valor) {
  const limpio = String(valor ?? '').trim().replace(/[\s().-]/g, '');
  const m = /^(?:\+57|57)?(3\d{9})$/.exec(limpio);
  return m ? m[1] : null;
}

/** Documento en su forma guardada (CC solo dígitos; CE y PAS en mayúsculas), o null si el formato no vale. */
export function normalizarDocumento(tipo, valor) {
  const crudo = String(valor ?? '').trim();
  if (tipo === 'CC') {
    const digitos = crudo.replace(/[\s.]/g, '');
    return /^\d{6,10}$/.test(digitos) ? digitos : null;
  }
  if (tipo === 'CE' || tipo === 'PAS') {
    const limpio = crudo.replace(/\s/g, '').toUpperCase();
    return /^[A-Z0-9]{5,20}$/.test(limpio) ? limpio : null;
  }
  return null;
}

/**
 * Valida y normaliza los datos de contacto que llegan. Solo toca los campos presentes. `previo` (opcional) trae los
 * valores guardados: un campo sin cambios (igual al guardado) NO se valida, para no bloquear cuentas con datos antiguos.
 * Devuelve `{ datos, errores }`: `datos` con los valores normalizados y `errores` con la forma de los de zod.
 */
export function validarContacto({ tipo_documento: tipo, numero_documento: documento, telefono }, previo = null) {
  const errores = [];
  const datos = {};
  const nuevo = (actual, guardado) => !previo || String(actual).trim() !== String(guardado ?? '').trim();

  if (telefono !== undefined) {
    if (nuevo(telefono, previo?.telefono)) {
      const n = normalizarCelular(telefono);
      if (n) datos.telefono = n;
      else errores.push({ campo: 'telefono', etiqueta: 'Celular', mensaje: MENSAJE_CELULAR });
    } else {
      datos.telefono = String(telefono).trim();
    }
  }
  if (documento !== undefined) {
    if (!TIPOS_DOCUMENTO.includes(tipo)) {
      errores.push({ campo: 'tipo_documento', etiqueta: 'Tipo de documento', mensaje: 'Elige cédula de ciudadanía, cédula de extranjería o pasaporte.' });
    } else if (nuevo(documento, previo?.numero_documento)) {
      const n = normalizarDocumento(tipo, documento);
      if (n) datos.numero_documento = n;
      else errores.push({ campo: 'numero_documento', etiqueta: 'Número de documento', mensaje: MENSAJES_DOCUMENTO[tipo] });
    } else {
      datos.numero_documento = String(documento).trim();
    }
  }
  return { datos, errores };
}

/** Como `validarContacto`, pero lanza 400 VALIDATION_ERROR (con `details` por campo, igual que zod) y devuelve solo los datos. */
export function exigirContacto(campos, previo = null) {
  const { datos, errores } = validarContacto(campos, previo);
  if (errores.length) throw AppError.validation('Revisa los datos ingresados', errores);
  return datos;
}
