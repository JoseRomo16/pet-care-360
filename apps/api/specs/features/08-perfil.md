# Feature: Configuración de la cuenta (perfil)

> Aplica a los tres roles. Todo opera sobre el usuario del token: no existe forma de leer o
> cambiar el perfil de otra persona. Los datos de contacto siguen en `PATCH /auth/me`
> (spec 07 §5).

## Foto de perfil
- La web recorta y reduce a un cuadrado de 256 px (WebP; JPEG si el navegador no codifica
  WebP) antes de enviar. Se guarda en `usuario_foto` (el despliegue serverless no tiene disco).
- La API acepta base64 en JSON, máximo 60 KB decodificados, y decide el tipo por los
  bytes (JPEG o WebP). Otro contenido → 422 `FOTO_NO_VALIDA`.
- Sin foto, la app muestra las iniciales.

## Contraseña
- Cambiarla exige la actual; la nueva cumple la política del registro y debe ser distinta.
  Fallo → 422 (nunca 401, que cerraría la sesión). Se anulan los enlaces de recuperación
  pendientes. Los JWT ya emitidos siguen vigentes hasta vencer.
- Las cuentas de Google no tienen contraseña utilizable: la crean con el enlace de
  recuperación (`/auth/forgot-password`), que demuestra el control del correo.

## Preferencias por rol
| Rol | Preferencias | Efecto |
|---|---|---|
| Cliente | `medio_pago_preferido` | Preselecciona el medio al contratar un plan. |
| Cliente | `correo_recordatorio_cita`, `correo_control_salud` | Solo se guardan: **aún no hay envío**. |
| Personal | `correo_agenda` | Solo se guarda: **aún no hay envío**. |
| Administrador | — | — |

Los correos transaccionales (activación, recuperación) no son desactivables. Cuando exista el
envío de avisos, debe respetar estas preferencias (sin fila = todo activo).

## Ficha profesional
El Personal ve (solo lectura) cargo, tarjeta, zona, empresa y estado; los edita el
Administrador (spec 07 §3).

## Privacidad
`GET /perfil/mis-datos` entrega en JSON los datos propios (cuenta, preferencias, mascotas,
citas, tratamientos, suscripciones, pagos, calificaciones), sin hashes (Ley 1581 de 2012).
