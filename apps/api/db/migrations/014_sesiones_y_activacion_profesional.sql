-- Sesiones revocables y cuentas creadas por el administrador (spec: specs/features/01-auth.md).
-- No destructiva e idempotente.

BEGIN;

-- Versión de sesión: el JWT lleva `sv`; si no coincide con esta columna, el token ya no sirve.
-- Se incrementa al cambiar/restablecer la contraseña, al anular una contraseña por vínculo con
-- Google y al desactivar a un usuario.
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS sesion_version INTEGER NOT NULL DEFAULT 0;

-- TRUE = cuenta creada por el administrador cuya contraseña aún no ha sido elegida por su dueño
-- (el hash guardado es aleatorio e inservible). El enlace de activación le permite fijarla.
-- Las cuentas de autorregistro nunca la usan: conservan la protección contra pre-secuestro.
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS contrasena_pendiente BOOLEAN NOT NULL DEFAULT FALSE;

COMMIT;
