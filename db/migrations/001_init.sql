-- PETCARE 360° — Esquema inicial (v0.1)
-- Fiel al MER y al diccionario de datos de la Entrega 2.
-- PostgreSQL 16. Tipos: INT→SERIAL/INTEGER, DATETIME→TIMESTAMPTZ, DECIMAL→NUMERIC.

BEGIN;

-- ─────────────────────────────────────────────────────────────
-- USUARIO  (Cliente o Administrador)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE usuario (
    id_usuario        SERIAL PRIMARY KEY,
    tipo_documento    VARCHAR(3)   NOT NULL CHECK (tipo_documento IN ('CC','CE','TI','PAS')),
    numero_documento  VARCHAR(20)  NOT NULL UNIQUE,
    nombres           VARCHAR(60)  NOT NULL,
    apellidos         VARCHAR(60)  NOT NULL,
    correo            VARCHAR(100) NOT NULL UNIQUE,
    telefono          VARCHAR(15)  NOT NULL,
    direccion         VARCHAR(150) NOT NULL,
    ciudad            VARCHAR(60)  NOT NULL,
    contrasena_hash   VARCHAR(255) NOT NULL,
    rol               VARCHAR(20)  NOT NULL DEFAULT 'Cliente'
                         CHECK (rol IN ('Cliente','Administrador')),
    autoriza_datos    BOOLEAN      NOT NULL,
    fecha_registro    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    estado            VARCHAR(10)  NOT NULL DEFAULT 'Activo'
                         CHECK (estado IN ('Activo','Inactivo')),
    -- Ley 1581 de 2012: la cuenta solo existe con consentimiento.
    CONSTRAINT usuario_consentimiento CHECK (autoriza_datos = TRUE)
);

-- ─────────────────────────────────────────────────────────────
-- EMPRESA  (prestador corporativo)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE empresa (
    id_empresa    SERIAL PRIMARY KEY,
    nit           VARCHAR(15)  NOT NULL UNIQUE,
    razon_social  VARCHAR(120) NOT NULL,
    telefono      VARCHAR(15)  NOT NULL,
    correo        VARCHAR(100) NOT NULL,
    direccion     VARCHAR(150),
    ciudad        VARCHAR(60)  NOT NULL,
    estado        VARCHAR(10)  NOT NULL DEFAULT 'Activa'
                     CHECK (estado IN ('Activa','Inactiva'))
);

-- ─────────────────────────────────────────────────────────────
-- PERSONAL  (profesional que atiende)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE personal (
    id_personal         SERIAL PRIMARY KEY,
    id_empresa          INTEGER REFERENCES empresa(id_empresa) ON DELETE SET NULL,
    numero_documento    VARCHAR(20)  NOT NULL UNIQUE,
    nombres             VARCHAR(60)  NOT NULL,
    apellidos           VARCHAR(60)  NOT NULL,
    cargo               VARCHAR(40)  NOT NULL
                           CHECK (cargo IN ('Médico veterinario','Auxiliar','Estilista','Entrenador','Cuidador')),
    tarjeta_profesional VARCHAR(20),
    telefono            VARCHAR(15)  NOT NULL,
    correo              VARCHAR(100) NOT NULL UNIQUE,
    zona_cobertura      VARCHAR(60),
    estado              VARCHAR(12)  NOT NULL DEFAULT 'Disponible'
                           CHECK (estado IN ('Disponible','Inactivo')),
    -- La tarjeta profesional es obligatoria para médicos veterinarios.
    CONSTRAINT personal_vet_tarjeta
        CHECK (cargo <> 'Médico veterinario' OR tarjeta_profesional IS NOT NULL)
);

