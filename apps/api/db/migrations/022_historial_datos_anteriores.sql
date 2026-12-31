-- 022 · Historial médico, parte 1 (H1): lo que la mascota vivió ANTES de PetCare — aditiva e idempotente: no reescribe ni borra nada.
--  · vacuna_registro     → vacunas informadas por el propietario (o agregadas por un veterinario), con verificación.
--  · medicamento_mascota → lo que la mascota toma o tomó. La dosis es el TEXTO que escribió la persona: la app no la calcula.
--  · condicion_mascota   → alergias y enfermedades.
-- `mascota.condiciones_medicas` (texto libre) se conserva tal cual y se sigue mostrando: esta migración no la toca ni la copia.
-- Los tratamientos registrados en PetCare tampoco cambian: la API une las vacunas de ambos lados al leer.
-- Retirar es siempre lógico (`retirada_en` / `activa`): ningún registro de salud se borra.
-- `version` sube con cada cambio: editar y verificar exigen la versión que la persona vio, así nadie verifica datos que cambiaron.
-- Las tablas nuevas llevan RLS activo (deny-all para la API REST de Supabase; la API entra con petcare_app, que la salta).
-- Tras aplicarla hay que volver a ejecutar db/security/02_supabase_app_role.sql (concede permisos sobre las tablas nuevas).
BEGIN;

CREATE TABLE IF NOT EXISTS vacuna_registro (
    id_vacuna        SERIAL PRIMARY KEY,
    id_mascota       INTEGER      NOT NULL REFERENCES mascota(id_mascota) ON DELETE CASCADE,
    nombre           VARCHAR(40)  NOT NULL CHECK (char_length(btrim(nombre)) >= 2),
    -- 'mes': solo se sabe el mes y el año, y la fecha se guarda como el día 1. 'desconocida': sin fecha.
    fecha            DATE,
    fecha_precision  VARCHAR(12)  NOT NULL CHECK (fecha_precision IN ('exacta','mes','desconocida')),
    proximo_refuerzo DATE,
    veterinaria      VARCHAR(80),
    origen           VARCHAR(12)  NOT NULL CHECK (origen IN ('cliente','veterinario')),
    id_personal      INTEGER      REFERENCES personal(id_personal),  -- quién la agregó, si fue un veterinario
    verificada_por   INTEGER      REFERENCES personal(id_personal),
    verificada_en    TIMESTAMPTZ,
    version          INTEGER      NOT NULL DEFAULT 1,
    creada_en        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actualizada_en   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    retirada_en      TIMESTAMPTZ,
    CONSTRAINT vacuna_registro_fecha CHECK (
        (fecha_precision = 'desconocida') = (fecha IS NULL)
        AND (fecha_precision <> 'mes' OR EXTRACT(DAY FROM fecha) = 1)),
    CONSTRAINT vacuna_registro_refuerzo CHECK (fecha IS NULL OR proximo_refuerzo IS NULL OR proximo_refuerzo > fecha),
    CONSTRAINT vacuna_registro_origen CHECK ((origen = 'veterinario') = (id_personal IS NOT NULL)),
    -- Quién y cuándo van juntos, y solo se verifica lo que informó el propietario.
    CONSTRAINT vacuna_registro_verificacion CHECK (
        (verificada_en IS NULL) = (verificada_por IS NULL) AND (verificada_en IS NULL OR origen = 'cliente'))
);
CREATE INDEX IF NOT EXISTS idx_vacuna_registro_mascota ON vacuna_registro (id_mascota);

CREATE TABLE IF NOT EXISTS medicamento_mascota (
    id_medicamento   SERIAL PRIMARY KEY,
    id_mascota       INTEGER      NOT NULL REFERENCES mascota(id_mascota) ON DELETE CASCADE,
    nombre           VARCHAR(80)  NOT NULL CHECK (char_length(btrim(nombre)) >= 2),
    para_que         VARCHAR(120),
    dosis            VARCHAR(120),
    frecuencia       VARCHAR(120),
    desde            DATE,
    hasta            DATE,         -- fecha de fin; NULL = «aún lo toma»
    indicado_por     VARCHAR(80),
    origen           VARCHAR(12)  NOT NULL CHECK (origen IN ('cliente','veterinario')),
    id_personal      INTEGER      REFERENCES personal(id_personal),
    version          INTEGER      NOT NULL DEFAULT 1,
    creado_en        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actualizado_en   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    retirado_en      TIMESTAMPTZ,
    CONSTRAINT medicamento_mascota_fechas CHECK (desde IS NULL OR hasta IS NULL OR hasta >= desde),
    CONSTRAINT medicamento_mascota_origen CHECK ((origen = 'veterinario') = (id_personal IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_medicamento_mascota_mascota ON medicamento_mascota (id_mascota);

CREATE TABLE IF NOT EXISTS condicion_mascota (
    id_condicion     SERIAL PRIMARY KEY,
    id_mascota       INTEGER      NOT NULL REFERENCES mascota(id_mascota) ON DELETE CASCADE,
    tipo             VARCHAR(12)  NOT NULL CHECK (tipo IN ('alergia','enfermedad')),
    descripcion      VARCHAR(160) NOT NULL CHECK (char_length(btrim(descripcion)) >= 2),
    origen           VARCHAR(12)  NOT NULL CHECK (origen IN ('cliente','veterinario')),
    id_personal      INTEGER      REFERENCES personal(id_personal),
    activa           BOOLEAN      NOT NULL DEFAULT TRUE,
    version          INTEGER      NOT NULL DEFAULT 1,
    creada_en        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actualizada_en   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    retirada_en      TIMESTAMPTZ,
    CONSTRAINT condicion_mascota_retiro CHECK (activa = (retirada_en IS NULL)),
    CONSTRAINT condicion_mascota_origen CHECK ((origen = 'veterinario') = (id_personal IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_condicion_mascota_mascota ON condicion_mascota (id_mascota);

ALTER TABLE vacuna_registro     ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicamento_mascota ENABLE ROW LEVEL SECURITY;
ALTER TABLE condicion_mascota   ENABLE ROW LEVEL SECURITY;

-- Permisos de la API (rol petcare_app), solo si el rol existe: lo mismo que concede 02_supabase_app_role.sql. Sin DELETE a
-- propósito en este bloque: la app nunca borra registros de salud (al volver a ejecutar aquel archivo sí queda concedido).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    GRANT SELECT, INSERT, UPDATE ON vacuna_registro, medicamento_mascota, condicion_mascota TO petcare_app;
    GRANT USAGE, SELECT ON SEQUENCE vacuna_registro_id_vacuna_seq, medicamento_mascota_id_medicamento_seq,
      condicion_mascota_id_condicion_seq TO petcare_app;
  END IF;
END $$;

COMMIT;
