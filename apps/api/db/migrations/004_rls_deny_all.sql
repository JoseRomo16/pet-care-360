-- RLS "deny-all" en todas las tablas del esquema public.
--
-- Por qué: en Supabase el esquema public queda expuesto por la API REST automática
-- (PostgREST) a los roles `anon` y `authenticated`. Esta app NO usa esa API: todo
-- acceso pasa por el backend Express. Con RLS activo y sin políticas, ningún rol sin
-- BYPASSRLS ve ni modifica filas. La API se conecta como `petcare_app` (BYPASSRLS,
-- ver db/security/02_supabase_app_role.sql) y las migraciones como el dueño de las
-- tablas, al que RLS no aplica (no se usa FORCE ROW LEVEL SECURITY).
--
-- En PostgreSQL local (desarrollo y pruebas) la app se conecta como dueño de las
-- tablas, así que este cambio no altera su comportamiento.
--
-- Regla para migraciones futuras: toda tabla nueva debe incluir
--   ALTER TABLE <tabla> ENABLE ROW LEVEL SECURITY;
-- (lo verifica tests/security.test.js).

BEGIN;

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  -- Solo en Supabase (existen los roles de PostgREST): retira además sus privilegios
  -- sobre public, presentes y futuros. Defensa en profundidad sobre RLS.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
  END IF;
END$$;

COMMIT;
