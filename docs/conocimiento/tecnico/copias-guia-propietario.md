---
id: tecnico-copias-guia-propietario
titulo: ¿Cómo activo las copias de seguridad y cómo las ensayo?
audiencia: [tecnico]
visibilidad: interna
temas: [copias de seguridad, propietario, clave privada, repositorio privado, ensayo]
errores: []
fuentes:
  - ops/copias
  - apps/api/db/security/03_supabase_backup_role.sql
revisado: 2026-12-31
---

## ¿Qué voy a hacer y qué necesito?
Vas a dejar una copia diaria de la base, cifrada con una llave que solo tienes tú. Se hace una sola vez y no hay que pagar nada. Necesitas tu cuenta de GitHub, tu cuenta de Supabase, el certificado de Supabase que ya usa la API y una terminal de Ubuntu.

En Windows, la terminal de Ubuntu se instala así: abre PowerShell como administrador, escribe `wsl --install`, reinicia y abre «Ubuntu». Todas las órdenes de esta guía van ahí, dentro de la carpeta del proyecto.

> Una clave de cifrado tiene dos partes. La **pública** (`age1…`) sirve para cerrar la copia y no es secreta. La **privada** (`AGE-SECRET-KEY-…`) la abre. **Si pierdes la privada, las copias no sirven y nadie puede recuperarlas.**

## ¿Cómo activo las copias?
**1. Averigua la versión de la base.** En Supabase → SQL Editor ejecuta `SHOW server_version;`. Anota el primer número (por ejemplo, 17).

**2. Instala las herramientas**, cambiando 17 por tu número:
```bash
bash ops/copias/instalar-herramientas.sh 17 --con-servidor
```

**3. Crea tu clave**, fuera de la carpeta del proyecto:
```bash
age-keygen -o ~/petcare-clave.txt
```
La pantalla muestra la clave **pública**. Cópiala: la usarás en el paso 7.

**4. Guarda `petcare-clave.txt` en dos lugares distintos**, por ejemplo tu gestor de contraseñas y una memoria USB guardada en otra casa. No la envíes por correo ni por chat, no la subas a GitHub y no se la des a ningún asistente.

**5. Crea el usuario de solo lectura.** En Supabase → SQL Editor pega y ejecuta `apps/api/db/security/03_supabase_backup_role.sql`. El resultado debe decir `salta_rls` = true, `superusuario` = false, `crea_objetos` = false, `sin_lectura` = 0 y `con_escritura` = 0. Si algo sale distinto, para ahí. Después genera una contraseña con `openssl rand -hex 32` y ponla:
```sql
ALTER ROLE petcare_backup WITH PASSWORD 'la contraseña generada';
```

**6. Crea el repositorio privado.** En GitHub → **New repository**, nombre `petcare-copias`, marca **Private**. Prepara los archivos:
```bash
bash ops/copias/preparar-repo-privado.sh ~/petcare-copias
cd ~/petcare-copias && explorer.exe .
```
En GitHub pulsa **uploading an existing file**, arrastra **todo** lo que hay en la carpeta (también `.github` y `.gitignore`) y pulsa **Commit changes**. Si tu versión no es la 17, cambia `PG_VERSION` en `.github/workflows/copia-diaria.yml`.

**7. Pon los datos de conexión.** En el repositorio **privado** → Settings → Secrets and variables → Actions:

| Pestaña | Nombre | Valor |
|---|---|---|
| Secrets | `COPIAS_DATABASE_URL` | La cadena del **Session pooler** (puerto 5432), con el usuario `petcare_backup.<ref>` y su contraseña |
| Secrets | `COPIAS_CA_CERT` | El contenido completo del certificado de Supabase |
| Secrets | `COPIAS_PING_URL` (opcional, recomendado) | La dirección del control del paso 8 |
| Variables | `COPIAS_CLAVE_PUBLICA` | La que empieza por `age1`. **Nunca la privada** |

**8. Crea el aviso de «dejó de correr».** En Healthchecks.io crea un control con periodo de 24 horas y margen de 2 horas, con aviso a tu correo, y pon su dirección en `COPIAS_PING_URL`. Confirma allí qué incluye el plan gratuito. Si lo dejas para después, las copias funcionan igual, pero cada una mostrará una advertencia.

**9. Haz la primera copia.** **Actions → Copia diaria → Run workflow**. Debe terminar en verde y aparecer una versión `copia-…` en **Releases**. Luego ejecuta **Vigilar copias**, que también debe quedar en verde.

**10. Haz el primer ensayo ese mismo día** (sección siguiente). Una copia que nunca se ha abierto no cuenta como copia.

**11. Protege tu cuenta de GitHub** con verificación en dos pasos y no invites a nadie a ese repositorio.

## ¿Cómo ensayo una copia?
1. En **Releases** del repositorio privado descarga los dos archivos de la última copia: el que termina en `.dump.age` y el `.sha256`. Déjalos juntos.
2. En la terminal:
   ```bash
   COPIA_CLAVE_PRIVADA_FILE=~/petcare-clave.txt bash ops/copias/ensayar-restauracion.sh /ruta/al/archivo.dump.age
   ```
3. Debe terminar en **ENSAYO CORRECTO**. Compara el número de cuentas, mascotas y citas con lo que ves en la app: pueden faltar solo las de las últimas horas.
4. Anota la fecha y el resultado.

El ensayo usa una base temporal en tu equipo y la borra al terminar. No toca Supabase. Hazlo en un equipo tuyo, porque durante unos segundos los datos están abiertos.

## ¿Cuándo tengo que ensayar?
- El día que actives las copias.
- **Cada tres meses.** Ese día mira también que haya una copia de hoy o de ayer, y guarda esa copia fuera de GitHub (por ejemplo, en la USB): si perdieras la cuenta de GitHub, no perderías todo.
- Antes de cobrar de verdad con Wompi.
- Después de cambiar la clave, la versión de PostgreSQL o los scripts de copia.

Haz además una copia manual (**Run workflow**) justo antes de aplicar una migración.

## ¿Qué hago si algo sale mal?
| Mensaje o señal | Qué significa |
|---|---|
| Correo o *issue* «La copia de seguridad falló» | Abre el enlace y mira el paso en rojo. Vuelve a lanzarla; si falla dos veces, pide ayuda técnica |
| *Issue* «No hay copias recientes» o correo de Healthchecks.io | En **Actions**, si «Copia diaria» está desactivada, pulsa **Enable workflow** y luego **Run workflow** |
| «esta clave privada no abre la copia» | Es de otra clave. Busca la que usabas en esa fecha |
| «la suma de verificación no coincide» | La descarga quedó incompleta. Descárgala otra vez |
| «no pude conectarme a la base» | Supabase pausado, contraseña cambiada o certificado vencido |
| «la base de destino NO está vacía» | Protección: no se tocó nada. Usa una base nueva |

Para recuperar la base de verdad, sigue [copias y recuperación](./copias-y-recuperacion.md) con ayuda técnica.

## ¿Qué NO está en esta copia?
Los archivos guardados en Supabase Storage. Si más adelante los exámenes médicos se guardan ahí, **necesitarán otra copia**. Tampoco están las claves de Render, GitHub, Wompi, Brevo y Google: guárdalas en tu gestor de contraseñas.
