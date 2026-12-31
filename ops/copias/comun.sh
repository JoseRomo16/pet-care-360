# Funciones compartidas por los scripts de copias. No se ejecuta solo: lo cargan los demás con `source`.
# Reglas: ninguna función imprime datos, direcciones ni contraseñas, y nada sin cifrar toca el disco.
set -Eeuo pipefail
umask 077            # los archivos que se creen solo los lee quien ejecuta el script
export LC_ALL=C

# Lo que haya en el entorno no debe cambiar a qué base se conecta el script.
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGPASSWORD PGSERVICE PGSERVICEFILE PGPASSFILE PGOPTIONS PGSSLMODE

DIR_COPIAS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

decir() { printf '[copias] %s\n' "$*"; }
fallar() { printf '[copias] ERROR: %s\n' "$*" >&2; exit 1; }

exigir() {
  local h
  for h in "$@"; do command -v "$h" >/dev/null 2>&1 || fallar "falta el programa «$h». Mira la guía: docs/conocimiento/tecnico/copias-guia-propietario.md"; done
}

# Carpeta temporal que se borra siempre al salir, también si se interrumpe. Solo guarda recuentos, listas y mensajes.
crear_temporal() {
  TEMPORAL="$(mktemp -d "${TMPDIR:-/tmp}/petcare-copias.XXXXXX")"
  PARCIAL=''
  trap 'rm -rf -- "$TEMPORAL"; [ -z "$PARCIAL" ] || rm -f -- "$PARCIAL"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM HUP
}

decodificar() { # %40 → @ (las contraseñas de una URL van así)
  local s="${1//\\/\\\\}"
  printf '%b' "${s//%/\\x}"
}

# Pasa una URL de Postgres a variables PG*: así la contraseña no aparece en la lista de procesos.
usar_url() {
  local url="$1" nombre="$2"
  [ -n "$url" ] || fallar "falta $nombre."
  local patron='^postgres(ql)?://([^:/@?#[:space:]]+)(:([^/@?#[:space:]]*))?@([^:/@?#[:space:]]+)(:([0-9]+))?/([^/?#[:space:]]+)(\?[^[:space:]]*)?$'
  [[ "$url" =~ $patron ]] || fallar "$nombre no tiene la forma postgresql://usuario:clave@servidor:puerto/base (los símbolos de la clave van codificados)."
  export PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE PGSSLMODE PGCONNECT_TIMEOUT=20 PGAPPNAME=petcare-copias
  PGUSER="$(decodificar "${BASH_REMATCH[2]}")"
  PGPASSWORD="$(decodificar "${BASH_REMATCH[4]}")"
  PGHOST="${BASH_REMATCH[5]}"
  PGPORT="${BASH_REMATCH[7]:-5432}"
  PGDATABASE="$(decodificar "${BASH_REMATCH[8]}")"
  [ "$PGPORT" != 6543 ] || fallar "$nombre usa el puerto 6543 (pooler de transacciones), que no sirve para copias. Usa el «Session pooler», puerto 5432."
  case "$PGHOST" in
    localhost|127.0.0.1) PGSSLMODE=prefer ;;
    *) PGSSLMODE=verify-full   # fuera de este equipo, siempre cifrado y comprobando la identidad del servidor
       if [ -z "${PGSSLROOTCERT:-}" ] || [ ! -s "$PGSSLROOTCERT" ]; then
         fallar "para un servidor remoto falta PGSSLROOTCERT con la ruta del certificado de Supabase."
       fi ;;
  esac
}

# Muestra el error de un programa sin la dirección ni el usuario, y sin las líneas que pueden citar una fila.
mostrar_error() {
  local linea
  while IFS= read -r linea || [ -n "$linea" ]; do
    case "$linea" in *CONTEXT:*|*DETAIL:*|*"Command was:"*) continue ;; esac
    [ -z "${PGPASSWORD:-}" ] || linea="${linea//"$PGPASSWORD"/***}"
    [ -z "${PGHOST:-}" ] || linea="${linea//"$PGHOST"/<servidor>}"
    [ -z "${PGUSER:-}" ] || linea="${linea//"$PGUSER"/<usuario>}"
    printf '[copias]   %s\n' "$linea"
  done < <(head -n 8 "$1" | sed -E 's/\(?([0-9]{1,3}\.){3}[0-9]{1,3}\)?/<ip>/g') >&2
}

consultar() { # una consulta que devuelve un solo valor
  psql -X -q -At -v ON_ERROR_STOP=1 -c "$1" 2>"$TEMPORAL/psql.err" || { mostrar_error "$TEMPORAL/psql.err"; return 1; }
}

