---
id: tecnico-copias-y-recuperacion
titulo: ¿Qué copias de seguridad hay y cómo recupero la base?
audiencia: [tecnico]
visibilidad: interna
temas: [copias de seguridad, respaldo, recuperación, pg_dump, age, cifrado, Supabase]
errores: []
fuentes:
  - DEPLOYMENT.md
  - ops/copias
  - apps/api/db/migrations
  - apps/api/db/security/02_supabase_app_role.sql
  - apps/api/db/security/03_supabase_backup_role.sql
  - apps/api/tests/copias.test.js
revisado: 2026-12-31
---

## ¿Qué cubre el plan actual y qué no?
**El plan gratuito de Supabase no incluye copias automáticas ni recuperación a un momento dado** ([precios](https://supabase.com/pricing), [copias](https://supabase.com/docs/guides/platform/backups), consultados el 30-12-2026). Las copias diarias empiezan en los planes de pago, y Supabase recomienda que los proyectos gratuitos exporten sus datos y guarden copias por fuera.

| Se pierde sin una copia propia | No está en la copia de la base |
|---|---|
| Cuentas, mascotas, citas, historial, pagos, fotos de perfil | Variables de Render y secretos de GitHub |
| | Configuración de Wompi, Brevo y Google |
| | Contraseñas de los roles de la base |
| | **Archivos guardados en Supabase Storage** (hoy no se usa) |

El código y las migraciones están en el repositorio.

**Estado: las copias automáticas están activas desde el 31 de diciembre de 2026**, programadas a diario en el repositorio privado `petcare-copias` (montaje en la [guía](./copias-guia-propietario.md)). Ese día se ensayó la restauración de la primera copia y salió correcta. Falta el aviso externo (`COPIAS_PING_URL`). POR COMPLETAR: quién responde si el propietario no está.

## ¿Los exámenes y archivos médicos quedarán en la copia?
**No, si se guardan en Supabase Storage.** Esta copia lleva solo la base: tendría la ficha de cada archivo, no el archivo. Antes de guardar exámenes en Storage hay que diseñar otra copia para ellos. Lo que se guarde en columnas de la base (como las fotos de perfil) sí va en la copia.

## ¿Cómo funcionan las copias automáticas?
1. Un repositorio **privado** aparte ejecuta cada día `crear-copia.sh` con el rol `petcare_backup`, que solo puede leer.
2. `pg_dump` pasa por una tubería a [`age`](https://github.com/FiloSottile/age), que cifra con la **clave pública** del propietario. Nada sin cifrar llega al disco, y el servidor que hace la copia no puede abrirla.
3. Al mismo tiempo la copia se lee entera de prueba. Si falta una tabla, no hay cuentas, sale demasiado pequeña o algo se interrumpe, termina en error y no guarda nada.
4. Se guarda como *release* del repositorio privado, se descarga otra vez y se compara.
5. Se conservan 30 diarias y 12 mensuales, y todas las de los últimos 7 días (así no se pierde la manual de antes de una migración). Se cuenta sobre las copias que existen: si dejan de hacerse, no se borra ninguna.

| Si pasa esto | Quién avisa |
|---|---|
| La copia falla | GitHub manda correo a quien creó el programado ([avisos](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)) y se abre un *issue* en el repositorio privado |
| La copia deja de hacerse | `vigilar-copias.yml` abre un *issue* si la última tiene más de 36 horas |
| GitHub detiene todos los programados | Healthchecks.io, si pasan 26 horas sin la señal de una copia buena (`COPIAS_PING_URL`, opcional: sin ella la copia advierte, pero no falla) |

Los scripts están en `ops/copias`; la plantilla, en `ops/copias/plantilla-repo-privado`. En este repositorio, que es público, no se ejecuta nada de eso.

## ¿Cuánto cuesta y qué límites tiene?
Pensado para costo cero. Consultado el 30-12-2026, salvo lo marcado:

- **Minutos de GitHub Actions** (repositorio privado, cuenta gratuita): 2.000 al mes ([uso incluido](https://docs.github.com/en/billing/reference/product-usage-included)); otra página lo expresa como 12 USD al mes ([facturación](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). Sin medio de pago, al agotarse se bloquea: no cobra, pero **no habría copias**. Cada trabajo se redondea al minuto. POR CONFIRMAR: cuánto tarda la copia real; con la primera ejecución se sabe.
- **Espacio:** cada archivo de un *release* debe pesar menos de 2 GiB y no hay límite total publicado ([releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)). Por eso no se usan *artifacts*, que comparten 500 MB.
- **Salida de Supabase:** 5 GB al mes, compartidos con la app. Treinta copias caben solo si cada una transfiere menos de unos 160 MB, y las fotos viajan al doble de su tamaño. Cuando la base pase de unos 60 MB, revisa el consumo en Supabase y, si hace falta, haz la copia cada dos días (y sube las 36 horas del vigilante).
- **Conexión:** el plan gratuito solo ofrece IPv4 por los poolers ([conexión](https://supabase.com/docs/guides/database/connecting-to-postgres)). Se usa el de **sesión**, puerto 5432; el script rechaza el 6543. POR CONFIRMAR: `pg_dump` contra el pooler real (se ensayó contra PostgreSQL directo).
- **Healthchecks.io:** POR CONFIRMAR al registrarse qué incluye su plan gratuito.
- **60 días sin actividad:** GitHub documenta la desactivación de programados para repositorios **públicos** ([documentación](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)). POR CONFIRMAR que no afecte a uno privado.

## ¿Qué versión de PostgreSQL necesito?
`pg_dump` debe ser de una versión **igual o superior** a la del servidor, y para abrir la copia hace falta un `pg_restore` igual o superior al `pg_dump` que la hizo. Restaura en un servidor de la misma versión que el original, o más nueva. Míralo en Supabase con `SHOW server_version;` y pon ese número en `PG_VERSION` del workflow. Los scripts lo comprueban y avisan.

## ¿Cómo hago una copia a mano?
Haz una antes de cada migración y antes de pasar Wompi a real. Si las automáticas ya están activas: repositorio privado → **Actions → Copia diaria → Run workflow**. Desde un equipo de confianza, con las conexiones en variables de entorno y nunca en archivos del repositorio:

```bash
export COPIA_DATABASE_URL='…petcare_backup, pooler de sesión…'
export COPIA_CLAVE_PUBLICA='age1…'
export PGSSLROOTCERT=/ruta/fuera/del/repo/ca.crt
bash ops/copias/crear-copia.sh /ruta/fuera/del/repo
COPIA_CLAVE_PRIVADA_FILE=/ruta/petcare-clave.txt bash ops/copias/verificar-copia.sh ARCHIVO.dump.age
```

La copia contiene **datos personales** y contraseñas cifradas con bcrypt. No la abras en equipos prestados ni la envíes por correo o chat.

## ¿Cómo recupero la base?
Este procedimiento se ensayó el 31-12-2026 **en local con datos ficticios**, no en Supabase. Ensáyalo con una copia real antes de necesitarlo.

1. Decide con el propietario a qué copia volver: lo posterior a ella se pierde.
2. Crea un proyecto nuevo de Supabase. No restaures encima de la base que aún sirve: `restaurar-copia.sh` se niega si el destino tiene alguna tabla.
3. Restaura como `postgres`, por el pooler de sesión. O entra todo o no entra nada:
   ```bash
   export COPIA_CLAVE_PRIVADA_FILE=/ruta/petcare-clave.txt
   export COPIA_DESTINO_URL='…postgres del proyecto NUEVO, puerto 5432…'
   export PGSSLROOTCERT=/ruta/ca-nuevo.crt
   bash ops/copias/restaurar-copia.sh ARCHIVO.dump.age
   ```
4. En el SQL Editor nuevo ejecuta `02_supabase_app_role.sql` y `03_supabase_backup_role.sql`, y pon contraseñas nuevas a `petcare_app`, `petcare_keepalive` y `petcare_backup`.
5. Si la base vieja todavía responde, compáralas con `comparar-bases.sh`: filas, contenido, secuencias, índices, restricciones y RLS. No compara permisos: los ponen los scripts del paso 4.
6. Actualiza `DATABASE_URL` y `DATABASE_CA_CERT` en Render, `SUPABASE_KEEPALIVE_URL` y `SUPABASE_CA_CERT` en GitHub, y `COPIAS_DATABASE_URL` y `COPIAS_CA_CERT` en el repositorio privado.
7. Comprueba `health` (`migraciones_pendientes` en 0), el inicio de sesión, una cita y Finanzas.
8. Cruza en el panel de Wompi los pagos posteriores a la copia: existen en Wompi y no en la base.

**Avisar:** al propietario de inmediato y a la administración. Si hubo pérdida o exposición de datos personales, el propietario consulta al abogado sobre las obligaciones.

## ¿Qué hago si se pierde o se filtra una clave?
| Qué pasó | Qué hacer |
|---|---|
| Se perdió la clave **privada** | Las copias hechas con ella no se pueden abrir; nadie puede recuperarla. Crea un par nuevo, cambia `COPIAS_CLAVE_PUBLICA` y lanza una copia ese mismo día |
| Alguien pudo ver la clave **privada** | Crea un par nuevo, cambia la pública, lanza una copia, compruébala y borra las anteriores. Trátalo como posible exposición de datos |
| Se filtró la contraseña de `petcare_backup` | Puede **leer todos los datos**: cámbiala ya en Supabase y en el secreto. Trátalo como posible exposición de datos |

## ¿Una cuenta suprimida sigue en las copias?
Sí, hasta que se borre la última copia que la contiene (alrededor de un año con esta conservación). Si se restaura una copia, hay que repetir las supresiones posteriores a ella. POR COMPLETAR: el abogado confirma si ese plazo y guardar las copias en GitHub deben figurar en la Política.
