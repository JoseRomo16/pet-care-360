-- 017 · Ciudad de la visita (QA PR B, cobertura) — aditiva e idempotente.
-- Cada cita guarda la ciudad donde se atiende (`ciudad_atencion`). La columna lleva valor por defecto 'Pasto' (la única
-- ciudad de cobertura al lanzar) para que el código ANTERIOR, que no la conoce, siga insertando citas mientras se
-- despliega: por eso esta migración se aplica en Supabase ANTES de integrar el PR. Las citas existentes quedan en 'Pasto'.
-- La lista de ciudades que se pueden vender vive en la variable CIUDADES_COBERTURA de la API, no en la base.
BEGIN;

ALTER TABLE cita ADD COLUMN IF NOT EXISTS ciudad_atencion VARCHAR(60) NOT NULL DEFAULT 'Pasto';

-- Relleno defensivo (reejecutable): ninguna cita queda sin ciudad.
UPDATE cita SET ciudad_atencion = 'Pasto' WHERE btrim(ciudad_atencion) = '';

COMMIT;