# pg_dump y pg_restore deben ser de una versión igual o superior a la del servidor.
comprobar_version() {
  local servidor cliente
  servidor="$(consultar 'SHOW server_version_num')" || fallar "no pude conectarme a la base. Revisa la dirección, la clave y el certificado."
  servidor=$((servidor / 10000))
  cliente="$("$1" --version | sed -E 's/^[^0-9]*([0-9]+).*/\1/')"
  [ "$cliente" -ge "$servidor" ] || fallar "$1 es de la versión $cliente y el servidor de la $servidor. Instala postgresql-client-$servidor."
}

# Lee una copia SIN cifrar por la entrada estándar, entera y sin escribirla, y deja «tabla<TAB>filas» en la salida.
# Sirve de prueba real: pg_restore tiene que poder interpretarla de principio a fin.
contar_filas() {
  # `cat` consume lo que pg_restore no lea: así un final dañado también se detecta y un fallo aquí no corta a pg_dump.
  { r=0; pg_restore --file=- || r=$?; cat >/dev/null; exit "$r"; } | awk '
    dentro && $0 == "\\." { printf "%s\t%d\n", tabla, n; dentro = 0; next }
    dentro { n++; next }
    /^COPY .* FROM stdin;$/ { tabla = $2; n = 0; dentro = 1 }
    END { if (dentro) exit 3 }'
}

# Resumen de contar_filas: comprueba lo mínimo y dice cuántas tablas y filas hay (nunca qué dicen).
revisar_recuento() {
  local archivo="$1" esperadas="${2:-}"
  TABLAS="$(wc -l < "$archivo" | tr -d ' ')"
  FILAS="$(awk -F'\t' '{ s += $2 } END { printf "%d", s }' "$archivo")"
  [ "$TABLAS" -gt 0 ] || fallar "la copia no tiene ninguna tabla."
  [ -z "$esperadas" ] || [ "$TABLAS" -eq "$esperadas" ] || fallar "la base tiene $esperadas tablas y la copia $TABLAS."
  awk -F'\t' '$1 == "public.schema_migrations" && $2 > 0 { ok = 1 } END { exit !ok }' "$archivo" \
    || fallar "la copia no trae el registro de migraciones: no parece la base de PetCare 360."
  awk -F'\t' '$1 == "public.usuario" && $2 > 0 { ok = 1 } END { exit !ok }' "$archivo" \
    || fallar "la copia no trae ninguna cuenta de usuario: parece una base vacía."
}

clave_privada() {
  CLAVE="${COPIA_CLAVE_PRIVADA_FILE:-}"
  [ -n "$CLAVE" ] || fallar "falta COPIA_CLAVE_PRIVADA_FILE con la ruta de tu clave privada."
  [ -r "$CLAVE" ] || fallar "no puedo leer el archivo de la clave privada."
}

comprobar_archivo() { # existe, es de age y coincide con su suma si la tiene al lado
  [ -s "$1" ] || fallar "el archivo de la copia no existe o está vacío."
  [ "$(head -c 21 "$1" | tr -d '\0')" = 'age-encryption.org/v1' ] || fallar "el archivo no es una copia cifrada con age."
  if [ -f "$1.sha256" ]; then
    [ "$(sha256sum < "$1" | cut -d' ' -f1)" = "$(cut -d' ' -f1 < "$1.sha256")" ] \
      || fallar "la suma de verificación no coincide: el archivo está incompleto o dañado. Descárgalo otra vez."
  fi
}

# Descifra y lee la copia completa en memoria. Con esto pasa o no pasa; no escribe nada de la copia.
leer_entera() {
  local estados
  set +e
  age --decrypt --identity "$CLAVE" "$1" 2>"$TEMPORAL/age.err" | contar_filas >"$TEMPORAL/recuento" 2>"$TEMPORAL/leer.err"
  estados=("${PIPESTATUS[@]}")
  set -e
  if [ "${estados[0]}" -ne 0 ]; then
    if grep -qi 'no identity matched' "$TEMPORAL/age.err"; then
      fallar "esta clave privada no abre la copia: se cifró para otra clave."
    fi
    fallar "no se pudo descifrar completa: el archivo está incompleto o dañado, o el archivo de clave no es válido."
  fi
  [ "${estados[1]}" -eq 0 ] || fallar "se descifró, pero PostgreSQL no puede leerla entera (¿se hizo con una versión más nueva de pg_dump?)."
  revisar_recuento "$TEMPORAL/recuento"
}
