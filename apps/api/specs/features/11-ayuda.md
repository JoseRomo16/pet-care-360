# Feature 11 — «Necesito ayuda» (solicitudes y bandeja del administrador)

Un cliente o un profesional con sesión escribe una solicitud de ayuda; el administrador la atiende desde una bandeja y responde dentro
de la app. Cada respuesta también llega por correo. Quien **no** puede iniciar sesión sigue escribiendo al correo de soporte que
muestra `/ayuda`. Migración **021**. Sin dependencias nuevas ni de pago: reutiliza el correo de soporte, `enviarUnaVez`
(`notificacion_enviada`) y `express-rate-limit`.

## Quién puede qué
| Acción | Cliente | Profesional | Administrador | Sin sesión |
|---|---|---|---|---|
| Crear | sí | sí | **no** (403) | 401 |
| Listar / ver | solo las suyas | solo las suyas | todas | 401 |
| Responder | suya, no cerrada | suya, no cerrada | cualquiera no cerrada | 401 |
| Cerrar | suya | suya | cualquiera; **las de «datos» solo si el equipo ya respondió** (409 `DATOS_SIN_RESPUESTA`) | 401 |
| Reabrir | 403 | 403 | sí | 401 |

El filtro «solo las suyas» sale de la **sesión**, nunca de un parámetro. Una solicitud ajena responde **404** (igual que una que no
existe: no revela que está). La persona nunca ve **qué** administrador respondió, solo «el equipo».

## Estados
`Abierta` (espera al equipo) → `Respondida` (espera a la persona) → `Cerrada`.
- El mensaje de la persona deja la solicitud `Abierta`; el del equipo, `Respondida`.
- Cerrar lo hacen la persona («Ya quedó resuelta»), el equipo o el sistema (cierre automático). Una cerrada **no admite mensajes**
  (409 `SOLICITUD_CERRADA`): hay que abrir otra. **Solo el administrador reabre** → vuelve a `Abierta`.
- **Cierre automático**: una `Respondida` que la persona no contesta en `AYUDA_AUTOCIERRE_DIAS` (14; 0 = nunca) se cierra sola
  (`cerrada_por = 'sistema'`). **«Mis datos personales» nunca se cierra sola.**
- Responder, cerrar y reabrir **bloquean la fila** (`SELECT … FOR UPDATE`): dos acciones a la vez se ordenan, nunca dejan un estado
  a medias. Lo escrito por una persona se serializa además con un bloqueo por persona (`pg_advisory_xact_lock`), para que los topes
  se cuenten exactos.
- Cerrar una ya cerrada y reabrir una abierta no son errores (devuelven lo que hay).
- **El administrador no cierra una de «Mis datos personales» que el equipo aún no respondió** (`primera_respuesta_en` nula): 409 `DATOS_SIN_RESPUESTA`
  («…el equipo aún no la ha respondido. Respóndela antes de cerrarla.»); en la web el botón «Cerrar solicitud» no aparece. **La persona sí puede cerrar la suya.**
  La comprobación se hace con la fila bloqueada: una respuesta y un cierre a la vez se ordenan (o responde y luego cierra, o el cierre se rechaza); nunca queda
  cerrada por el equipo sin respuesta.

## Categorías
`cita` Mi cita o visita · `pagos` Pagos · `cuenta` Mi cuenta · `datos` Mis datos personales · `app` Problema con la app · `otro` Otro.
Una cita relacionada (opcional) debe ser **de quien escribe**: del cliente (su mascota) o del profesional (su agenda); si no, 404.

