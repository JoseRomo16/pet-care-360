#!/usr/bin/env bash
# Ensayo completo en este equipo con datos FICTICIOS: copia → cifrado → restauración → comparación → API, y los fallos esperados.
# Crea una clave de usar y tirar. Se niega a correr contra un servidor remoto.
#   ENSAYO_ORIGEN_URL  base local ya migrada y sembrada (npm run db:migrate && npm run db:seed). Se le agregan filas ficticias.
#   ENSAYO_DESTINO     nombre de la base que se crea para restaurar. No debe existir. Se conserva para que la mires.
#   ENSAYO_COPIA_URL   opcional: la misma base con el rol petcare_backup, para probar también el rol
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

exigir age age-keygen psql pg_dump pg_restore node
origen="${ENSAYO_ORIGEN_URL:-}"; destino="${ENSAYO_DESTINO:-}"
[[ "$destino" =~ ^[a-z][a-z0-9_]{2,50}$ ]] || fallar "ENSAYO_DESTINO debe ser un nombre de base en minúsculas."
usar_url "$origen" ENSAYO_ORIGEN_URL
case "$PGHOST" in localhost|127.0.0.1) ;; *) fallar "el ensayo solo corre contra una base de este equipo." ;; esac
crear_temporal
sql() { psql -X -q -At -v ON_ERROR_STOP=1 "$@"; }
correr() { bash "$DIR_COPIAS/$1" "${@:2}"; }
destino_url="${origen%/*}/$destino"

bien=0
debe_fallar() { # debe_fallar "qué se prueba" "texto esperado" orden…
  local que="$1" texto="$2"; shift 2
  if "$@" >"$TEMPORAL/salida" 2>&1; then cat "$TEMPORAL/salida"; fallar "$que: debía fallar y terminó bien."; fi
  grep -q -- "$texto" "$TEMPORAL/salida" || { cat "$TEMPORAL/salida"; fallar "$que: falló, pero no por lo esperado."; }
  bien=$((bien + 1)); printf '[ensayo] %s → se niega: %s\n' "$que" "$(grep -m1 ERROR "$TEMPORAL/salida" | sed 's/.*ERROR: //')"
}

[ "$(sql -c "SELECT count(*) FROM pg_database WHERE datname = '$destino'")" = 0 ] || fallar "la base $destino ya existe. Bórrala tú o elige otro nombre."
sql -f "$DIR_COPIAS/datos-ensayo.sql" >/dev/null
sql -c "CREATE DATABASE \"$destino\"" >/dev/null

age-keygen -o "$TEMPORAL/clave" 2>/dev/null; age-keygen -o "$TEMPORAL/otra" 2>/dev/null
publica="$(age-keygen -y "$TEMPORAL/clave")"
export COPIA_CLAVE_PRIVADA_FILE="$TEMPORAL/clave"

COPIA_DATABASE_URL="${ENSAYO_COPIA_URL:-$origen}" COPIA_CLAVE_PUBLICA="$publica" correr crear-copia.sh "$TEMPORAL/copias"
copia="$(ls "$TEMPORAL"/copias/*.dump.age)"
correr verificar-copia.sh "$copia"

debe_fallar 'clave equivocada' 'esta clave privada no abre' env COPIA_CLAVE_PRIVADA_FILE="$TEMPORAL/otra" bash "$DIR_COPIAS/verificar-copia.sh" "$copia"
head -c "$(($(wc -c < "$copia") - 100))" "$copia" > "$TEMPORAL/cortada.dump.age"
debe_fallar 'archivo truncado, sin suma al lado' 'incompleto o dañado' env COPIA_DESTINO_URL="$destino_url" bash "$DIR_COPIAS/restaurar-copia.sh" "$TEMPORAL/cortada.dump.age"
cp "$copia.sha256" "$TEMPORAL/cortada.dump.age.sha256"
debe_fallar 'archivo truncado, con suma' 'suma de verificación no coincide' bash "$DIR_COPIAS/verificar-copia.sh" "$TEMPORAL/cortada.dump.age"
debe_fallar 'destino con datos' 'NO está vacía' env COPIA_DESTINO_URL="$origen" bash "$DIR_COPIAS/restaurar-copia.sh" "$copia"
debe_fallar 'URL inválida' 'no tiene la forma' env COPIA_DATABASE_URL='esto-no-es-una-url' COPIA_CLAVE_PUBLICA="$publica" bash "$DIR_COPIAS/crear-copia.sh" "$TEMPORAL/no"
debe_fallar 'base que no existe' 'no pude conectarme' env COPIA_DATABASE_URL="${origen%/*}/no_existe_esta_base" COPIA_CLAVE_PUBLICA="$publica" bash "$DIR_COPIAS/crear-copia.sh" "$TEMPORAL/no"
debe_fallar 'base vacía' 'ninguna tabla' env COPIA_DATABASE_URL="$destino_url" COPIA_CLAVE_PUBLICA="$publica" bash "$DIR_COPIAS/crear-copia.sh" "$TEMPORAL/no"
debe_fallar 'copia demasiado pequeña' 'menos del mínimo' env COPIA_MIN_BYTES=999999999 COPIA_DATABASE_URL="$origen" COPIA_CLAVE_PUBLICA="$publica" bash "$DIR_COPIAS/crear-copia.sh" "$TEMPORAL/no"
[ -z "$(ls -A "$TEMPORAL/no" 2>/dev/null)" ] || fallar "un intento fallido dejó archivos."

COPIA_DESTINO_URL="$destino_url" correr restaurar-copia.sh "$copia"
COMPARAR_A_URL="$origen" COMPARAR_B_URL="$destino_url" correr comparar-bases.sh
# La comparación también tiene que saber decir que NO: un solo byte distinto en la foto, y se deshace.
PGDATABASE="$destino" sql -c "UPDATE usuario_foto SET datos = set_byte(datos, 0, 1) WHERE id_usuario = 3"
debe_fallar 'comparar con un byte cambiado' 'filas|usuario_foto' env COMPARAR_A_URL="$origen" COMPARAR_B_URL="$destino_url" bash "$DIR_COPIAS/comparar-bases.sh"
PGDATABASE="$destino" sql -c "UPDATE usuario_foto SET datos = set_byte(datos, 0, 255) WHERE id_usuario = 3"
DATABASE_URL="$destino_url" node "$DIR_COPIAS/comprobar-api.mjs"
printf '[ensayo] TODO BIEN: copia restaurada igual en «%s», API funcionando y %d fallos provocados detectados.\n' "$destino" "$bien"