-- ─────────────────────────────────────────────────────────────
-- MASCOTA
-- ─────────────────────────────────────────────────────────────
CREATE TABLE mascota (
    id_mascota          SERIAL PRIMARY KEY,
    id_usuario          INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    nombre              VARCHAR(40) NOT NULL,
    especie             VARCHAR(20) NOT NULL CHECK (especie IN ('Canino','Felino','Otro')),
    raza                VARCHAR(40),
    sexo                CHAR(1)     NOT NULL CHECK (sexo IN ('M','H')),
    fecha_nacimiento    DATE,
    peso_kg             NUMERIC(5,2) CHECK (peso_kg IS NULL OR peso_kg > 0),
    color               VARCHAR(30),
    esterilizado        BOOLEAN     NOT NULL DEFAULT FALSE,
    condiciones_medicas TEXT,
    fecha_registro      TIMESTAMPTZ NOT NULL DEFAULT now(),
    estado              VARCHAR(12) NOT NULL DEFAULT 'Activa'
                           CHECK (estado IN ('Activa','Inactiva','Fallecida'))
);
CREATE INDEX idx_mascota_usuario ON mascota(id_usuario);

-- ─────────────────────────────────────────────────────────────
-- PLAN
-- ─────────────────────────────────────────────────────────────
CREATE TABLE plan (
    id_plan       SERIAL PRIMARY KEY,
    nombre        VARCHAR(60)   NOT NULL UNIQUE,
    descripcion   TEXT          NOT NULL,
    precio        NUMERIC(12,2) NOT NULL CHECK (precio >= 0),
    vigencia_dias INTEGER       NOT NULL CHECK (vigencia_dias > 0),
    estado        VARCHAR(10)   NOT NULL DEFAULT 'Activo'
                     CHECK (estado IN ('Activo','Inactivo'))
);

-- ─────────────────────────────────────────────────────────────
-- SERVICIO
-- ─────────────────────────────────────────────────────────────
CREATE TABLE servicio (
    id_servicio          SERIAL PRIMARY KEY,
    nombre               VARCHAR(60)   NOT NULL UNIQUE,
    categoria            VARCHAR(30)   NOT NULL,
    descripcion          TEXT,
    duracion_min         INTEGER       NOT NULL CHECK (duracion_min > 0),
    precio_base          NUMERIC(12,2) NOT NULL CHECK (precio_base >= 0),
    requiere_veterinario BOOLEAN       NOT NULL DEFAULT FALSE,
    estado               VARCHAR(10)   NOT NULL DEFAULT 'Activo'
                            CHECK (estado IN ('Activo','Inactivo'))
);

-- ─────────────────────────────────────────────────────────────
-- PLAN_SERVICIO  (N:M)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE plan_servicio (
    id_plan           INTEGER NOT NULL REFERENCES plan(id_plan) ON DELETE CASCADE,
    id_servicio       INTEGER NOT NULL REFERENCES servicio(id_servicio) ON DELETE CASCADE,
    cantidad_incluida INTEGER NOT NULL CHECK (cantidad_incluida > 0),
    PRIMARY KEY (id_plan, id_servicio)
);

-- ─────────────────────────────────────────────────────────────
-- SUSCRIPCION
-- ─────────────────────────────────────────────────────────────
CREATE TABLE suscripcion (
    id_suscripcion SERIAL PRIMARY KEY,
    id_mascota     INTEGER NOT NULL REFERENCES mascota(id_mascota) ON DELETE CASCADE,
    id_plan        INTEGER NOT NULL REFERENCES plan(id_plan),
    fecha_inicio   DATE    NOT NULL,
    fecha_fin      DATE    NOT NULL,
    estado         VARCHAR(12) NOT NULL DEFAULT 'Activa'
                      CHECK (estado IN ('Activa','Vencida','Cancelada')),
    CONSTRAINT suscripcion_fechas CHECK (fecha_fin >= fecha_inicio)
);
CREATE INDEX idx_suscripcion_mascota ON suscripcion(id_mascota);

-- ─────────────────────────────────────────────────────────────
-- RUTA
-- ─────────────────────────────────────────────────────────────
CREATE TABLE ruta (
    id_ruta     SERIAL PRIMARY KEY,
    id_personal INTEGER NOT NULL REFERENCES personal(id_personal),
    fecha       DATE    NOT NULL,
    zona        VARCHAR(60) NOT NULL,
    estado      VARCHAR(12) NOT NULL DEFAULT 'Planificada'
                   CHECK (estado IN ('Planificada','En curso','Finalizada'))
);

