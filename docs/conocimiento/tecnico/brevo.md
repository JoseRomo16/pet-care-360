---
id: tecnico-brevo
titulo: ¿Cómo está configurado el correo y cómo compruebo que sale?
audiencia: [tecnico]
visibilidad: interna
temas: [Brevo, correo, SMTP, puerto, remitente, tope diario]
errores: [CORREO_NO_CONFIGURADO]
fuentes:
  - apps/api/src/mail/transporte.js
  - apps/api/src/config/env.js
  - DEPLOYMENT.md
revisado: 2026-12-30
---

## ¿Qué hace y con qué se configura?
Envía los correos de la app: activación, recuperación de contraseña, avisos de visitas, devoluciones y «Necesito ayuda». La API usa SMTP.

| Variable (Render) | Para qué |
|---|---|
| `SMTP_HOST`, `SMTP_PORT` | Servidor y puerto (2525 en el plan gratuito de Render) |
| `SMTP_USER`, `SMTP_PASS` | Credenciales SMTP de Brevo |
| `MAIL_FROM` | Remitente; debe estar verificado en Brevo |
| `SOPORTE_CORREO`, `SOPORTE_NOMBRE` | Buzón de soporte |
| `APP_URL` | Base de los enlaces de los correos |

## ¿Qué límite tiene el plan gratuito?
300 correos al día, sin acumular lo no usado ([límites del plan Free](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan), consultado el 30-12-2026 a través del buscador sobre el dominio oficial, porque la página rechaza la lectura automática: confírmalo en el panel). La app limita además los avisos a soporte por hora (`AYUDA_AVISOS_MAX_HORA`).

Aparte, Render gratuito no permite salir por los puertos 25, 465 ni 587 ([Render](https://render.com/docs/free), 30-12-2026).

## ¿Cómo compruebo que funciona?
1. Pide «Olvidé mi contraseña» con una cuenta propia de prueba y comprueba que llega y que el enlace abre la web correcta.
2. Revisa el envío en el registro de Brevo.
3. Si no llega, busca `security.correo_fallido` en los registros de Render y sigue [fallas de correo](./fallas.md).
