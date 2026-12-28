-- 019 · Marca de pagos de prueba (Finanzas PR 1) — aditiva e idempotente.
-- El sandbox de Wompi genera pagos «Aprobado» iguales a los reales: sin una marca, al pasar a producción se sumarían ventas
-- ficticias en Finanzas. Los pagos que ya existen quedan como PRUEBA (el propietario solo ha usado el sandbox) y los nuevos
-- nacen con FALSE por defecto; la API escribe el valor según el modo (proveedor «simulada» o llaves pub_test_).
-- Volver a ejecutarla NO reclasifica nada: solo actúa si la columna todavía no existe.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = 'pago' AND column_name = 'es_prueba'
  ) THEN
    ALTER TABLE pago ADD COLUMN es_prueba BOOLEAN NOT NULL DEFAULT TRUE;   -- las filas existentes → prueba
    ALTER TABLE pago ALTER COLUMN es_prueba SET DEFAULT FALSE;             -- las nuevas → real salvo que la API diga otra cosa
  END IF;
END $$;

-- Índices por el DÍA en la zona del negocio: es exactamente la expresión que usan los reportes de Finanzas, así que el planificador puede usarlos.
CREATE INDEX IF NOT EXISTS idx_pago_dia_bogota ON pago (((fecha_pago AT TIME ZONE 'America/Bogota')::date));
CREATE INDEX IF NOT EXISTS idx_devolucion_dia_bogota ON devolucion (((fecha_proceso AT TIME ZONE 'America/Bogota')::date));

COMMIT;
