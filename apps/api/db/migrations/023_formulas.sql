-- 023 · Atención y fórmula veterinaria (H2) — solo AGREGA: no borra ni transforma datos. Es idempotente.
--  · tratamiento            → motivo, temperatura, hallazgos y diagnóstico de la atención.
--  · formula                → la fórmula emitida: copia de lo impreso, la firma de ese momento, el PDF y su huella.
--                             Una emitida no se edita: se anula con motivo y se conserva. Una vigente por visita.
--  · formula_item/_etapa    → sus medicamentos y etapas de dosis, con las fechas que calculó la app (nunca dosis).
--  · formula_consecutivo    → numeración por año, sin repetidos.
--  · examen_solicitado      → exámenes pedidos, pendientes hasta que se suba el resultado (H3).
--  · personal_firma         → imagen de la firma de cada veterinario.
--  · formula_acceso         → quién consultó o descargó cada fórmula.
--  · medicamento_mascota    → de qué fórmula viene lo que la mascota toma.
-- Las referencias a cita, mascota y personal NO borran en cascada: una fórmula no desaparece porque se borre lo demás.
-- Las tablas nuevas llevan RLS activo (deny-all para la API REST de Supabase; la API entra con petcare_app, que la salta).
BEGIN;

ALTER TABLE tratamiento ADD COLUMN IF NOT EXISTS motivo        VARCHAR(500);
ALTER TABLE tratamiento ADD COLUMN IF NOT EXISTS temperatura_c NUMERIC(3,1) CHECK (temperatura_c BETWEEN 30 AND 45);
ALTER TABLE tratamiento ADD COLUMN IF NOT EXISTS hallazgos     VARCHAR(2000);
ALTER TABLE tratamiento ADD COLUMN IF NOT EXISTS diagnostico   VARCHAR(1000);

CREATE TABLE IF NOT EXISTS formula_consecutivo (
    anio    INTEGER PRIMARY KEY,
    ultimo  INTEGER NOT NULL CHECK (ultimo > 0)
);

