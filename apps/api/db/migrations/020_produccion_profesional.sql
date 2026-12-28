-- 020 · Producción y pago a profesionales (Finanzas PR 2) — aditiva e idempotente: no reescribe ni borra nada.
--  · personal.porcentaje_pago  → % que se le paga al profesional sobre el valor de cada visita (NULL = «sin definir»).
--  · suscripcion_valor         → congela el valor de cada servicio al COMPRAR un plan (editar un plan reescribe plan_servicio).
--  · liquidacion               → un pago registrado a un profesional (la app solo lo REGISTRA; no mueve dinero).
--  · produccion                → una fila por visita realizada o con cliente ausente; valor y porcentaje congelados.
-- Las tablas nuevas llevan RLS activo (deny-all para la API REST de Supabase; la API entra con petcare_app, que la salta).
-- Tras aplicarla hay que volver a ejecutar db/security/02_supabase_app_role.sql para dar permisos sobre las tablas nuevas.
BEGIN;

ALTER TABLE personal ADD COLUMN IF NOT EXISTS porcentaje_pago NUMERIC(5,2);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'personal_porcentaje_pago' AND conrelid = 'personal'::regclass) THEN
    ALTER TABLE personal ADD CONSTRAINT personal_porcentaje_pago CHECK (porcentaje_pago IS NULL OR porcentaje_pago BETWEEN 0 AND 100);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS suscripcion_valor (
    id_suscripcion INTEGER       NOT NULL REFERENCES suscripcion(id_suscripcion) ON DELETE CASCADE,
    id_servicio    INTEGER       NOT NULL REFERENCES servicio(id_servicio),
    cantidad       INTEGER       NOT NULL CHECK (cantidad > 0),
    valor_lista    NUMERIC(12,2) NOT NULL CHECK (valor_lista >= 0),
    valor_unitario NUMERIC(12,2) NOT NULL CHECK (valor_unitario >= 0),
    PRIMARY KEY (id_suscripcion, id_servicio)
);

CREATE TABLE IF NOT EXISTS liquidacion (
    id_liquidacion SERIAL PRIMARY KEY,
    id_personal    INTEGER       NOT NULL REFERENCES personal(id_personal),
    desde          DATE          NOT NULL,
    hasta          DATE          NOT NULL,
    total          NUMERIC(12,2) NOT NULL CHECK (total >= 0),
    medio_pago     VARCHAR(30)   NOT NULL,
    nota           VARCHAR(500),
    es_prueba      BOOLEAN       NOT NULL,
    fecha_registro TIMESTAMPTZ   NOT NULL DEFAULT now(),
    id_registra    INTEGER       REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    CONSTRAINT liquidacion_rango CHECK (hasta >= desde)
);
CREATE INDEX IF NOT EXISTS idx_liquidacion_personal ON liquidacion (id_personal, fecha_registro DESC);

CREATE TABLE IF NOT EXISTS produccion (
    id_cita           INTEGER       PRIMARY KEY REFERENCES cita(id_cita),
    id_personal       INTEGER       NOT NULL REFERENCES personal(id_personal),
    id_servicio       INTEGER       NOT NULL REFERENCES servicio(id_servicio),
    fecha             DATE          NOT NULL,
    tipo              VARCHAR(10)   NOT NULL CHECK (tipo IN ('realizada','ausencia')),
    origen            VARCHAR(10)   NOT NULL CHECK (origen IN ('individual','plan','sin_cobro')),
    valor_lista       NUMERIC(12,2) NOT NULL CHECK (valor_lista >= 0),
    valor_producido   NUMERIC(12,2) NOT NULL CHECK (valor_producido >= 0),
    porcentaje        NUMERIC(5,2)  CHECK (porcentaje IS NULL OR porcentaje BETWEEN 0 AND 100),
    monto_profesional NUMERIC(12,2) CHECK (monto_profesional IS NULL OR monto_profesional >= 0),
    es_prueba         BOOLEAN       NOT NULL,
    id_liquidacion    INTEGER       REFERENCES liquidacion(id_liquidacion),
    -- Sin porcentaje no hay monto: «sin definir» nunca se guarda como $0.
    CONSTRAINT produccion_monto_con_porcentaje CHECK (monto_profesional IS NULL OR porcentaje IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_produccion_personal_fecha ON produccion (id_personal, fecha);
CREATE INDEX IF NOT EXISTS idx_produccion_por_pagar ON produccion (id_personal) WHERE id_liquidacion IS NULL;

ALTER TABLE suscripcion_valor ENABLE ROW LEVEL SECURITY;
ALTER TABLE liquidacion       ENABLE ROW LEVEL SECURITY;
ALTER TABLE produccion        ENABLE ROW LEVEL SECURITY;

COMMIT;
