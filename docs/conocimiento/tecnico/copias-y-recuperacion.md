---
id: tecnico-copias-y-recuperacion
titulo: ¿Qué copias de seguridad hay y cómo recupero la base?
audiencia: [tecnico]
visibilidad: interna
temas: [copias de seguridad, respaldo, recuperación, pg_dump, Supabase]
errores: []
fuentes:
  - DEPLOYMENT.md
  - apps/api/db/migrations
  - apps/api/db/security/02_supabase_app_role.sql
revisado: 2026-12-30
---

## ¿Qué cubre el plan actual y qué no?
**El plan gratuito de Supabase no incluye copias automáticas ni recuperación a un momento dado** ([precios](https://supabase.com/pricing), [copias](https://supabase.com/docs/guides/platform/backups), consultados el 30-12-2026). Las copias diarias empiezan en los planes de pago, y Supabase recomienda que los proyectos gratuitos exporten sus datos y guarden copias por fuera.

| Se pierde sin una copia propia | No está en la copia de la base |
|---|---|
| Cuentas, mascotas, citas, historial, pagos, fotos de perfil | Variables de Render y secretos de GitHub |
| | Configuración de Wompi, Brevo y Google |
| | Contraseñas de los roles de la base |

El código y las migraciones están en el repositorio. POR COMPLETAR: frecuencia de las copias, dónde se guardan, quién responde y cuánto tiempo se conservan. Hoy no hay ninguna copia programada.

## ¿Cómo hago una copia?
Desde un equipo de confianza, con las herramientas de PostgreSQL de una versión igual o superior a la del servidor, y la cadena del pooler de **sesión** (puerto 5432) en una variable de entorno, sin escribirla en archivos del repositorio:

```bash
PGSSLMODE=verify-full PGSSLROOTCERT=/ruta/fuera/del/repo/ca.crt \
pg_dump "$DATABASE_URL_ADMIN" --schema=public --no-owner -Fc -f petcare-AAAA-MM-DD.dump
pg_restore --list petcare-AAAA-MM-DD.dump | head
```

La copia contiene **datos personales**: guárdala cifrada, fuera del repositorio y con acceso limitado. Haz una antes de cada migración y antes de pasar Wompi a real.

## ¿Cómo recupero la base?
Este procedimiento **no se ha ensayado**. Ensáyalo en un proyecto aparte antes de necesitarlo.

1. Decide con el propietario a qué copia volver: lo posterior a ella se pierde.
2. Crea un proyecto nuevo de Supabase (o usa una base vacía). No restaures encima de la que aún sirve.
3. `pg_restore --no-owner -d "$DATABASE_URL_NUEVA" petcare-AAAA-MM-DD.dump` por el pooler de sesión, y revisa los errores.
4. Ejecuta `02_supabase_app_role.sql` y pon contraseñas nuevas a `petcare_app` y `petcare_keepalive`.
5. Actualiza `DATABASE_URL` y `DATABASE_CA_CERT` en Render, y `SUPABASE_KEEPALIVE_URL` y `SUPABASE_CA_CERT` en GitHub.
6. Comprueba `health` (`migraciones_pendientes` en 0), el inicio de sesión, una cita y Finanzas.
7. Cruza en el panel de Wompi los pagos posteriores a la copia: existen en Wompi y no en la base.

**Avisar:** al propietario de inmediato y a la administración. Si hubo pérdida o exposición de datos personales, el propietario consulta al abogado sobre las obligaciones.
