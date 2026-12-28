-- 021 · «Necesito ayuda»: solicitudes de clientes y profesionales y su bandeja para la administración —
-- aditiva e idempotente: no reescribe ni borra nada, y puede ejecutarse varias veces.
--  · soporte_solicitud → una solicitud (asunto, categoría, estado, plazo legal si es de datos personales).
--  · soporte_mensaje   → los mensajes de la conversación (de la persona y del equipo).
-- Las tablas nuevas llevan RLS activo (deny-all para la API REST de Supabase; la API entra con petcare_app, que la salta).
-- Tras aplicarla hay que volver a ejecutar db/security/02_supabase_app_role.sql (concede permisos sobre las tablas nuevas).
--
-- Decisión de diseño (a confirmar con el abogado): id_usuario es ON DELETE RESTRICT, no CASCADE.
-- Una consulta o un reclamo de datos personales (Ley 1581 de 2012) es la constancia de que la empresa lo recibió y lo
-- atendió; con CASCADE, borrar una cuenta borraría esa constancia en silencio. Con RESTRICT la base se niega a borrar
-- un usuario que tenga solicitudes: primero se decide qué hacer con ellas (hoy ninguna parte de la app borra usuarios;
-- las cuentas se desactivan). Si la ley exige poder suprimir la cuenta entera, la salida es anonimizar al usuario, no
-- perder la constancia.
BEGIN;

CREATE TABLE IF NOT EXISTS soporte_solicitud (
    id_solicitud         SERIAL PRIMARY KEY,
    id_usuario           INTEGER       NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    -- Rol de quien escribió, al momento de escribir (un profesional ve «Personal» aunque luego cambie de rol).
    rol_origen           VARCHAR(10)   NOT NULL CHECK (rol_origen IN ('Cliente','Personal')),
    categoria            VARCHAR(10)   NOT NULL CHECK (categoria IN ('cita','pagos','cuenta','datos','app','otro')),
    -- Solo en «Mis datos personales»: consulta (10 días hábiles) o reclamo (15 días hábiles), como dice la Política.
    tipo_datos           VARCHAR(10)   CHECK (tipo_datos IN ('consulta','reclamo')),
    asunto               VARCHAR(120)  NOT NULL CHECK (char_length(btrim(asunto)) >= 3),
    id_cita              INTEGER       REFERENCES cita(id_cita) ON DELETE SET NULL,
    estado               VARCHAR(10)   NOT NULL DEFAULT 'Abierta' CHECK (estado IN ('Abierta','Respondida','Cerrada')),
    -- La genera el navegador al abrir el formulario: un doble clic o un reintento devuelven la MISMA solicitud.
    clave_cliente        UUID          NOT NULL,
    -- Último día para responder (días hábiles de Colombia, festivos incluidos); solo en «datos».
    fecha_limite         DATE,
    creada_en            TIMESTAMPTZ   NOT NULL DEFAULT now(),
    actualizada_en       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    -- Desde cuándo espera respuesta del equipo (NULL si no espera: ya respondida o cerrada).
    sin_responder_desde  TIMESTAMPTZ,
    primera_respuesta_en TIMESTAMPTZ,
    ultima_respuesta_en  TIMESTAMPTZ,
    -- Cuándo vio la persona la conversación por última vez: «Respuesta nueva» = ultima_respuesta_en > usuario_visto_en.
    usuario_visto_en     TIMESTAMPTZ,
    cerrada_en           TIMESTAMPTZ,
    cerrada_por          VARCHAR(10)   CHECK (cerrada_por IN ('persona','equipo','sistema')),
    CONSTRAINT soporte_solicitud_clave UNIQUE (id_usuario, clave_cliente),
    -- Tipo y plazo existen si y solo si es de datos personales.
    CONSTRAINT soporte_solicitud_datos CHECK (
        (categoria = 'datos') = (tipo_datos IS NOT NULL) AND (categoria = 'datos') = (fecha_limite IS NOT NULL)),
    -- «Cerrada» y su fecha y autor van siempre juntos: ningún estado a medias.
    CONSTRAINT soporte_solicitud_cierre CHECK (
        (estado = 'Cerrada') = (cerrada_en IS NOT NULL) AND (estado = 'Cerrada') = (cerrada_por IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_soporte_solicitud_usuario ON soporte_solicitud (id_usuario, creada_en DESC);
CREATE INDEX IF NOT EXISTS idx_soporte_solicitud_bandeja ON soporte_solicitud (estado, actualizada_en DESC);
CREATE INDEX IF NOT EXISTS idx_soporte_solicitud_plazo   ON soporte_solicitud (fecha_limite)
    WHERE categoria = 'datos' AND estado <> 'Cerrada';

CREATE TABLE IF NOT EXISTS soporte_mensaje (
    id_mensaje    SERIAL PRIMARY KEY,
    id_solicitud  INTEGER        NOT NULL REFERENCES soporte_solicitud(id_solicitud) ON DELETE CASCADE,
    autor         VARCHAR(10)    NOT NULL CHECK (autor IN ('persona','equipo')),
    -- Qué administrador respondió (la persona solo ve «Equipo de PetCare 360», nunca este dato).
    id_admin      INTEGER        REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    texto         VARCHAR(2000)  NOT NULL CHECK (char_length(btrim(texto)) >= 2),
    -- Igual que en la solicitud: reintentar el mismo envío no duplica el mensaje.
    clave_cliente UUID,
    creado_en     TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CONSTRAINT soporte_mensaje_admin CHECK (autor = 'equipo' OR id_admin IS NULL)
);
CREATE INDEX IF NOT EXISTS idx_soporte_mensaje_solicitud ON soporte_mensaje (id_solicitud, creado_en);
CREATE UNIQUE INDEX IF NOT EXISTS uq_soporte_mensaje_clave ON soporte_mensaje (id_solicitud, clave_cliente)
    WHERE clave_cliente IS NOT NULL;

ALTER TABLE soporte_solicitud ENABLE ROW LEVEL SECURITY;
ALTER TABLE soporte_mensaje   ENABLE ROW LEVEL SECURITY;

-- Permisos de la API (rol petcare_app). Solo si el rol existe: en una base local no hay nada que conceder.
-- Es lo mismo que concede db/security/02_supabase_app_role.sql sobre todas las tablas; se repite aquí para que la tabla
-- funcione desde el primer minuto aunque se olvide volver a ejecutar ese archivo.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON soporte_solicitud, soporte_mensaje TO petcare_app;
    GRANT USAGE, SELECT ON SEQUENCE soporte_solicitud_id_solicitud_seq, soporte_mensaje_id_mensaje_seq TO petcare_app;
  END IF;
END $$;

COMMIT;
