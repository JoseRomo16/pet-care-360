-- 012 · Compra individual de una atención (pago por cita) — no destructiva e idempotente.
--  · CITA admite el estado «Pendiente de pago» (horario retenido mientras se paga). La columna estado
--    era VARCHAR(12): se amplía a 20 (el valor nuevo mide 17).
--  · PAGO ya puede apuntar a una cita (id_cita, desde 001) y a una suscripción (nullable desde 001), con
--    el CHECK «exactamente una de las dos» (pago_objeto_unico). Aquí solo se asegura el índice por cita
--    y que ese CHECK exista aunque la base venga de una versión anterior.
BEGIN;

ALTER TABLE cita ALTER COLUMN estado TYPE VARCHAR(20);

DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN
        SELECT conname FROM pg_constraint
         WHERE conrelid = 'cita'::regclass AND contype = 'c'
           AND pg_get_constraintdef(oid) LIKE '%estado%' AND pg_get_constraintdef(oid) LIKE '%Programada%'
    LOOP
        EXECUTE format('ALTER TABLE cita DROP CONSTRAINT %I', r.conname);
    END LOOP;
    ALTER TABLE cita ADD CONSTRAINT cita_estado_check CHECK (estado IN
        ('Pendiente de pago','Programada','Confirmada','Realizada','Cancelada','No atendida'));

    -- id_suscripcion nullable (pago de una cita) y CHECK de objeto único.
    ALTER TABLE pago ALTER COLUMN id_suscripcion DROP NOT NULL;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'pago'::regclass AND conname = 'pago_objeto_unico') THEN
        ALTER TABLE pago ADD CONSTRAINT pago_objeto_unico
            CHECK ((id_suscripcion IS NOT NULL) <> (id_cita IS NOT NULL));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pago_cita ON pago(id_cita) WHERE id_cita IS NOT NULL;
-- Búsqueda rápida de reservas por pagar (liberación de horarios vencidos).
CREATE INDEX IF NOT EXISTS idx_cita_pendiente_pago ON cita(id_cita) WHERE estado = 'Pendiente de pago';

COMMIT;
