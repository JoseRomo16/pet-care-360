---
id: tecnico-supabase
titulo: ¿Cómo está configurada la base de datos en Supabase?
audiencia: [tecnico]
visibilidad: interna
temas: [Supabase, Postgres, pooler, roles, pausa, límites]
errores: []
fuentes:
  - apps/api/src/config/db.js
  - apps/api/db/security/02_supabase_app_role.sql
  - .github/workflows/supabase-keepalive.yml
  - DEPLOYMENT.md
revisado: 2026-12-30
---

## ¿Qué hace y con qué se configura?
Supabase se usa solo como base Postgres. La API se conecta por el pooler de transacciones con el rol `petcare_app`, que lee y escribe datos pero no cambia la estructura. Las migraciones se aplican a mano por el pooler de sesión.

| Dónde | Nombre | Para qué |
|---|---|---|
| Render | `DATABASE_URL`, `DATABASE_CA_CERT` | Conexión de la API y certificado |
| Render | `DB_POOL_MAX` | Conexiones de la API |
| GitHub | `SUPABASE_KEEPALIVE_URL`, `SUPABASE_CA_CERT` | Keep-alive con el rol `petcare_keepalive`, sin acceso a tablas |

El orden para una migración está en [`DEPLOYMENT.md`](../../../DEPLOYMENT.md): aplicar, volver a ejecutar el script de permisos, desplegar y comprobar `health`.

## ¿Qué límites tiene el plan gratuito?
Consultados el 30-12-2026 en [precios](https://supabase.com/pricing) y [pausa de proyectos](https://supabase.com/docs/guides/platform/free-project-pausing):

- 500 MB de base, 5 GB de salida y hasta 2 proyectos activos.
- **Sin copias automáticas** (ver [copias y recuperación](./copias-y-recuperacion.md)).
- Se pausa un proyecto con poca actividad durante 7 días; avisa por correo alrededor de una semana antes. Un proyecto pausado se puede reanudar durante 1 año.

## ¿Cómo compruebo que funciona?
1. Que la app cargue el catálogo (`health` solo no prueba la base).
2. En **Actions → Supabase keep-alive**, que la última ejecución esté en verde.
3. En el panel de Supabase, que el proyecto esté activo y cuánto espacio usa.

## ¿Qué hago si el proyecto está pausado?
En el panel, abre el proyecto y pulsa **Resume project**. Después comprueba la app y el keep-alive: si se pausó, probablemente ese workflow dejó de correr ([`github-actions.md`](./github-actions.md)). **Avisar:** al propietario.
