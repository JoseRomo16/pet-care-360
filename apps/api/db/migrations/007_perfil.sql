-- Perfil: foto y preferencias propias (spec: specs/features/08-perfil.md).
-- No destructiva e idempotente: solo crea dos tablas técnicas ligadas a USUARIO.

BEGIN;

-- La foto vive en la base (el despliegue serverless no tiene disco). Tabla aparte para que
-- las consultas de USUARIO no arrastren el binario.
CREATE TABLE IF NOT EXISTS usuario_foto (
    id_usuario     INTEGER PRIMARY KEY REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    mime           VARCHAR(20) NOT NULL CHECK (mime IN ('image/jpeg','image/webp')),
    datos          BYTEA       NOT NULL CHECK (octet_length(datos) <= 61440),
    actualizada_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS usuario_preferencias (
    id_usuario               INTEGER PRIMARY KEY REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    correo_recordatorio_cita BOOLEAN     NOT NULL DEFAULT TRUE,
    correo_control_salud     BOOLEAN     NOT NULL DEFAULT TRUE,
    correo_agenda            BOOLEAN     NOT NULL DEFAULT TRUE,
    medio_pago_preferido     VARCHAR(20) CHECK (medio_pago_preferido IN ('Tarjeta','PSE','Efectivo','Otro')),
    actualizada_en           TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE usuario_foto ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuario_preferencias ENABLE ROW LEVEL SECURITY;

COMMIT;
