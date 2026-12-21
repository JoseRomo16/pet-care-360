-- "En camino" con llegada estimada declarada por el profesional (sin GPS) y peso
-- registrado en cada atención (historial de salud). Spec: features/05-citas.md,
-- features/02-mascotas.md. No destructiva: solo añade columnas opcionales.

BEGIN;

-- CITA: momento en que el profesional salió y hora estimada de llegada.
-- Se limpian cuando la cita pasa a Realizada, No atendida o Cancelada.
ALTER TABLE cita ADD COLUMN IF NOT EXISTS en_camino_desde  TIMESTAMPTZ NULL;
ALTER TABLE cita ADD COLUMN IF NOT EXISTS llegada_estimada TIMESTAMPTZ NULL;

-- TRATAMIENTO: peso medido en la atención (alimenta la curva de peso de la mascota).
ALTER TABLE tratamiento ADD COLUMN IF NOT EXISTS peso_kg NUMERIC(5,2) NULL
    CONSTRAINT tratamiento_peso_kg_check CHECK (peso_kg IS NULL OR peso_kg > 0);

COMMIT;
