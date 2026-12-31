#!/usr/bin/env bash
# Instala en Ubuntu (o WSL) lo que usan los scripts: age y PostgreSQL de la misma versión que Supabase.
# Los paquetes salen de Ubuntu y del repositorio oficial de PostgreSQL (apt.postgresql.org), ambos firmados.
# Uso: bash instalar-herramientas.sh VERSION [--con-servidor]     (el servidor solo hace falta para ensayar restauraciones)
set -Eeuo pipefail
[[ "${1:-}" =~ ^1[5-9]$ ]] || { echo "uso: bash instalar-herramientas.sh VERSION [--con-servidor]   (VERSION: 15 a 19)" >&2; exit 1; }
paquete="postgresql-client-$1"
[ "${2:-}" != --con-servidor ] || paquete="postgresql-$1"
sudo apt-get update -qq
sudo apt-get install -y -qq age postgresql-common ca-certificates >/dev/null
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y >/dev/null
sudo apt-get install -y -qq "$paquete" >/dev/null
[ -z "${GITHUB_PATH:-}" ] || echo "/usr/lib/postgresql/$1/bin" >> "$GITHUB_PATH"
"/usr/lib/postgresql/$1/bin/pg_dump" --version
age --version
