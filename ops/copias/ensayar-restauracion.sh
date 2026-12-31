#!/usr/bin/env bash
# Ensayo del propietario con UNA orden: restaura una copia real en un PostgreSQL temporal de este equipo, cuenta y borra todo.
# No toca Supabase. Mientras dura, los datos están sin cifrar en una carpeta temporal de tu equipo; al terminar se borran.
#   COPIA_CLAVE_PRIVADA_FILE  ruta de tu clave privada
# Uso: bash ensayar-restauracion.sh ARCHIVO.dump.age
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

[ $# -eq 1 ] || fallar "uso: bash ensayar-restauracion.sh ARCHIVO.dump.age"
[ "$(id -u)" -ne 0 ] || fallar "no lo ejecutes como root (sin sudo)."
exigir age psql pg_restore
binarios="$(ls -d /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1 | xargs -r dirname)"
[ -n "$binarios" ] || fallar "falta el servidor de PostgreSQL: bash instalar-herramientas.sh VERSION --con-servidor"
PATH="$binarios:$PATH"
clave_privada
comprobar_archivo "$1"
crear_temporal
trap 'pg_ctl -D "$TEMPORAL/bd" stop -m immediate >/dev/null 2>&1 || true; rm -rf -- "$TEMPORAL"' EXIT

contrasena="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"
printf '%s' "$contrasena" > "$TEMPORAL/pw"
initdb -D "$TEMPORAL/bd" -U ensayo --pwfile="$TEMPORAL/pw" --auth=scram-sha-256 -E UTF8 --locale=C.UTF-8 >"$TEMPORAL/initdb.log" 2>&1 \
  || fallar "no pude crear el PostgreSQL temporal."
puerto=''
for _ in 1 2 3 4 5; do
  p=$((20000 + RANDOM))
  if pg_ctl -D "$TEMPORAL/bd" -w -l "$TEMPORAL/servidor.log" \
       -o "-c listen_addresses=127.0.0.1 -c port=$p -c unix_socket_directories='$TEMPORAL'" start >/dev/null 2>&1; then puerto="$p"; break; fi
done
[ -n "$puerto" ] || fallar "no pude arrancar el PostgreSQL temporal."

usar_url "postgresql://ensayo:$contrasena@127.0.0.1:$puerto/postgres" "la base temporal"
consultar 'CREATE DATABASE restaurada' >/dev/null || fallar "no pude crear la base temporal."
COPIA_DESTINO_URL="postgresql://ensayo:$contrasena@127.0.0.1:$puerto/restaurada" bash "$DIR_COPIAS/restaurar-copia.sh" "$1" | grep -v 'falta:'
PGDATABASE=restaurada
decir "lo que hay en la copia:"
for t in usuario mascota cita tratamiento pago usuario_foto schema_migrations; do
  printf '[copias]   %-20s %s filas\n' "$t" "$(consultar "SELECT count(*) FROM public.$t")"
done
decir "última migración: $(consultar 'SELECT max(archivo) FROM public.schema_migrations')"
decir "tablas sin RLS (debe ser 0): $(consultar "SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity")"
decir "ENSAYO CORRECTO. Compara los números con lo que ves en la app y anota la fecha. La base temporal se borra ahora."
