#!/usr/bin/env bash
# Compara dos bases tabla por tabla: filas, suma del contenido, secuencias, columnas, índices, restricciones, RLS y migraciones.
# Solo lee. Muestra nombres, recuentos y sumas; nunca datos. Termina en 0 si son iguales y en 1 si no.
#   COMPARAR_A_URL, COMPARAR_B_URL   las dos bases
#   COMPARAR_A_CA, COMPARAR_B_CA     certificado de cada una, si es remota
# Uso: bash comparar-bases.sh
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

exigir psql diff awk
crear_temporal
huella() {
  usar_url "$1" "$2"
  psql -X -q -f "$DIR_COPIAS/huella.sql" >"$TEMPORAL/$3" 2>"$TEMPORAL/$3.err" || { mostrar_error "$TEMPORAL/$3.err"; fallar "no pude leer la base $3."; }
  grep -q '^filas|' "$TEMPORAL/$3" || fallar "la base $3 no tiene tablas."
}
( export PGSSLROOTCERT="${COMPARAR_A_CA:-}"; huella "${COMPARAR_A_URL:-}" COMPARAR_A_URL A )
( export PGSSLROOTCERT="${COMPARAR_B_CA:-}"; huella "${COMPARAR_B_URL:-}" COMPARAR_B_URL B )

if diff "$TEMPORAL/A" "$TEMPORAL/B" >"$TEMPORAL/diferencias"; then
  decir "las dos bases son iguales:"
  awk -F'|' '{ n[$1]++ } $1 == "filas" { f += $3 }
    END { printf "[copias]   %d tablas con %d filas, %d secuencias, %d columnas, %d índices, %d restricciones, %d tablas con RLS revisado\n",
      n["filas"], f, n["secuencia"], n["columna"], n["indice"], n["restriccion"], n["rls"] }' "$TEMPORAL/A"
  awk -F'|' '$1 == "filas" { printf "[copias]   %-28s %s filas\n", $2, $3 }' "$TEMPORAL/A"
else
  grep '^[<>]' "$TEMPORAL/diferencias" | cut -c1-200 | head -n 40 >&2
  fallar "las bases NO son iguales («<» es A, «>» es B)."
fi
