#!/usr/bin/env bash
# Comprueba una copia: suma de verificación, descifrado completo y lectura con PostgreSQL. No escribe datos ni toca ninguna base.
#   COPIA_CLAVE_PRIVADA_FILE  ruta de tu clave privada
# Uso: bash verificar-copia.sh ARCHIVO.dump.age
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"

[ $# -eq 1 ] || fallar "uso: bash verificar-copia.sh ARCHIVO.dump.age"
exigir pg_restore age awk sha256sum
clave_privada
comprobar_archivo "$1"
crear_temporal
leer_entera "$1"
decir "copia correcta: se abre con tu clave y se lee entera ($TABLAS tablas, $FILAS filas)."
[ -f "$1.sha256" ] || decir "aviso: no está el archivo .sha256 al lado; no se comparó la suma."
