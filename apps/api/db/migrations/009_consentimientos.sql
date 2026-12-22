-- Consentimientos versionados y auditables (spec: specs/features/09-legal-consentimientos.md).
-- Ley 1581 de 2012 y Decreto 1377 de 2013: la autorización debe poder probarse (quién, qué, cuándo).
-- No destructiva e idempotente: solo crea una tabla y copia, una vez, la autorización que ya existía.
-- Es un registro de eventos (solo se agregan filas): el estado actual de cada tipo es su fila más reciente.
-- No guarda IP ni agente de usuario: la prueba es la cuenta autenticada + la versión + la fecha.

BEGIN;

CREATE TABLE IF NOT EXISTS consentimiento (
    id_consentimiento BIGSERIAL PRIMARY KEY,
    id_usuario        INTEGER     NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    tipo              VARCHAR(20) NOT NULL CHECK (tipo IN ('terminos','datos_personales','datos_mascota')),
    version           VARCHAR(20) NOT NULL,
    aceptado          BOOLEAN     NOT NULL,           -- TRUE = otorgó · FALSE = retiró
    origen            VARCHAR(20) NOT NULL DEFAULT 'perfil'
                      CHECK (origen IN ('registro','google','reaceptacion','mascota','perfil','previo')),
    fecha             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_consentimiento_usuario ON consentimiento (id_usuario, tipo, id_consentimiento DESC);

-- Quienes ya autorizaron el tratamiento antes de existir el registro quedan documentados con la
-- versión «previa»; como no es la vigente, se les pedirá aceptar la actual en el próximo ingreso.
INSERT INTO consentimiento (id_usuario, tipo, version, aceptado, origen, fecha)
SELECT u.id_usuario, 'datos_personales', 'previa', TRUE, 'previo', u.fecha_registro
  FROM usuario u
 WHERE u.autoriza_datos
   AND NOT EXISTS (SELECT 1 FROM consentimiento c WHERE c.id_usuario = u.id_usuario);

ALTER TABLE consentimiento ENABLE ROW LEVEL SECURITY;

COMMIT;
