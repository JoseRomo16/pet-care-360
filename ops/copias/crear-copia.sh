#!/usr/bin/env bash
# Crea una copia cifrada del esquema public. Quien la crea NO puede abrirla: solo tiene la clave pública.
#   COPIA_DATABASE_URL   conexión con el rol petcare_backup (pooler de sesión, puerto 5432)
#   COPIA_CLAVE_PUBLICA  una o varias claves públicas de age (age1…), separadas por espacios
#   PGSSLROOTCERT        certificado de Supabase (obligatorio si el servidor es remoto)
#   COPIA_MIN_BYTES      opcional: tamaño mínimo aceptado (20000)
# Uso: bash crear-copia.sh CARPETA_DESTINO
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

[ $# -eq 1 ] || fallar "uso: bash crear-copia.sh CARPETA_DESTINO"
exigir pg_dump pg_restore psql age awk sha256sum
minimo="${COPIA_MIN_BYTES:-20000}"
[[ "$minimo" =~ ^[0-9]+$ ]] || fallar "COPIA_MIN_BYTES debe ser un número."

destinatarios=()
for clave in ${COPIA_CLAVE_PUBLICA:-}; do
  [[ "$clave" != AGE-SECRET-KEY-* ]] || fallar "COPIA_CLAVE_PUBLICA contiene la clave PRIVADA. Quítala de ahí ya, crea un par nuevo y usa la que empieza por age1."
  [[ "$clave" =~ ^age1[a-z0-9]{58}$ ]] || fallar "COPIA_CLAVE_PUBLICA no parece una clave pública de age (empieza por age1)."
  destinatarios+=(--recipient "$clave")
done
[ ${#destinatarios[@]} -gt 0 ] || fallar "falta COPIA_CLAVE_PUBLICA."

usar_url "${COPIA_DATABASE_URL:-}" COPIA_DATABASE_URL
unset COPIA_DATABASE_URL
crear_temporal
comprobar_version pg_dump
esperadas="$(consultar "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'")" \
  || fallar "no pude contar las tablas."

mkdir -p -- "$1"
final="$1/petcare-$(date -u +%Y-%m-%dT%H%M%SZ).dump.age"
[ ! -e "$final" ] || fallar "ya existe una copia con ese nombre."
PARCIAL="$final.parcial"

# pg_dump → (a) lectura completa de prueba, en memoria  → (b) age → disco. Lo único que se escribe ya va cifrado.
# Un FIFO no guarda nada: es solo un tubo con nombre.
mkfifo "$TEMPORAL/tubo"
contar_filas <"$TEMPORAL/tubo" >"$TEMPORAL/recuento" 2>"$TEMPORAL/leer.err" &
lector=$!
set +e
pg_dump --schema=public --format=custom --no-owner --lock-wait-timeout=60000 2>"$TEMPORAL/dump.err" \
  | tee "$TEMPORAL/tubo" \
  | age --encrypt "${destinatarios[@]}" --output "$PARCIAL" 2>"$TEMPORAL/age.err"
estados=("${PIPESTATUS[@]}")
wait "$lector"; leida=$?
set -e
[ "${estados[2]}" -eq 0 ] || fallar "no se pudo cifrar o guardar (¿clave pública mal copiada o disco lleno?). No se guardó ninguna copia."
if [ "${estados[0]}" -ne 0 ]; then mostrar_error "$TEMPORAL/dump.err"; fallar "pg_dump no terminó bien. No se guardó ninguna copia."; fi
[ "${estados[1]}" -eq 0 ] || fallar "se interrumpió el paso de datos. No se guardó ninguna copia."
[ "$leida" -eq 0 ] || fallar "la copia no se puede leer de principio a fin. No se guardó."
revisar_recuento "$TEMPORAL/recuento" "$esperadas"
bytes="$(wc -c < "$PARCIAL" | tr -d ' ')"
[ "$bytes" -ge "$minimo" ] || fallar "la copia pesa $bytes bytes, menos del mínimo ($minimo). No se guardó."
comprobar_archivo "$PARCIAL"

printf '%s  %s\n' "$(sha256sum < "$PARCIAL" | cut -d' ' -f1)" "$(basename "$final")" > "$final.sha256"
mv -- "$PARCIAL" "$final"
PARCIAL=''
decir "copia cifrada creada: $(basename "$final") ($bytes bytes, $TABLAS tablas)."