## «Mis datos personales»: consulta o reclamo
La persona elige `tipo_datos`: **consulta** (10 días hábiles) o **reclamo** (15 días hábiles: corregir, actualizar, suprimir o
revocar), como dice la Política de datos (Ley 1581 de 2012, arts. 14 y 15). La API guarda el tipo y calcula `fecha_limite` con los
**días hábiles de Colombia** (lunes a viernes sin festivos de `utils/festivos.js`), contados desde el **día siguiente** al de recibo
(`utils/diasHabiles.js`).
- Plazo en las respuestas: `plazo { tipo, dias_plazo, fecha_limite, dias_habiles, nivel }`. `nivel`: `en_plazo`, **`por_vencer`**
  (quedan 3 días hábiles o menos, incluido «vence hoy»), **`vencida`** (pasó la fecha; el mismo día del límite aún está a tiempo),
  **`respondida`** (el equipo ya respondió por primera vez: el plazo deja de correr, trae `respondida_en`, y ya no es «por vencer» ni
  «vencida» aunque pase la fecha) o `cerrada` (ya no corre). `dias_habiles` es lo que queda, o el atraso en negativo (nulo en las dos últimas).
- En la bandeja van **primero** (por su fecha límite) **las que el equipo aún no ha respondido**; las ya respondidas **siguen en «por atender» hasta que
  alguien las cierre** (el plazo es legal y no se pierde de vista), con la alerta «Ya respondiste el [fecha]. Ciérrala si quedó resuelta». No se cierran solas.
- El **resumen** del administrador separa lo urgente de lo ya atendido: `datos_sin_responder` (con `datos_por_vencer` y `datos_vencidas`, que cuentan
  **solo** las sin responder) y `datos_respondidas` (por cerrar); `datos_abiertas` es la suma.
- **Topes propios**, más altos y aparte de los generales (no cuentan para los 3 abiertos ni los 5 por día; tampoco al revés):
  `AYUDA_DATOS_MAX_ABIERTAS` (10) y `AYUDA_DATOS_MAX_NUEVAS_DIA` (10). Al alcanzarlos, el error trae el correo de soporte como alternativa.
- Los **tres correos** de «datos personales» (a la persona al recibir, a soporte, y a la persona al responder) llevan **solo número, tipo
  (consulta o reclamo), plazo y enlace**: **ni el asunto que escribió la persona** (ni en el título del correo ni en el cuerpo), ni el texto del mensaje,
  ni el texto de la respuesta (se lee dentro de la app). El aviso a soporte tampoco lleva el nombre de la persona (se ve en la bandeja) y dice «a más
  tardar el [fecha]».

## Correos (todos transaccionales: no dependen de las preferencias del Perfil)
| Tipo (`notificacion_enviada.tipo`) | Destinatario | Cuándo | Contenido |
|---|---|---|---|
| `ayuda_recibida` | la persona | al crear la solicitud | «Recibimos tu solicitud #N»; en «datos» dice el tipo, el plazo legal y la fecha límite (sin el asunto) |
| `ayuda_aviso_soporte` | `SOPORTE_CORREO` (**«responder a» = la persona**) | solicitud nueva, o la persona escribe **después** de una respuesta del equipo | extracto de 300 caracteres y enlace a `/admin/ayuda/:id` (en «datos»: solo número, tipo, plazo y enlace). Si la persona escribe de nuevo mientras sigue `Abierta`, **no** hay otro correo |
| `ayuda_respuesta` | la persona («responder a» = buzón de soporte) | el equipo responde | el texto de la respuesta (salvo «datos»: solo aviso y enlace) |

`ocurrencia` = id del mensaje: un correo por mensaje, sin duplicados si se repite la llamada. Todo texto se **escapa** en el HTML.
Si el correo falla, la solicitud y la respuesta quedan guardadas y el aviso se libera (reintentable). Sin `SOPORTE_CORREO`
configurado no se avisa a soporte y todo lo demás funciona. Tope de avisos a soporte: `AYUDA_AVISOS_MAX_HORA` (30 por hora); lo que
sobra queda en la bandeja sin correo (cupo diario del proveedor de correo).

## Topes contra el abuso
Se cuentan **en la base** (sobreviven a los reinicios de Render) y se ajustan por variable de entorno (ver `.env.example`):
- Por persona: `AYUDA_MAX_ABIERTAS` (3 sin cerrar), `AYUDA_MAX_NUEVAS_DIA` (5 nuevas en 24 h), `AYUDA_MAX_MENSAJES_SOLICITUD` (20 mensajes
  de la persona por solicitud), `AYUDA_MAX_MENSAJES_DIA` (30 mensajes en 24 h; «datos» en su propio cubo). Al pasarlos: **429
  `LIMITE_SOLICITUDES`** con `details { tipo, correo_soporte }` y el correo en el mensaje. La respuesta del equipo no cuenta.
