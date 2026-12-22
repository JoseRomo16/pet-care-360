# Feature 09 — Notificaciones por correo

Hace efectivas las preferencias de Perfil (spec 08): `correo_recordatorio_cita`,
`correo_control_salud` (Cliente) y `correo_agenda` (Personal). Sin fila de preferencias = activas.
Los correos de cuenta (activación, recuperación) y de seguridad no son opcionales y no pasan por aquí.

## Avisos
| Tipo (`notificacion_enviada.tipo`) | Destinatario | Preferencia | Cuándo |
|---|---|---|---|
| `cita_programada` | Cliente | recordatorio_cita | al agendar |
| `cita_programada_personal` | Personal (con cuenta) | agenda | al asignarle una cita |
| `cita_cancelada` / `_personal` | la otra parte (quien cancela no recibe) | recordatorio_cita / agenda | al pasar a Cancelada |
| `cita_en_camino` | Cliente | recordatorio_cita | `PATCH /citas/:id/en-camino`; una vez por cita (repetir solo actualiza la llegada) |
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
- Un fallo de correo nunca rompe la acción principal (agendar, cancelar, en camino).
- Cada correo lleva el enlace a `/cliente/perfil` (o `/personal/perfil`) para gestionar preferencias.

## Planificador
- `POST /api/v1/internal/recordatorios` — cabecera `X-Cron-Secret` (o `Authorization: Bearer`) = `CRON_SECRET`,
  comparación en tiempo constante. Sin `CRON_SECRET` configurado → 404. Secreto incorrecto → 401.
  Cuerpo opcional `{ "limite": n }` (1–500 por tipo, defecto 100). Respuesta: conteos `enviados`/`fallidos` por tipo.
- `npm run recordatorios` (local). `.github/workflows/recordatorios.yml`: cada 30 min + manual
  (secretos `API_URL`, `CRON_SECRET`). El cron de GitHub no es exacto (retrasos de minutos a ~1 h, disparos omitidos).
