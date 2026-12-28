# Política de seguridad — PETCARE 360° API

## Medidas implementadas

- **Autenticación:** JWT firmado; contraseñas con hash bcrypt; login que no revela la
  causa del fallo; política de contraseña nueva: de 8 a 15 caracteres, una letra y un
  número (`src/utils/politicaContrasena.js`). **Sesiones revocables:** cambiar o
  restablecer la contraseña, o desactivar la cuenta, invalida los tokens anteriores.
- **Recuperación de contraseña:** tokens aleatorios, hasheados (SHA-256), de un solo
  uso y con caducidad (30 min); respuesta que no revela si el correo existe.
- **Autorización:** por rol y por propiedad del recurso; verificaciones críticas y de
  pago en el servidor.
- **Entrada:** validación `zod` estricta (rechaza campos desconocidos); cuerpo ≤100 KB;
  SQL siempre parametrizado.
- **Capa web:** `helmet` (CSP `default-src 'none'`, HSTS, `nosniff`, `no-referrer`),
  CORS por lista blanca, HTTPS forzado en producción, `X-Powered-By` desactivado.
- **Abuso:** rate limiting global y estricto en `/auth`.
- **Base de datos:** rol de aplicación de mínimo privilegio (`db/security/01_app_role.sql` en
  local y `02_supabase_app_role.sql` en Supabase, que se vuelve a ejecutar tras cada migración);
  **RLS «deny-all»** en todas las tablas (la API REST automática de Supabase no ve datos).
- **Pagos:** el webhook de Wompi se acepta solo con la firma (checksum) válida y es idempotente;
  el valor y el estado de un pago se deciden en el servidor.
- **Consentimientos** versionados y auditables (Ley 1581 de 2012); «Necesito ayuda» guarda las
  consultas y reclamos de datos personales con su plazo y no las borra (retención apagada).
- **Monitoreo:** logging de accesos y de eventos de seguridad (sin datos sensibles).

## Configuración segura en producción

- `JWT_SECRET`: aleatorio y ≥32 caracteres (`openssl rand -hex 32`). La app no arranca
  en producción con el valor por defecto.
- `CORS_ORIGIN`: lista blanca de dominios reales (no `*`).
- `DATABASE_URL`: usar el rol `petcare_app`, nunca superusuario.
- `TRUST_PROXY`: `1` detrás de un proxy inverso (para HTTPS y rate limiting por IP).
- `CRON_SECRET`: aleatorio y ≥32 caracteres; sin él, `POST /internal/recordatorios` no existe (404).
- Producción también rechaza arrancar con la pasarela simulada. Las variables y su valor en
  Render están en [`DEPLOYMENT.md`](../../DEPLOYMENT.md).

## Reporte de vulnerabilidades

Proyecto académico. Reportar hallazgos al responsable del repositorio.
El detalle de la auditoría está en [`docs/INFORME_AUDITORIA_SEGURIDAD.md`](./docs/INFORME_AUDITORIA_SEGURIDAD.md).
