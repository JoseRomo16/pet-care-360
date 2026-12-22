-- 008 · Pagos con pasarela (Wompi) — no destructiva e idempotente.
-- Una suscripción nace «Pendiente» y pasa a «Activa» solo cuando la pasarela confirma el pago.
BEGIN;

-- 1) Estado «Pendiente» en SUSCRIPCION.
ALTER TABLE suscripcion DROP CONSTRAINT IF EXISTS suscripcion_estado_check;
ALTER TABLE suscripcion ADD CONSTRAINT suscripcion_estado_check
  CHECK (estado IN ('Pendiente','Activa','Vencida','Cancelada'));

-- 2) Datos de la transacción en PAGO.
ALTER TABLE pago ADD COLUMN IF NOT EXISTS referencia           VARCHAR(60);
ALTER TABLE pago ADD COLUMN IF NOT EXISTS proveedor            VARCHAR(20);
ALTER TABLE pago ADD COLUMN IF NOT EXISTS id_transaccion       VARCHAR(80);
ALTER TABLE pago ADD COLUMN IF NOT EXISTS estado_pasarela      VARCHAR(20);
ALTER TABLE pago ADD COLUMN IF NOT EXISTS expira_en            TIMESTAMPTZ;
ALTER TABLE pago ADD COLUMN IF NOT EXISTS fecha_actualizacion  TIMESTAMPTZ NOT NULL DEFAULT now();

-- La referencia es única entre pagos (varios NULL permitidos: pagos anteriores a esta migración).
CREATE UNIQUE INDEX IF NOT EXISTS uq_pago_referencia ON pago(referencia) WHERE referencia IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pago_suscripcion ON pago(id_suscripcion);

-- 3) Eventos recibidos de la pasarela: garantiza idempotencia y evita repeticiones (replay).
CREATE TABLE IF NOT EXISTS pago_evento (
    id_evento   SERIAL PRIMARY KEY,
    proveedor   VARCHAR(20)  NOT NULL,
    checksum    VARCHAR(128) NOT NULL,
    referencia  VARCHAR(60),
    estado      VARCHAR(20),
    resultado   VARCHAR(30)  NOT NULL,
    recibido_en TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_pago_evento UNIQUE (proveedor, checksum)
);
ALTER TABLE pago_evento ENABLE ROW LEVEL SECURITY;

COMMIT;
