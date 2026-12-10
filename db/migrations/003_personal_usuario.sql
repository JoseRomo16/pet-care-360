-- Rol Personal con cuenta de acceso (spec: specs/features/06-personal.md).
-- No destructiva: amplía el dominio de USUARIO.rol y enlaza PERSONAL → USUARIO.

BEGIN;

-- USUARIO.rol admite 'Personal'.
ALTER TABLE usuario DROP CONSTRAINT IF EXISTS usuario_rol_check;
ALTER TABLE usuario ADD CONSTRAINT usuario_rol_check
    CHECK (rol IN ('Cliente','Personal','Administrador'));

-- Enlace opcional 1:1 del profesional con su cuenta.
ALTER TABLE personal
    ADD COLUMN IF NOT EXISTS id_usuario INTEGER UNIQUE
        REFERENCES usuario(id_usuario) ON DELETE SET NULL;

COMMIT;
