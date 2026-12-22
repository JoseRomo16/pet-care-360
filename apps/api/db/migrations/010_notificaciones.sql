-- Notificaciones por correo (spec: specs/features/09-notificaciones.md).
-- No destructiva e idempotente: una tabla técnica que registra cada aviso enviado para que
-- reejecutar el proceso de recordatorios nunca duplique un correo.

BEGIN;

CREATE TABLE IF NOT EXISTS notificacion_enviada (
    id_notificacion SERIAL PRIMARY KEY,
    id_usuario      INTEGER     NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    tipo            VARCHAR(40) NOT NULL,   -- p. ej. cita_en_camino, cita_recordatorio_24h, vacuna_recordatorio
    id_entidad      INTEGER     NOT NULL,   -- id de la cita o del tratamiento al que se refiere
    ocurrencia      VARCHAR(60) NOT NULL DEFAULT '1',  -- distingue repeticiones legítimas (hito 7d/1d/0d + fecha)
    enviada_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_notificacion_enviada UNIQUE (id_usuario, tipo, id_entidad, ocurrencia)
);

-- Consultas del proceso: ¿ya se envió este aviso de esta entidad?
CREATE INDEX IF NOT EXISTS idx_notificacion_entidad ON notificacion_enviada (tipo, id_entidad);

ALTER TABLE notificacion_enviada ENABLE ROW LEVEL SECURITY;

COMMIT;
