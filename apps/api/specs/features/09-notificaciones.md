# Feature 09 — Notificaciones por correo

Hace efectivas las preferencias de Perfil (spec 08): `correo_recordatorio_cita`,
`correo_control_salud` (Cliente) y `correo_agenda` (Personal). Sin fila de preferencias = activas.
Los correos de cuenta (activación, recuperación) y de seguridad no son opcionales y no pasan por aquí.

## Avisos
| Tipo (`notificacion_enviada.tipo`) | Destinatario | Preferencia | Cuándo |
|---|---|---|---|
| `cita_programada` | Cliente | recordatorio_cita | al agendar con plan; en una compra individual, **solo cuando el pago se aprueba** (una cita `Pendiente de pago` no genera avisos ni recordatorios) |
| `cita_programada_personal` | Personal (con cuenta) | agenda | al asignarle una cita |
| `cita_cancelada` / `_personal` | la otra parte (quien cancela no recibe) | recordatorio_cita / agenda | al pasar a Cancelada |
| `cita_reprogramada` | Cliente (solo si reprograma el Administrador) | siempre (cambio transaccional: ignora recordatorio_cita; exige cuenta activa y verificada) | `PATCH /citas/:id/reprogramar` |
| `cita_reprogramada_personal` | Personal (con cuenta) | agenda | al reprogramar (cliente o admin) |
| `cita_reprogramada_liberada` | Personal anterior, si hubo reasignación | agenda | su horario original queda libre (usa la plantilla de cita cancelada) |
| `cita_en_camino` | Cliente | recordatorio_cita | `PATCH /citas/:id/en-camino`; una vez por cita (repetir solo actualiza la llegada) |
| `cita_confirmada` | Cliente | recordatorio_cita | el profesional (o el administrador) pasa la cita a `Confirmada`; una vez por confirmación |
| `cita_realizada` | Cliente | recordatorio_cita | la cita pasa a `Realizada`: resumen e invitación a calificar; una vez por cita |
| `profesional_no_puede` | `ADMIN_AVISOS_CORREO` (si existe) | — (aviso operativo) | `POST /citas/:id/no-puedo`; un correo por aviso (`ocurrencia` = instante del aviso: uno nuevo tras reasignar, reprogramar, confirmar o retirar el aviso sí llega; el doble clic no lo duplica; retirar el aviso no manda ningún correo); el motivo se escapa en el correo |
| `cita_profesional_cambiado` | Cliente | siempre (cambia quién llega a su casa) | `PATCH /citas/:id/profesional`; además el **nuevo** profesional recibe `agendaNueva`; `ocurrencia` = instante del cambio |
| `cita_profesional_liberada` | Profesional anterior | agenda | su horario queda libre tras el cambio |
| `cita_recordatorio_24h` | Cliente | recordatorio_cita | cita Programada/Confirmada que empieza en (3 h, 24 h] |
| `cita_recordatorio_2h` | Cliente | recordatorio_cita | cita que empieza en (0, 2 h] |
| `vacuna_recordatorio` / `control_recordatorio` | Cliente | control_salud | `tratamiento.proximo_control` a 7–2 días (hito `7d`), 1 día (`1d`) y el mismo día (`0d`) |

Reglas:
- Recordatorios de cita solo si la cita se creó antes del inicio de la ventana (si no, la confirmación basta).
- Salud: solo mascota Activa y propietario Activo con correo verificado; un tratamiento posterior del mismo tipo
  (misma mascota) reemplaza el `proximo_control` anterior; solo se envían entre 07:00 y 20:00 (America/Bogota).
  Vacuna = `tipo_tratamiento` o servicio con «vacun» (igual que el historial).
- Todo horario se calcula en America/Bogota. El cron externo puede retrasarse: las ventanas lo toleran.

## Idempotencia y fallos
- `notificacion_enviada` (migración 010) es única por `(id_usuario, tipo, id_entidad, ocurrencia)`. El aviso se
  reclama antes de enviarse; si el envío falla, la reclamación se libera y se reintenta en la siguiente ejecución.
  `ocurrencia`: `fecha hora` de la cita (recordatorios) o `hito:fecha` (salud); `1` en los demás.
- Al reprogramar se borran en la misma transacción las filas de `notificacion_enviada` de esa cita con tipo
  `cita_recordatorio_24h/2h`, `cita_confirmada`, `cita_en_camino(_personal)` y `cita_reprogramada*`: los recordatorios y el aviso
  «en camino» del nuevo horario se envían de nuevo; los de la fecha anterior no (las consultas usan la fecha vigente).
  `ocurrencia` de `cita_reprogramada*` = `nuevo`. Si la cita se reprograma dentro de las 24 h previas y ya cumplía la
  regla de creación, el recordatorio de 24 h puede salir enseguida del siguiente cron.