-- ─────────────────────────────────────────────────────────────
-- CITA
-- ─────────────────────────────────────────────────────────────
CREATE TABLE cita (
    id_cita            SERIAL PRIMARY KEY,
    id_mascota         INTEGER NOT NULL REFERENCES mascota(id_mascota) ON DELETE CASCADE,
    id_servicio        INTEGER NOT NULL REFERENCES servicio(id_servicio),
    id_personal        INTEGER NOT NULL REFERENCES personal(id_personal),
    id_suscripcion     INTEGER REFERENCES suscripcion(id_suscripcion) ON DELETE SET NULL,
    id_ruta            INTEGER REFERENCES ruta(id_ruta) ON DELETE SET NULL,
    fecha              DATE NOT NULL,
    hora_inicio        TIME NOT NULL,
    hora_fin           TIME NOT NULL,
    direccion_atencion VARCHAR(150) NOT NULL,
    orden_en_ruta      INTEGER,
    estado             VARCHAR(12) NOT NULL DEFAULT 'Programada'
                          CHECK (estado IN ('Programada','Confirmada','Realizada','Cancelada','No atendida')),
    observaciones      VARCHAR(255),
    fecha_creacion     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT cita_horas CHECK (hora_fin > hora_inicio)
);
CREATE INDEX idx_cita_mascota  ON cita(id_mascota);
CREATE INDEX idx_cita_personal ON cita(id_personal, fecha);

-- ─────────────────────────────────────────────────────────────
-- TRATAMIENTO
-- ─────────────────────────────────────────────────────────────
CREATE TABLE tratamiento (
    id_tratamiento   SERIAL PRIMARY KEY,
    id_cita          INTEGER NOT NULL REFERENCES cita(id_cita) ON DELETE CASCADE,
    tipo_tratamiento VARCHAR(40) NOT NULL,
    descripcion      TEXT        NOT NULL,
    medicamentos     VARCHAR(255),
    dosis            VARCHAR(100),
    recomendaciones  TEXT,
    proximo_control  DATE,
    fecha_registro   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tratamiento_cita ON tratamiento(id_cita);

-- ─────────────────────────────────────────────────────────────
-- PAGO  (cubre una suscripción XOR una cita particular)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE pago (
    id_pago             SERIAL PRIMARY KEY,
    id_suscripcion      INTEGER REFERENCES suscripcion(id_suscripcion) ON DELETE SET NULL,
    id_cita             INTEGER REFERENCES cita(id_cita) ON DELETE SET NULL,
    valor               NUMERIC(12,2) NOT NULL CHECK (valor >= 0),
    medio_pago          VARCHAR(20)   NOT NULL CHECK (medio_pago IN ('Tarjeta','PSE','Efectivo','Otro')),
    estado              VARCHAR(12)   NOT NULL DEFAULT 'Pendiente'
                           CHECK (estado IN ('Aprobado','Rechazado','Pendiente','Reembolsado')),
    referencia_pasarela VARCHAR(50),
    fecha_pago          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    -- Exactamente una de las dos FKs debe estar presente.
    CONSTRAINT pago_objeto_unico
        CHECK ((id_suscripcion IS NOT NULL) <> (id_cita IS NOT NULL))
);

-- ─────────────────────────────────────────────────────────────
-- CALIFICACION  (1:1 con CITA)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE calificacion (
    id_calificacion SERIAL PRIMARY KEY,
    id_cita         INTEGER NOT NULL UNIQUE REFERENCES cita(id_cita) ON DELETE CASCADE,
    id_usuario      INTEGER NOT NULL REFERENCES usuario(id_usuario),
    puntaje         INTEGER NOT NULL CHECK (puntaje BETWEEN 1 AND 5),
    comentario      TEXT,
    fecha           TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;
