---
id: tecnico-google
titulo: ¿Cómo está configurado el inicio de sesión con Google?
audiencia: [tecnico]
visibilidad: interna
temas: [Google, inicio de sesión, client id, orígenes, consentimiento]
errores: [GOOGLE_NO_CONFIGURADO, GOOGLE_TOKEN_INVALIDO]
fuentes:
  - apps/api/src/modules/auth/google.js
  - apps/api/src/config/env.js
  - DEPLOYMENT.md
revisado: 2026-12-30
---

## ¿Qué hace y con qué se configura?
Permite «Continuar con Google»: la web obtiene la credencial de Google y la API la verifica. Es opcional; el correo y la contraseña siguen funcionando.

- `GOOGLE_CLIENT_ID` en la API y `VITE_GOOGLE_CLIENT_ID` en la web: el mismo identificador (no es un secreto). El de la web exige redesplegar.
- En Google Cloud Console, un cliente de tipo «Aplicación web» con la dirección de la web en «Orígenes autorizados de JavaScript».

## ¿Qué límites tiene?
No se usa un plan de pago. La app pide solo nombre, correo y perfil. Con esos permisos básicos, la documentación de Google indica que no aplican las restricciones de usuarios de prueba; el tope de 100 usuarios se describe para aplicaciones sin verificar que piden permisos sensibles ([audiencia de la app](https://support.google.com/cloud/answer/15549945) e [identificador de cliente](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), consultados el 30-12-2026). Revisa en la consola el estado de publicación y la marca (nombre, logo, enlace de privacidad).

## ¿Cómo compruebo que funciona?
Abre la web publicada, pulsa «Continuar con Google» con una cuenta propia y comprueba que entra.

| Síntoma | Qué revisar |
|---|---|
| No aparece el botón | `VITE_GOOGLE_CLIENT_ID` y que la web se haya redesplegado |
| Google rechaza el origen | La dirección exacta en «Orígenes autorizados» |
| `GOOGLE_NO_CONFIGURADO` | `GOOGLE_CLIENT_ID` en la API |
| `GOOGLE_TOKEN_INVALIDO` | Que API y web usen el mismo identificador |