- Un fallo de correo nunca rompe la acción principal (agendar, cancelar, en camino).
- Cada correo lleva el enlace a `/cliente/perfil` (o `/personal/perfil`) para gestionar preferencias.

## Planificador
- `POST /api/v1/internal/recordatorios` — cabecera `X-Cron-Secret` (o `Authorization: Bearer`) = `CRON_SECRET`,
  comparación en tiempo constante. Sin `CRON_SECRET` configurado → 404. Secreto incorrecto → 401.
  Cuerpo opcional `{ "limite": n }` (1–500 por tipo, defecto 100). Respuesta: conteos `enviados`/`fallidos` por tipo.
- `npm run recordatorios` (local). `.github/workflows/recordatorios.yml`: cada 30 min + manual
  (secretos `API_URL`, `CRON_SECRET`). El cron de GitHub no es exacto (retrasos de minutos a ~1 h, disparos omitidos).
- Si fallan la liberación de reservas, la conciliación o el mantenimiento de ayuda, los recordatorios salen igual (el campo queda en `null`).
- El workflow termina en **rojo** si `devoluciones`, `ayuda` o `reservasLiberadas` son `null`, o si fallan todos los correos de la pasada (dos o
  más, sin ninguno enviado). Unos pocos correos fallidos o devoluciones sin respuesta de Wompi solo **advierten**. El registro muestra cifras, nunca
  la respuesta (`.github/scripts/revisar-recordatorios.mjs`).

## Devoluciones (transaccionales: se envían siempre, sin preferencia)
| Tipo | Destinatario | Cuándo |
|---|---|---|
| `devolucion_solicitada` | Cliente | al cancelar una cita pagada (texto distinto si es automática por la pasarela o manual) |
| `devolucion_procesada` | Cliente | cuando la devolución queda `Procesada` (anulación en la pasarela —confirmada por la respuesta, por una consulta a Wompi, por el webhook o por la conciliación— o marcada por el administrador); **una sola vez** aunque varios procesos la cierren |

## Inasistencia y cancelación (QA PR A)
- `cita_no_atendida` (transaccional, se envía siempre): explica el motivo, si se devuelve o descuenta, y cómo pedir revisión (escribir desde «Ayuda»; el correo no se responde: ver «Responder a los correos»).
- Confirmación y recordatorio de 24 h incluyen hasta cuándo puede cancelar o reprogramar desde la app; la confirmación avisa si se reservó con poco margen y, con la política activa, que alguien debe recibir al profesional (15 min de espera). El plazo va siempre con la fecha completa (nunca «hoy», «mañana» ni la hora sola): el correo puede leerse otro día.
- `cita_cancelada` incluye el motivo cuando cancela el equipo. Aviso al administrador por plan vencido solo si existe `ADMIN_AVISOS_CORREO`.
- `devolucion_solicitada` / `devolucion_procesada` usan texto neutro («por tu cita»): la devolución puede venir de una cancelación a tiempo, de la cancelación del equipo, de «Profesional no asistió» o de una excepción.
- La confirmación solo incluye el aviso «alguien reciba al profesional (N minutos de espera)» con la política de inasistencia activa.

## Responder a los correos (regla única)
Esta es la única regla vigente; los demás documentos la citan y no la repiten con otras palabras. Es la que cumple el código (`src/mail/plantillas.js`, `transporte.js`, `soporte.js`) y la fija `tests/notificaciones.test.js` («ningún aviso pide responder a este correo»).
- **Los correos que recibe un cliente o un profesional son automáticos y no se responden.** El pie de cada uno dice «Este es un mensaje automático; no respondas a este correo» y ningún aviso pide responderlo.
- **Para escribir al equipo**, la persona usa **«Necesito ayuda» dentro de la app** (la respuesta la ve allí y también le llega por correo). Quien no puede iniciar sesión usa el correo de contacto que muestra `/ayuda`.
- **Detalle técnico (no es una promesa):** el encabezado «Responder a» de esos correos es el buzón de soporte (`SOPORTE_CORREO`; si no está configurado no se pone), para que una respuesta accidental no se pierda en una dirección sin dueño. Ningún texto le ofrece a la persona ese camino ni promete que se lea.
- **El aviso que recibe el equipo** («Necesito ayuda» nueva) lleva como «Responder a» a la persona, para poder escribirle; la respuesta oficial se da en la bandeja de la app.
