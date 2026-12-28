-- 018 · «No puedo atenderla» (QA PR C, P2-3) — aditiva e idempotente.
-- El profesional puede avisar a la administración que no podrá atender una visita. Se guarda el motivo y el instante en la
-- cita (sin cambiar su estado: el administrador decide si cambia de profesional o cancela). Ambas columnas admiten NULL, así
-- que el código ANTERIOR sigue funcionando con la migración aplicada: se aplica en Supabase ANTES de integrar el PR.
BEGIN;

ALTER TABLE cita ADD COLUMN IF NOT EXISTS no_puede_motivo VARCHAR(500);
ALTER TABLE cita ADD COLUMN IF NOT EXISTS no_puede_en TIMESTAMPTZ;

COMMIT;