CREATE TABLE IF NOT EXISTS formula (
    id_formula        SERIAL PRIMARY KEY,
    consecutivo       VARCHAR(13)  NOT NULL UNIQUE,
    id_cita           INTEGER      NOT NULL REFERENCES cita(id_cita),
    id_mascota        INTEGER      NOT NULL REFERENCES mascota(id_mascota),
    id_personal       INTEGER      NOT NULL REFERENCES personal(id_personal),
    clave             UUID         NOT NULL,              -- la del envío: repetirlo no emite otra
    envio             CHAR(64)     NOT NULL,              -- huella de lo enviado: la misma clave con otro contenido se rechaza
    contenido         JSONB        NOT NULL,
    firma             BYTEA        NOT NULL,              -- la firma con la que se emitió: cambiarla después no la toca
    pdf               BYTEA        NOT NULL,              -- el emitido, una sola vez: nunca se reescribe
    huella            CHAR(64)     NOT NULL,
    emitida_en        TIMESTAMPTZ  NOT NULL,
    anulada_en        TIMESTAMPTZ,
    anulada_por       INTEGER      REFERENCES usuario(id_usuario),
    motivo_anulacion  VARCHAR(300),
    CONSTRAINT formula_clave UNIQUE (id_cita, clave),
    CONSTRAINT formula_anulacion CHECK (
        (anulada_en IS NULL) = (anulada_por IS NULL) AND (anulada_en IS NULL) = (motivo_anulacion IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_formula_vigente_por_cita ON formula (id_cita) WHERE anulada_en IS NULL;
CREATE INDEX IF NOT EXISTS idx_formula_mascota ON formula (id_mascota);

CREATE TABLE IF NOT EXISTS formula_item (
    id_item           SERIAL PRIMARY KEY,
    id_formula        INTEGER       NOT NULL REFERENCES formula(id_formula),
    orden             SMALLINT      NOT NULL,
    nombre            VARCHAR(80)   NOT NULL,
    nombre_comercial  VARCHAR(120),
    forma             VARCHAR(60)   NOT NULL,
    concentracion     VARCHAR(60),
    via               VARCHAR(60)   NOT NULL,
    cantidad          NUMERIC(6,2)  NOT NULL CHECK (cantidad > 0),
    unidad            VARCHAR(80)   NOT NULL,
    inicio            DATE          NOT NULL,
    indicaciones      VARCHAR(800),
    reemplazo         VARCHAR(300),
    CONSTRAINT formula_item_orden UNIQUE (id_formula, orden)
);

CREATE TABLE IF NOT EXISTS formula_etapa (
    id_etapa    SERIAL PRIMARY KEY,
    id_item     INTEGER      NOT NULL REFERENCES formula_item(id_item),
    orden       SMALLINT     NOT NULL,
    dosis       VARCHAR(120) NOT NULL,
    frecuencia  VARCHAR(120) NOT NULL,
    duracion    VARCHAR(13)  NOT NULL CHECK (duracion IN ('dias','hasta_control','indefinida')),
    dias        SMALLINT,
    inicio      DATE         NOT NULL,
    fin         DATE,                   -- NULL: por tiempo indefinido
    CONSTRAINT formula_etapa_orden UNIQUE (id_item, orden)
);

CREATE TABLE IF NOT EXISTS examen_solicitado (
    id_examen   SERIAL PRIMARY KEY,
    id_cita     INTEGER      NOT NULL REFERENCES cita(id_cita),
    id_mascota  INTEGER      NOT NULL REFERENCES mascota(id_mascota),
    id_formula  INTEGER      REFERENCES formula(id_formula),   -- NULL: pedido sin fórmula
    nombre      VARCHAR(120) NOT NULL,
    nota        VARCHAR(200),
    estado      VARCHAR(10)  NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','subido','anulado')),
    creado_en   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_examen_solicitado_mascota ON examen_solicitado (id_mascota);

CREATE TABLE IF NOT EXISTS personal_firma (
    id_personal     INTEGER PRIMARY KEY REFERENCES personal(id_personal) ON DELETE CASCADE,
    imagen          BYTEA       NOT NULL,
    tipo            VARCHAR(10) NOT NULL CHECK (tipo IN ('image/png','image/jpeg')),
    actualizada_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS formula_acceso (
    id_acceso   BIGSERIAL PRIMARY KEY,
    id_formula  INTEGER     NOT NULL REFERENCES formula(id_formula),
    id_usuario  INTEGER     NOT NULL REFERENCES usuario(id_usuario),
    accion      VARCHAR(10) NOT NULL CHECK (accion IN ('consulta','descarga')),
    en          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_formula_acceso_formula ON formula_acceso (id_formula);

ALTER TABLE medicamento_mascota ADD COLUMN IF NOT EXISTS id_formula INTEGER REFERENCES formula(id_formula);
ALTER TABLE medicamento_mascota ADD COLUMN IF NOT EXISTS id_item    INTEGER REFERENCES formula_item(id_item);

ALTER TABLE formula_consecutivo ENABLE ROW LEVEL SECURITY;
ALTER TABLE formula             ENABLE ROW LEVEL SECURITY;
ALTER TABLE formula_item        ENABLE ROW LEVEL SECURITY;
ALTER TABLE formula_etapa       ENABLE ROW LEVEL SECURITY;
ALTER TABLE examen_solicitado   ENABLE ROW LEVEL SECURITY;
ALTER TABLE personal_firma      ENABLE ROW LEVEL SECURITY;
ALTER TABLE formula_acceso      ENABLE ROW LEVEL SECURITY;

-- Permisos de la API (rol petcare_app), solo si el rol existe. Sin DELETE: nada de esto se borra (salvo cambiar la firma).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    GRANT SELECT, INSERT, UPDATE ON formula_consecutivo, formula, formula_item, formula_etapa, examen_solicitado, formula_acceso TO petcare_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON personal_firma TO petcare_app;
    -- Los permisos por defecto del rol (db/security) incluyen DELETE en toda tabla nueva: aquí se quita.
    REVOKE DELETE ON formula_consecutivo, formula, formula_item, formula_etapa, examen_solicitado, formula_acceso FROM petcare_app;
    GRANT USAGE, SELECT ON SEQUENCE formula_id_formula_seq, formula_item_id_item_seq, formula_etapa_id_etapa_seq,
      examen_solicitado_id_examen_seq, formula_acceso_id_acceso_seq TO petcare_app;
  END IF;
END $$;

COMMIT;
