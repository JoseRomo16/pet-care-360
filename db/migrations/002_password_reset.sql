-- Recuperación de contraseña: tokens de un solo uso, hasheados y con caducidad.
-- Nunca se almacena el token en claro; solo su hash SHA-256.

BEGIN;

CREATE TABLE IF NOT EXISTS password_reset (
    id_reset     SERIAL PRIMARY KEY,
    id_usuario   INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    token_hash   CHAR(64) NOT NULL UNIQUE,     -- SHA-256 en hexadecimal
    expira_en    TIMESTAMPTZ NOT NULL,
    usado        BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reset_usuario ON password_reset(id_usuario);
CREATE INDEX IF NOT EXISTS idx_reset_expira ON password_reset(expira_en);

COMMIT;