- Por IP: `ayudaLimiter` (`AYUDA_LIMITE_IP_MAX`, 10 cada 15 min) en crear y responder; el administrador no cuenta. 429 `DEMASIADAS_PETICIONES`.
- **Idempotencia**: la solicitud lleva `clave` (UUID que genera el navegador al abrir el formulario) y el mensaje una `clave` opcional.
  Repetir el envío (doble clic, reintento de red) devuelve **200 con la misma solicitud o mensaje**, sin contar de nuevo para los topes
  y sin otro correo. Por eso, **si alguien llega a un tope no pierde lo que escribió**: la API no guarda nada, y el mismo envío (misma
  clave) entra en cuanto se libera un cupo.
- Texto plano de hasta 120 (asunto) y 2.000 caracteres (mensaje), sin adjuntos. Se limpian los caracteres de control y las marcas
  invisibles; `<`, `&` y comillas **no** se tocan (se guardan tal cual y se escapan al mostrarlos). Sin HTML ni enlaces clicables en la pantalla.

## Retención (APAGADA por defecto)
`AYUDA_RETENCION_MESES` (solicitudes generales) y `AYUDA_RETENCION_DATOS_MESES` («datos personales») son los meses que se guardan las
**cerradas** antes de borrarlas. **Sin la variable (o en 0) no se borra nada**: no hay valor por defecto a propósito (los plazos los
define el propietario con su abogado; la propuesta es 12 y 24 meses). Nunca toca solicitudes abiertas ni respondidas. Borra la
solicitud, sus mensajes (`ON DELETE CASCADE`) y sus avisos enviados; la condición viaja en el propio `DELETE`, así que una reapertura a
la vez no se pierde. **Modo simulacro** (`npm run ayuda:mantenimiento -- --simulacro`, o `simulacro_ayuda: true` en el cuerpo de
`/internal/recordatorios`): **no modifica nada**: cuenta lo que cerraría el cierre automático y lo que borraría la retención (con 12 y 24 meses si no hay
variable). La prueba compara la base (solicitudes, mensajes y avisos) antes y después. El planificador de
recordatorios corre cada 30 min el cierre automático y la retención (si la retención está apagada, no hace nada).

## Datos personales que guarda
La cuenta de la persona (nombre, correo y teléfono se **leen** de la cuenta, no se copian), su rol, la categoría y el tipo de «datos»,
el asunto, los mensajes y la cita relacionada, las fechas y quién cerró. **No guarda** IP, dispositivo, adjuntos ni ubicación. Copias
fuera de la base: el correo recibido en el buzón de soporte (Gmail) y el registro del proveedor de correo (Brevo). La redacción
propuesta para la Política de datos está en `docs/legal/PROPUESTA_POLITICA_AYUDA.md` (no publicada, para el abogado).

## Rutas (`/api/v1/ayuda`, ver `api-contract.md`)
`GET /resumen` · `GET /solicitudes` · `POST /solicitudes` · `GET /solicitudes/:id` · `POST /solicitudes/:id/mensajes` ·
`POST /solicitudes/:id/visto` · `POST /solicitudes/:id/cerrar` · `POST /solicitudes/:id/reabrir` (solo administrador).

## Pruebas
`tests/ayuda.test.js` (creación, validación, permisos por rol, estados, correos, plazos con calendario conocido, bloqueo de fila, dos
acciones a la vez, topes, mantenimiento, migración 021 en un esquema temporal), `tests/ayuda_limites.test.js` (límite real por IP),
`tests/ayuda_correo.test.js` (correo caído) y `tests/dias_habiles.test.js`. E2E: `apps/web/e2e/ayuda.spec.ts`.
