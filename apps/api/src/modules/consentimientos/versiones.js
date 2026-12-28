// Versión vigente de cada documento legal. Súbela (AAAA-MM-DD) cuando cambie su texto
// sustancialmente: a todos los usuarios se les pedirá aceptar la nueva en su próximo ingreso.
// Debe coincidir con VERSION_LEGAL de apps/web/src/legal/responsable.ts (lo que ve el usuario).
export const VERSIONES = Object.freeze({
  terminos: '2026-12-28',          // Términos y Condiciones + lectura de la Política de Tratamiento (QA PR B: cobertura solo Pasto, 2 h de anticipación, traslado, reprogramación)
  datos_personales: '2026-12-28',  // autorización de tratamiento de datos personales (QA PR B: canal y área de datos, ciudad de la visita, proveedor de alojamiento)
  datos_mascota: '2026-12-21',     // datos de salud de la mascota, fotos y dirección de la visita (sin cambios: no se vuelve a pedir)
});

export const TIPOS = Object.freeze(Object.keys(VERSIONES));
// Sin estos dos no se usa la cuenta. El de la mascota se pide al registrar la primera mascota.
export const OBLIGATORIOS = Object.freeze(['terminos', 'datos_personales']);
// Único que el usuario puede retirar desde su perfil sin cerrar la cuenta.
export const RETIRABLES = Object.freeze(['datos_mascota']);
