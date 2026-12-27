-- 013 · Devoluciones de atenciones pagadas individualmente — no destructiva e idempotente.
-- Una devolución nace en la MISMA transacción que cancela una cita pagada; id_pago UNIQUE garantiza
-- que un pago se devuelva una sola vez (los reintentos y las cancelaciones dobles no duplican).
BEGIN;

CREATE TABLE IF NOT EXISTS devolucion (
    id_devolucion   SERIAL PRIMARY KEY,
    id_pago         INTEGER NOT NULL UNIQUE REFERENCES pago(id_pago),
    id_cita         INTEGER REFERENCES cita(id_cita) ON DELETE SET NULL,
    monto           NUMERIC(12,2) NOT NULL CHECK (monto > 0),
    estado          VARCHAR(20) NOT NULL DEFAULT 'Solicitada'
                      CHECK (estado IN ('Solicitada','Procesada','Fallida','Pendiente manual')),
    metodo          VARCHAR(10) NOT NULL CHECK (metodo IN ('pasarela','manual')),
    motivo          VARCHAR(255),
    id_externo      VARCHAR(80),
    nota            VARCHAR(500),
    fecha_solicitud TIMESTAMPTZ NOT NULL DEFAULT now(),
    fecha_proceso   TIMESTAMPTZ,
    id_solicita     INTEGER REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    id_procesa      INTEGER REFERENCES usuario(id_usuario) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_devolucion_estado ON devolucion(estado);
ALTER TABLE devolucion ENABLE ROW LEVEL SECURITY;

COMMIT;
