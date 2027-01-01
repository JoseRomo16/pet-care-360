-- Rol de aplicación para Supabase (mínimo privilegio + BYPASSRLS).
--
-- Ejecutar UNA vez en Supabase → SQL Editor (como `postgres`), DESPUÉS de aplicar las
-- migraciones. Es idempotente: puede re-ejecutarse tras nuevas migraciones.
--
-- La contraseña NO va en este archivo (el repositorio es público). Asígnala aparte,
-- en el mismo SQL Editor:
--   ALTER ROLE petcare_app WITH PASSWORD '<clave generada con: openssl rand -hex 32>';
--
-- La API se conecta por el pooler de transacciones con el usuario
--   petcare_app.<project_ref>   (formato de usuario que exige Supavisor)
--
-- Variante para PostgreSQL propio (no Supabase): db/security/01_app_role.sql.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    CREATE ROLE petcare_app LOGIN NOINHERIT BYPASSRLS;
  ELSE
    ALTER ROLE petcare_app LOGIN NOINHERIT BYPASSRLS;
  END IF;
END$$;

-- Sin DDL: puede usar el esquema pero no crear objetos.
GRANT USAGE ON SCHEMA public TO petcare_app;
REVOKE CREATE ON SCHEMA public FROM petcare_app;

-- Solo operaciones de datos sobre las tablas de la app.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO petcare_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO petcare_app;

-- El registro de migraciones (lo crea scripts/migrate.js) es solo lectura para la app.
DO $$
BEGIN
  IF to_regclass('public.schema_migrations') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE ON public.schema_migrations FROM petcare_app;
  END IF;
END$$;

-- Tablas y secuencias que creen futuras migraciones (ejecutadas como postgres).
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO petcare_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO petcare_app;

-- Fórmulas (migración 023): no se borran. El GRANT de arriba devuelve DELETE cada vez que se ejecuta este archivo, así que se
-- quita aquí. `personal_firma` sí lo conserva: el veterinario puede quitar su firma.
DO $$
DECLARE tabla TEXT;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['formula', 'formula_item', 'formula_etapa', 'formula_consecutivo', 'examen_solicitado', 'formula_acceso'] LOOP
    IF to_regclass('public.' || tabla) IS NOT NULL THEN
      EXECUTE format('REVOKE DELETE ON public.%I FROM petcare_app', tabla);
    END IF;
  END LOOP;
END$$;

-- ─────────────────────────────────────────────────────────────
-- Rol de keep-alive (GitHub Action .github/workflows/supabase-keepalive.yml).
-- Solo puede conectarse y ejecutar `SELECT 1`: sin privilegios sobre ninguna tabla,
-- y RLS deny-all como respaldo. Si su credencial se filtra, no expone datos.
-- Contraseña aparte: ALTER ROLE petcare_keepalive WITH PASSWORD '<openssl rand -hex 32>';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_keepalive') THEN
    CREATE ROLE petcare_keepalive LOGIN NOINHERIT NOBYPASSRLS CONNECTION LIMIT 2;
  END IF;
END$$;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM petcare_keepalive;

-- Comprobación (resultado que muestra el SQL Editor): petcare_app con rolbypassrls = true,
-- petcare_keepalive con rolbypassrls = false; ninguno superusuario.
SELECT rolname, rolcanlogin, rolbypassrls, rolsuper
  FROM pg_roles WHERE rolname IN ('petcare_app', 'petcare_keepalive') ORDER BY 1;
