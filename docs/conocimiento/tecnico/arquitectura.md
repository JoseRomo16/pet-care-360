---
id: tecnico-arquitectura
titulo: ¿Cómo está armado el sistema?
audiencia: [tecnico]
visibilidad: interna
temas: [arquitectura, web, API, base de datos, integraciones, health]
errores: [CORS_BLOQUEADO]
fuentes:
  - README.md
  - DEPLOYMENT.md
  - apps/api/src/app.js
  - apps/api/src/config/env.js
revisado: 2026-12-30
---

## ¿Qué piezas tiene el sistema?
El diagrama está en [`README.md`](../../../README.md#arquitectura-e-infraestructura) y el paso a paso del despliegue en [`DEPLOYMENT.md`](../../../DEPLOYMENT.md). Resumen:

| Pieza | Dónde corre | Qué hace |
|---|---|---|
| Web (`apps/web`) | Render, sitio estático | Lo que ve la persona |
| API (`apps/api`) | Render, servicio web gratuito | Reglas del negocio, permisos, dinero |
| Base de datos | Supabase (Postgres) | Todos los datos, incluidas las fotos de perfil |
| Pagos | Wompi | Cobro, aviso del resultado y anulaciones |
| Correo | Brevo (SMTP) | Correos de la app |
| Inicio de sesión | Google | «Continuar con Google», opcional |
| Tareas programadas y CI | GitHub Actions | Recordatorios, conciliación, keep-alive, pruebas |

La web solo habla con la API (y con la página de Wompi o de Google cuando la persona paga o entra). Solo la API habla con la base.

## ¿Qué se configura en cada lado?
Las variables y su significado están en [`apps/api/.env.example`](../../../apps/api/.env.example) y [`DEPLOYMENT.md`](../../../DEPLOYMENT.md). La web se compila con `VITE_API_URL` y `VITE_GOOGLE_CLIENT_ID`: cambiarlas exige volver a desplegar el sitio. La API acepta solo los orígenes de `CORS_ORIGIN`; si la web cambia de dirección, se actualizan `CORS_ORIGIN` y `APP_URL`.

## ¿Cómo sé rápido si la API está viva?
Abre `GET /api/v1/health`. Responde `200` con `status: ok` y `migraciones_pendientes` (`0` al día, un número si faltan, `null` si no se pudo comprobar). Esa respuesta **no** prueba la conexión a la base, el correo ni Wompi, y no dice qué versión está desplegada.
