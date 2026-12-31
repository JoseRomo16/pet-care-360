-- Rol de SOLO LECTURA para las copias de seguridad (petcare_backup). Lo usa ops/copias/crear-copia.sh.
--
-- Ejecutar en Supabase → SQL Editor (como `postgres`), DESPUÉS de 02_supabase_app_role.sql. Es idempotente:
-- vuelve a ejecutarlo tras restaurar una copia. Las tablas de migraciones futuras quedan cubiertas al final.
--
-- La contraseña NO va en este archivo (el repositorio es público). Asígnala aparte, en el mismo SQL Editor:
--   ALTER ROLE petcare_backup WITH PASSWORD '<clave generada con: openssl rand -hex 32>';
-- Se conecta por el pooler de SESIÓN (puerto 5432) con el usuario petcare_backup.<project_ref>.
--
-- Por qué BYPASSRLS: todas las tablas tienen RLS sin políticas, y pg_dump se niega a copiar una tabla de la que no
-- puede ver todas las filas («query would be affected by row-level security policy»). BYPASSRLS solo salta el filtro de
-- filas: no da permiso de lectura ni de escritura; eso lo deciden los GRANT de abajo.
-- En Supabase `postgres` no es superusuario; puede dar BYPASSRLS porque él lo tiene (así se creó petcare_app).
-- Si lo rechazara, por cada tabla: CREATE POLICY copia_lectura ON <tabla> FOR SELECT TO petcare_backup USING (true);
-- y habría que añadir --enable-row-security a pg_dump.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_backup') THEN
    CREATE ROLE petcare_backup LOGIN NOINHERIT NOCREATEDB NOCREATEROLE BYPASSRLS CONNECTION LIMIT 3;
  ELSE
    ALTER ROLE petcare_backup LOGIN NOINHERIT NOCREATEDB NOCREATEROLE BYPASSRLS CONNECTION LIMIT 3;
  END IF;
END$$;

-- Segundo seguro: sus transacciones nacen de solo lectura (el primero es que no tiene ningún GRANT de escritura).
ALTER ROLE petcare_backup SET default_transaction_read_only = on;

-- Empieza de cero y concede solo lectura: tablas y también secuencias (pg_dump guarda por qué número van).
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM petcare_backup;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM petcare_backup;
REVOKE ALL ON SCHEMA public FROM petcare_backup;
GRANT USAGE  ON SCHEMA public TO petcare_backup;
GRANT SELECT ON ALL TABLES    IN SCHEMA public TO petcare_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO petcare_backup;

-- Lo que creen futuras migraciones, si las ejecuta este mismo usuario (`postgres`). Si alguna tabla quedara sin
-- permiso, la copia falla con aviso: nunca se guarda una copia a la que le falte una tabla.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES    TO petcare_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO petcare_backup;

-- Comprobación: salta_rls = true; superusuario y crea_objetos = false; sin_lectura y con_escritura = 0.
SELECT r.rolbypassrls AS salta_rls, r.rolsuper AS superusuario,
       has_schema_privilege(r.oid, 'public', 'CREATE') AS crea_objetos,
       count(*) FILTER (WHERE NOT has_table_privilege(r.oid, c.oid, 'SELECT')) AS sin_lectura,
       count(*) FILTER (WHERE has_table_privilege(r.oid, c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE')) AS con_escritura
  FROM pg_roles r
  JOIN pg_class c ON c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
 WHERE r.rolname = 'petcare_backup'
 GROUP BY r.oid, r.rolbypassrls, r.rolsuper;
