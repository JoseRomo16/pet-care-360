# Copias de seguridad

Procedimiento: [`copias-y-recuperacion.md`](../../docs/conocimiento/tecnico/copias-y-recuperacion.md). Activación paso a paso: [`copias-guia-propietario.md`](../../docs/conocimiento/tecnico/copias-guia-propietario.md). **Nada de esta carpeta se ejecuta solo en este repositorio.**

| Archivo | Para qué |
|---|---|
| `crear-copia.sh` | `pg_dump` → lectura de prueba → `age` → archivo. Solo necesita la clave pública |
| `verificar-copia.sh` | Suma, descifrado completo y lectura con PostgreSQL, sin tocar ninguna base |
| `restaurar-copia.sh` | Restaura en una base vacía, en una sola transacción |
| `comparar-bases.sh`, `huella.sql` | Dice si dos bases son iguales (contenido y estructura) |
| `ensayar-restauracion.sh` | El ensayo trimestral del propietario, con una orden |
| `ensayo-local.sh`, `datos-ensayo.sql`, `comprobar-api.mjs` | Ensayo de desarrollo con datos ficticios, con los fallos esperados y la API |
| `retencion.mjs` | Qué copias sobran |
| `instalar-herramientas.sh`, `preparar-repo-privado.sh`, `plantilla-repo-privado/` | Montaje del repositorio privado |

Ensayo de desarrollo: `ENSAYO_ORIGEN_URL=<base local migrada y sembrada> ENSAYO_DESTINO=<base nueva> bash ops/copias/ensayo-local.sh`. Lo cubre `apps/api/tests/copias.test.js`; las pruebas que necesitan `age` se omiten si no está instalado.
