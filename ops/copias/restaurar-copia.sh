#!/usr/bin/env bash
# Restaura una copia en una base VACÍA. Si la base tiene alguna tabla, se niega. O entra todo o no entra nada.
#   COPIA_CLAVE_PRIVADA_FILE  ruta de tu clave privada
#   COPIA_DESTINO_URL         base de destino (vacía)
#   PGSSLROOTCERT             certificado, si el destino es remoto
# Uso: bash restaurar-copia.sh ARCHIVO.dump.age
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

[ $# -eq 1 ] || fallar "uso: bash restaurar-copia.sh ARCHIVO.dump.age"
exigir pg_restore psql age awk sha256sum
clave_privada
usar_url "${COPIA_DESTINO_URL:-}" COPIA_DESTINO_URL
unset COPIA_DESTINO_URL
comprobar_archivo "$1"
crear_temporal
comprobar_version pg_restore

ocupada="$(consultar "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','S','f')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')")" \
  || fallar "no pude revisar la base de destino."
[ "$ocupada" -eq 0 ] || fallar "la base de destino NO está vacía ($ocupada tablas, vistas o secuencias). No se tocó nada. Usa una base nueva."

leer_entera "$1"   # antes de tocar la base: que la copia esté completa
decir "la copia está completa ($TABLAS tablas, $FILAS filas). Restaurando…"

# Lista de contenido sin el propio esquema public (ya existe) ni sus permisos. Solo nombres de objetos, ningún dato.
set +e
age --decrypt --identity "$CLAVE" "$1" 2>/dev/null | { r=0; pg_restore --list || r=$?; cat >/dev/null; exit "$r"; } >"$TEMPORAL/todo" 2>"$TEMPORAL/lista.err"
estados=("${PIPESTATUS[@]}")
set -e
[ "${estados[*]}" = '0 0' ] || fallar "no pude leer la lista de la copia."
grep -Ev '^[0-9]+; [0-9]+ [0-9]+ (SCHEMA - public |(ACL|COMMENT) - SCHEMA public )' "$TEMPORAL/todo" >"$TEMPORAL/lista"

set +e
age --decrypt --identity "$CLAVE" "$1" 2>"$TEMPORAL/age.err" \
  | { r=0; pg_restore --dbname="$PGDATABASE" --use-list="$TEMPORAL/lista" --no-owner --no-privileges \
        --single-transaction --exit-on-error 2>"$TEMPORAL/restaurar.err" || r=$?; cat >/dev/null; exit "$r"; }
estados=("${PIPESTATUS[@]}")
set -e
if [ "${estados[1]}" -ne 0 ]; then mostrar_error "$TEMPORAL/restaurar.err"; fallar "PostgreSQL rechazó la restauración. La base quedó vacía, como estaba."; fi
[ "${estados[0]}" -eq 0 ] || fallar "falló el descifrado durante la restauración. No uses esa base."

# En Supabase las tablas nuevas pueden nacer con permisos para la API pública: se retiran otra vez, igual que la migración 004.
consultar "DO \$\$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
  END IF; END \$\$; ANALYZE" >/dev/null || fallar "se restauró, pero no pude retirar los permisos de la API pública. Ejecuta de nuevo db/migrations/004_rls_deny_all.sql."

decir "restauración terminada: $TABLAS tablas, $FILAS filas."
decir "falta: 02_supabase_app_role.sql, 03_supabase_backup_role.sql y claves nuevas para los roles (no van en la copia)."
