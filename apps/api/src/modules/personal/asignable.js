// Quién puede recibir visitas (QA P2-7). Un único criterio para todo el sistema: la ficha está «Disponible» y, si tiene
// cuenta de acceso, esa cuenta ya fue activada por el propio profesional (correo verificado) y sigue activa.
// Una ficha SIN cuenta se asigna mientras el administrador la deje «Disponible» (es su forma de habilitarla).
// Un profesional invitado que aún no activó su cuenta NO recibe visitas: nadie las vería ni las confirmaría.

/** Condición SQL (sin parámetros) para una fila de `personal` con el alias dado. */
export const personalAsignableSql = (alias = 'p') => `(${alias}.estado = 'Disponible' AND (${alias}.id_usuario IS NULL
  OR EXISTS (SELECT 1 FROM usuario ua WHERE ua.id_usuario = ${alias}.id_usuario AND ua.estado = 'Activo' AND ua.correo_verificado)))`;
