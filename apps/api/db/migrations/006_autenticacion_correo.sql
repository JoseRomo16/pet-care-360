-- Activación de cuentas por correo e inicio de sesión con Google
-- (spec: specs/features/01-auth.md). No destructiva e idempotente.

BEGIN;

-- correo_verificado controla el inicio de sesión. DEFAULT TRUE: las cuentas existentes, las
-- del seed y las creadas por el administrador siguen entrando; solo el registro público con
-- contraseña inserta FALSE.
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS correo_verificado BOOLEAN NOT NULL DEFAULT TRUE;
-- Cuándo se demostró el control del buzón (activación, restablecimiento o Google).
-- NULL = nunca se comprobó; se usa al vincular una cuenta con Google.
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS correo_verificado_en TIMESTAMPTZ NULL;
-- Identificador estable de la cuenta de Google (claim `sub`).
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255) NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_google_sub ON usuario(google_sub);

-- Tokens de activación: un solo uso, caducan y solo se guarda su hash SHA-256.
CREATE TABLE IF NOT EXISTS activacion_cuenta (
    id_activacion  SERIAL PRIMARY KEY,
    id_usuario     INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    token_hash     CHAR(64) NOT NULL UNIQUE,
    expira_en      TIMESTAMPTZ NOT NULL,
    usado          BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activacion_usuario ON activacion_cuenta(id_usuario);

ALTER TABLE activacion_cuenta ENABLE ROW LEVEL SECURITY;

COMMIT;
