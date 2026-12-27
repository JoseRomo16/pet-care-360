-- 016 · Inasistencias, excepciones y motivo de cancelación — no destructiva e idempotente.
-- «No atendida» deja de ser un estado mudo: guarda quién no estuvo (el cliente o el profesional), la nota de
-- lo ocurrido y, si el administrador la autoriza, una excepción que devuelve el dinero o el uso. El CHECK de
-- estados NO cambia. Las citas antiguas quedan con motivo NULL y conservan su comportamiento (devuelven el uso).
BEGIN;

ALTER TABLE cita ADD COLUMN IF NOT EXISTS motivo_no_atendida   VARCHAR(30);
ALTER TABLE cita ADD COLUMN IF NOT EXISTS nota_no_atendida     VARCHAR(500);
ALTER TABLE cita ADD COLUMN IF NOT EXISTS excepcion_devolucion BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE cita ADD COLUMN IF NOT EXISTS excepcion_por        INTEGER REFERENCES usuario(id_usuario) ON DELETE SET NULL;
ALTER TABLE cita ADD COLUMN IF NOT EXISTS excepcion_en         TIMESTAMPTZ;
ALTER TABLE cita ADD COLUMN IF NOT EXISTS excepcion_motivo     VARCHAR(255);
-- Motivo con que el administrador canceló la visita (lo ve el cliente).
ALTER TABLE cita ADD COLUMN IF NOT EXISTS motivo_cancelacion   VARCHAR(500);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cita_motivo_no_atendida_chk') THEN
    ALTER TABLE cita ADD CONSTRAINT cita_motivo_no_atendida_chk
      CHECK (motivo_no_atendida IS NULL OR motivo_no_atendida IN ('Cliente ausente', 'Profesional no asistió'));
  END IF;
END $$;

-- Ampliación de vigencia de un plan por el administrador (cuando hay que devolver un uso y el plan ya venció).
ALTER TABLE suscripcion ADD COLUMN IF NOT EXISTS extension_por    INTEGER REFERENCES usuario(id_usuario) ON DELETE SET NULL;
ALTER TABLE suscripcion ADD COLUMN IF NOT EXISTS extension_en     TIMESTAMPTZ;
ALTER TABLE suscripcion ADD COLUMN IF NOT EXISTS extension_motivo VARCHAR(255);

COMMIT;
