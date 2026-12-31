#!/usr/bin/env bash
# Arma en una carpeta nueva los archivos del repositorio PRIVADO de copias. No sube ni activa nada.
# Uso: bash preparar-repo-privado.sh CARPETA_NUEVA
set -Eeuo pipefail
aqui="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
destino="${1:?uso: bash preparar-repo-privado.sh CARPETA_NUEVA}"
[ ! -e "$destino" ] || { echo "«$destino» ya existe: elige una carpeta nueva." >&2; exit 1; }
mkdir -p "$destino/copias"
cp -R "$aqui/plantilla-repo-privado/." "$destino/"
for f in comun.sh crear-copia.sh verificar-copia.sh restaurar-copia.sh ensayar-restauracion.sh instalar-herramientas.sh retencion.mjs; do
  cp "$aqui/$f" "$destino/copias/$f"
done
# Que una copia abierta o una clave no se suban por descuido.
printf '%s\n' '*.dump' '*.sql' '*.age' '*.key' '*clave*' '*.crt' > "$destino/.gitignore"
echo "Listo: $destino. Sigue la guía: docs/conocimiento/tecnico/copias-guia-propietario.md"
