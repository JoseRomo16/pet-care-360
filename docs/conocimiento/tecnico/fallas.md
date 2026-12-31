---
id: tecnico-fallas
titulo: ¿Qué hago cuando algo falla?
audiencia: [tecnico, administrador]
visibilidad: interna
temas: [fallas, caída, correos, pagos, recordatorios, migraciones, registros]
errores: [CORS_BLOQUEADO, CORREO_NO_CONFIGURADO, FIRMA_INVALIDA, PAGO_EN_PROCESO]
fuentes:
  - apps/api/src/app.js
  - apps/api/src/utils/migraciones.js
  - apps/api/src/utils/logger.js
  - apps/api/src/mail/transporte.js
  - apps/api/src/modules/pagos/pagos.service.js
  - .github/workflows/recordatorios.yml
  - DEPLOYMENT.md
revisado: 2026-12-30
---

## ¿Qué hago si la API no responde o tarda mucho?
El plan gratuito de Render apaga el servicio tras 15 minutos sin tráfico y tarda cerca de un minuto en despertar ([Render](https://render.com/docs/free), comprobado el 30-12-2026). La primera petición lenta es normal.

1. Abre `GET /api/v1/health` y espera un minuto. Si responde, era el arranque.
2. Si no responde, mira en el panel de Render el estado del servicio, el último despliegue y los registros. Una variable obligatoria que falte o sea inválida impide arrancar y el registro dice cuál.
3. Revisa si se agotaron las 750 horas gratuitas del mes: Render suspende los servicios gratuitos hasta el mes siguiente.
4. Si responde `health` pero la app falla, revisa Supabase (proyecto pausado) y, en el navegador, si el error es `CORS_BLOQUEADO`.

**Avisar:** al propietario. A la administración si hay visitas de hoy afectadas.

## ¿Qué hago si no llegan los correos?
1. ¿Es una sola persona? Revisa no deseados, la dirección y sus preferencias de avisos.
2. ¿Son varias? Busca en los registros de Render `security.correo_fallido` y `security.notificacion_fallida`.
3. En Brevo, revisa si se llegó al tope diario del plan gratuito, si el remitente sigue verificado y qué dice el registro de envíos.
4. Revisa en Render que estén `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` y `APP_URL`. El plan gratuito de Render bloquea los puertos 25, 465 y 587: el puerto que se usa es 2525.

Detalle en [`brevo.md`](./brevo.md). **Avisar:** al propietario; a la administración si hay activaciones o avisos de visita sin salir.

## ¿Qué hago si un pago no se confirma?
1. Pide que **no pague otra vez**.
2. Busca el pago por su referencia en **Finanzas** (estado «Pendiente») y en el panel de Wompi. PSE puede tardar.
3. Si Wompi ya lo muestra aprobado, falló el aviso (webhook). Busca en los registros de Render peticiones a `/pagos/webhook/wompi`: un `401` indica que el secreto de eventos no corresponde al ambiente; un `5xx` o ninguna petición, que la API o la URL de eventos fallaron.
4. Wompi reintenta un aviso no aceptado hasta 3 veces en 24 horas.
5. Para forzar la consulta, el cliente puede abrir, con su sesión, la página del pago con el identificador de la transacción: `<web>/cliente/pagos/<referencia>?id=<id de Wompi>`. La API pregunta a Wompi y aplica el resultado.
6. No cambies el estado a mano en la base.

**Avisar:** a la administración si hay dinero debitado sin cita o plan; al propietario si falla el webhook.

## ¿Qué hago si no salen los recordatorios?
Salen cuando GitHub Actions llama a la API, cada 30 minutos entre las 7:00 a. m. y las 9:00 p. m. de Bogotá. GitHub puede retrasar u omitir disparos.

1. En **Actions → Recordatorios**, ¿hay ejecuciones recientes? Si no, puede estar desactivado: ver [`github-actions.md`](./github-actions.md).
2. Si fallan: `401` significa que `CRON_SECRET` no coincide entre GitHub y Render; `404`, que la API no tiene `CRON_SECRET` o `API_URL` está mal.
3. Termina **en rojo** si fallan la conciliación, el mantenimiento de «Necesito ayuda» o la liberación de reservas, o si fallan todos los correos de la pasada (dos o más). Los recordatorios se envían aunque lo demás falle.
4. En verde con advertencia: algunos correos no salieron (se reintentan) o quedaron devoluciones sin revisar. Un único correo fallido sin nada más que enviar también es solo advertencia: suele ser una dirección mala.
5. Para lanzarlos ya: **Run workflow** en la misma pantalla. Repetirlo no duplica correos ya enviados.

**Avisar:** al propietario; a la administración si hay visitas cercanas sin recordatorio.

## ¿Qué hago si `migraciones_pendientes` es distinto de 0?
El código desplegado espera cambios de la base que no están aplicados.

1. Los nombres de las migraciones que faltan están en los registros de Render (`sistema.migraciones_pendientes`).
2. El propietario las aplica y vuelve a ejecutar el script de permisos, como indica [`DEPLOYMENT.md`](../../../DEPLOYMENT.md) (sección de Supabase). Haz antes una [copia](./copias-y-recuperacion.md).
3. La API lo vuelve a comprobar cada 5 minutos; `health` debe quedar en `0`.

Si es `null`, la API no pudo leer el registro de migraciones: revisa la conexión a la base y los permisos del rol de la app; el registro da la pista.

**Avisar:** al propietario, de inmediato.
