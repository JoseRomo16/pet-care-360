-- Huella de una base: recuento y suma por tabla, y toda la estructura que importa. Solo lee y no muestra datos.
-- La usa comparar-bases.sh. Cada línea es «sección|objeto|valor».
\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
\pset pager off
-- PostgreSQL guarda «x IN ('a','b')» sobre VARCHAR y, al restaurarlo, reescribe dónde pone la conversión a text (misma regla,
-- otro texto). Se quita SOLO esa conversión en ambos lados; los valores permitidos se siguen comparando uno a uno.
\set conv_elemento '\\((''(?:[^'']|'''')*''::character varying)\\)::text'
\set conv_lista '\\((ARRAY\\[(?:''(?:[^'']|'''')*''::character varying(?:, )?)+\\])\\)::text\\[\\]'
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL row_security = off;           -- si el rol no puede ver todas las filas, error en vez de «0 filas»
SET LOCAL search_path = pg_catalog;
SET LOCAL timezone = 'UTC';
SET LOCAL datestyle = 'ISO, YMD';
SET LOCAL intervalstyle = 'postgres';
SET LOCAL bytea_output = 'hex';
SET LOCAL extra_float_digits = 1;

-- Contenido: md5 de cada fila completa, ordenados, y md5 del conjunto (detecta cambios, no es una firma).
SELECT format($q$SELECT 'filas|%1$s|' || count(*) || '|' || coalesce(md5(string_agg(h, '' ORDER BY h COLLATE "C")), '-')
                   FROM (SELECT md5(t::text) AS h FROM public.%1$I t) x$q$, relname)
  FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY relname COLLATE "C"
\gexec
SELECT format($q$SELECT 'secuencia|%1$s|' || last_value || '|' || is_called FROM public.%1$I$q$, relname)
  FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'S' ORDER BY relname COLLATE "C"
\gexec

SELECT 'columna|' || c.relname || '.' || a.attname || '|' || row_number() OVER (PARTITION BY c.oid ORDER BY a.attnum) || '|'
       || format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull || '|' || a.attidentity::text || a.attgenerated::text || '|'
       || coalesce(pg_get_expr(d.adbin, d.adrelid), '')
  FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
 WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','v','m') ORDER BY c.relname COLLATE "C", a.attnum;
SELECT 'indice|' || c.relname || '|' || i.indisvalid || '|' || regexp_replace(regexp_replace(pg_get_indexdef(i.indexrelid), :'conv_lista', '\1', 'g'), :'conv_elemento', '\1', 'g')
  FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
 WHERE c.relnamespace = 'public'::regnamespace ORDER BY c.relname COLLATE "C";
SELECT 'restriccion|' || conrelid::regclass || '.' || conname || '|' || convalidated || '|' 
       || regexp_replace(regexp_replace(pg_get_constraintdef(oid), :'conv_lista', '\1', 'g'), :'conv_elemento', '\1', 'g')
  FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND conrelid <> 0 AND contype <> 'n'
 ORDER BY conrelid::regclass::text COLLATE "C", conname COLLATE "C";
SELECT 'rls|' || relname || '|' || relrowsecurity || '|' || relforcerowsecurity
  FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY relname COLLATE "C";
SELECT 'politica|' || tablename || '.' || policyname || '|' || cmd || '|' || roles::text || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '')
  FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename COLLATE "C", policyname COLLATE "C";
SELECT 'disparador|' || tgrelid::regclass || '.' || tgname || '|' || pg_get_triggerdef(t.oid)
  FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
 WHERE c.relnamespace = 'public'::regnamespace AND NOT tgisinternal ORDER BY 1;
SELECT 'vista|' || c.relname || '|' || md5(pg_get_viewdef(c.oid))
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('v','m') ORDER BY 1;
-- Las funciones de extensiones (p. ej. pgcrypto, solo del seed) no van en la copia y no se comparan.
SELECT 'funcion|' || p.oid::regprocedure || '|' || md5(p.prosrc) || '|' || p.prosecdef
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e') ORDER BY 1;
SELECT 'tipo|' || t.typname || '|' || t.typtype::text || '|' || coalesce((SELECT string_agg(enumlabel, ',' ORDER BY enumsortorder) FROM pg_enum e WHERE e.enumtypid = t.oid), '')
  FROM pg_type t WHERE t.typnamespace = 'public'::regnamespace AND t.typtype IN ('e','d') ORDER BY 1;
COMMIT;
