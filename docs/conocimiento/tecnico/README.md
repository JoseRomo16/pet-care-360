# Técnico

**Para quién:** quien opera el sistema (propietario o quien lo ayude). **Visibilidad:** `interna`. **Etapa que los escribe:** D4 (`docs/soporte-tecnico`).
**Estado:** sin artículos todavía. Reglas de escritura: [`../README.md`](../README.md). Términos: [`../glosario.md`](../glosario.md).

## Lo que tendrá
- **Arquitectura:** una página que resume la web, la API, la base de datos y los servicios externos, y enlaza a [`README.md`](../../../README.md) y [`DEPLOYMENT.md`](../../../DEPLOYMENT.md) en vez de copiarlos.
- **Un documento por integración:** Wompi (pagos, webhook, sandbox y producción), Brevo (correo SMTP, puerto, remitente), Google (inicio de sesión), Supabase (base de datos, permisos del rol de la app, pausa del plan gratuito) y GitHub Actions (CI, recordatorios, keep-alive). Cada uno: qué hace, qué variable o secreto lo configura, límites, cómo se comprueba que funciona.
- **Procedimientos ante fallas:** la API tarda en responder (se duerme), no llegan correos, un pago no se confirma, no salen recordatorios, `GET /health` informa migraciones pendientes, el CI falla, hay que rotar un secreto. Cada uno: qué mirar primero, en qué orden y a quién avisar.
- **Cambios con migración:** el orden que ya sigue el propietario (aplicar, volver a ejecutar los permisos, integrar, comprobar `/health`).

## Fuentes principales
`DEPLOYMENT.md`, `README.md`, `apps/api/SECURITY.md`, `apps/api/specs/data-model.md`, `.github/workflows/`.

> Esta carpeta es `interna` pero el repositorio es público: aquí tampoco van claves, URLs con credenciales ni datos de clientes.
