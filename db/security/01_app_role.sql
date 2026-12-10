-- Rol de aplicación con privilegios mínimos (principio de menor privilegio).
-- La API NUNCA debe conectarse como superusuario ni como el dueño del esquema.
-- Este rol solo puede leer/escribir datos; no puede alterar el esquema (DDL),
-- crear tablas, ni acceder a otras bases.
--
-- Uso (ajuste la contraseña y póngala en DATABASE_URL de producción):
--   psql -d petcare360 -v app_pwd="'UNA_CLAVE_FUERTE'" -f db/security/01_app_role.sql
--   DATABASE_URL=postgres://petcare_app:UNA_CLAVE_FUERTE@HOST:5432/petcare360

\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    CREATE ROLE petcare_app LOGIN PASSWORD 'CAMBIAR_EN_DESPLIEGUE';
  END IF;
END$$;

-- Conexión y uso del esquema, sin permiso para crear objetos.
GRANT CONNECT ON DATABASE petcare360 TO petcare_app;
GRANT USAGE ON SCHEMA public TO petcare_app;
REVOKE CREATE ON SCHEMA public FROM petcare_app;

-- Operaciones de datos sobre las tablas existentes.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO petcare_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO petcare_app;

-- Mismos permisos para tablas/secuencias creadas por futuras migraciones.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO petcare_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO petcare_app;

-- Nota: ejecutar migraciones (db:migrate) requiere DDL, así que se corren con el
-- rol dueño/administrador, no con petcare_app. En ejecución normal la API usa
-- petcare_app, que no puede alterar el esquema aunque la app fuese comprometida.
