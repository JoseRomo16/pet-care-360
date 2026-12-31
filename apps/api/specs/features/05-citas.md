# Feature: Citas, tratamiento y calificación (RF-06, RF-07, RF-08, RF-12)

## Objetivo
Programar servicios a domicilio, seguir su ciclo de vida, registrar la atención
realizada y permitir que el cliente califique.

## Entidades
CITA (FK id_mascota, id_servicio, id_personal, id_suscripcion?, id_ruta?),
TRATAMIENTO (FK id_cita), CALIFICACION (FK id_cita UQ, id_usuario).

## Endpoints
`POST /citas`, `GET /citas`, `GET /citas/:id`, `PATCH /citas/:id/estado`,
`PATCH /citas/:id/reprogramar`, `POST /citas/:id/en-camino`, `POST /citas/:id/tratamiento`, `POST /citas/:id/calificacion`.

## Reglas de programación (POST /citas)
- La mascota debe pertenecer al cliente autenticado.
- El servicio debe estar `Activo`.
- Si `SERVICIO.requiere_veterinario = true`, el `id_personal` debe tener
  `cargo = Médico veterinario` → si no, 422 `REQUIERE_VETERINARIO`.
- Si `SERVICIO.categoria = 'Estética'` (baño, peluquería…), el `id_personal` debe tener
  `cargo = Estilista` → si no, 422 `REQUIERE_ESTILISTA`. La disponibilidad solo ofrece
  profesionales del cargo que exige el servicio.
- El personal no puede tener otra cita que se solape en fecha/hora
  (`[hora_inicio, hora_fin)`) **ni que lo deje con menos de `CITA_TRASLADO_MIN` (30) minutos entre el fin de una y el inicio de la otra**
  (en los dos sentidos) → 422 `CITA_SOLAPADA`. Las canceladas y «No atendida» no ocupan. El traslado no se suma a la duración que ve el
  cliente ni se exige tras la última visita del día. Una sola función (`utils/agenda.js`) lo decide en `disponibilidad`, `insertarReserva`,
  `profesionalParaHorario` y `aplicarACita` (pago aprobado tarde). Las citas existentes no se mueven, pero cuentan.
- **Cobertura:** `ciudad_atencion` (opcional; por defecto la del perfil) debe estar en `CIUDADES_COBERTURA` → si no, 422 `CIUDAD_SIN_COBERTURA`
  («Por ahora solo atendemos en Pasto»), también para el Administrador y antes de cobrar. Se guarda con el nombre oficial en `cita.ciudad_atencion`.
- **Anticipación:** el inicio debe estar a ≥ `CITA_ANTELACION_MIN` (120) minutos de ahora (hora de Bogotá; con 1:36 p. m. el primer horario es 4:00 p. m.;
  a la 1:30 p. m. en punto, 3:30 p. m.) → 422 `ANTICIPACION_INSUFICIENTE`. Solo el Administrador se la salta. Aplica a `POST /citas`,
  `POST /pagos/checkout-cita`, la disponibilidad y el NUEVO horario al reprogramar; **no** a `POST /pagos/checkout` (planes, sin horario) ni a un pago
  aprobado tarde (`aplicarACita`: si el horario ya no está libre —ocupado o sin traslado— se mantiene la devolución).
- **Capacidad:** con el traslado, un profesional hace como máximo 7 consultas o baños al día y 10 vacunaciones o desparasitaciones (antes 10 y 20).
- `hora_fin` se calcula SIEMPRE como `hora_inicio + SERVICIO.duracion_min`; si el cuerpo trae `hora_fin` se ignora. La visita debe caber en la jornada
  08:00–18:00 en pasos de 30 min (422 `HORARIO_FUERA_DE_JORNADA`), también en `POST /citas` y `POST /pagos/checkout-cita`.
- **El cliente debe enviar `id_suscripcion`** (cita cubierta por plan: consume una unidad del servicio; reglas y códigos `PLAN_VENCIDO`,
  `PLAN_SIN_USOS`, `SERVICIO_FUERA_DEL_PLAN`, `PLAN_FUERA_DE_VIGENCIA`, `SUSCRIPCION_INVALIDA` en `04-suscripciones.md`). Sin plan → 409
  `PAGO_REQUERIDO`: la atención se paga con `POST /pagos/checkout-cita`, que crea la cita en `Pendiente de pago`.
  El Administrador puede crear la cita de cualquier cliente sin cobro (`Programada`).
- Estado inicial `Programada` (con plan o por el administrador) o `Pendiente de pago` (compra individual, ver 04); `direccion_atencion` por defecto la del usuario.

## Ciclo de vida (PATCH /citas/:id/estado)
Transiciones válidas (ver api-contract). Quién puede:
- Cliente dueño: `Programada→Cancelada`, `Confirmada→Cancelada`.
- Personal asignado / Admin: `Programada→Confirmada`, `Confirmada→Realizada`,
  `Confirmada→No atendida`.
- Cualquier otra transición → 422 `ESTADO_INVALIDO`. `Pendiente de pago` no admite transiciones manuales (la resuelve el pago o su vencimiento).
- Cliente: cancela hasta `CITA_CANCELAR_ANTELACION_MIN` (120) minutos antes (422 `CANCELACION_TARDIA`; cuenta en minutos truncados: 9:00 sí, 9:01 no para las 11:00). Personal/Administrador cancelan con nota obligatoria (el cliente la ve); el Personal tampoco cancela una visita iniciada. Una vez pasado el inicio de la cita (fecha+hora, America/Bogota) el Cliente ya no puede cancelarla (422 `CITA_YA_INICIADA`); si la cancela el equipo, **nunca** hay devolución automática: se crea una devolución `Pendiente manual` (motivo «visita ya iniciada») para que el administrador decida.
- Cancelar con plan devuelve la unidad; cancelar una cita pagada crea la devolución (ver 04). La respuesta de la cancelación añade `plan_uso_devuelto` y `devolucion`.
  Dos cancelaciones simultáneas: una responde 200 y la otra 422 (fila bloqueada, estado releído).

## Reprogramar — PATCH /citas/:id/reprogramar
Body `{ fecha: 'YYYY-MM-DD', hora: 'HH:MM' }` (estricto). Roles: Cliente (solo citas de sus
mascotas; ajena → 404) y Administrador; Personal → 403.
- Solo citas `Programada` o `Confirmada` → si no, 422 `CITA_NO_REPROGRAMABLE`.
- Si faltan menos de `CITA_REPROGRAMAR_ANTELACION_MIN` minutos (defecto 120) para el inicio
  actual → 422 `REPROGRAMACION_TARDIA`.
- Pasado `reprogramable_hasta`, la web de la administración no ofrece «Reprogramar»: dice que puede cambiar de profesional o cancelar (con la
  visita empezada, solo cancelar). La regla de la API no cambia.
- Con un plan pagado en el otro modo de pago, ni la web del cliente ni la de la administración ofrecen «Reprogramar»: lo explican y dejan
  cancelar (`plan.otro_modo`).
- El nuevo inicio debe ser posterior a ahora (422 `FECHA_INVALIDA`), distinto del actual
  (422 `HORARIO_SIN_CAMBIOS`) y caer en la jornada 08:00–18:00 en pasos de 30 min, terminando
  antes del cierre (422 `HORARIO_FUERA_DE_JORNADA`). Servicio inactivo → 422 `SERVICIO_INACTIVO`.
- El nuevo horario también debe cumplir la anticipación mínima (422 `ANTICIPACION_INSUFICIENTE`; el Administrador se la salta) y el traslado.
  La web abre el selector en el día actual de la cita, no en «hoy».
- Se conservan mascota, servicio, dirección, ciudad, suscripción y pago (no hay devolución). Con plan, la nueva fecha no puede pasar de `fecha_fin` (422 `PLAN_FUERA_DE_VIGENCIA`). Profesional: el mismo si está libre
  en el nuevo horario; si no, el elegible libre con menos citas ese día (como `disponibilidad`);
  ninguno libre → 422 `HORARIO_NO_DISPONIBLE`. La propia cita no cuenta como ocupación.
- `Confirmada` vuelve a `Programada` (hay que reconfirmar). `en_camino_desde` y
  `llegada_estimada` pasan a `null`. Responde la cita (forma de `POST /citas`).
- Concurrencia: transacción con `pg_advisory_xact_lock` por fecha (el mismo bloqueo que usa
  `POST /citas`) y `SELECT … FOR UPDATE` de la cita.
- Avisos y deduplicación: ver `09-notificaciones.md`.
- No se valida que la misma mascota tenga dos citas simultáneas (tampoco `POST /citas`).

## Lectura (GET /citas)
- **Cliente:** solo citas de sus mascotas.
- **Personal:** citas donde es el `id_personal` asignado (su agenda).
- **Administrador:** todas (sin las `Pendiente de pago`, salvo `?estado=Pendiente de pago`). Filtros opcionales `?estado=&fecha=`.
- `GET /citas/:id` añade `plan` (`{id_suscripcion,nombre}` o `null`), `cobro` (pago aprobado: valor, referencia, `devolucion_si_cancela`, `devolucion_metodo`) y `devolucion`.
  El Personal no ve las `Pendiente de pago` (404).

## En camino con llegada estimada — POST /citas/:id/en-camino
Sin GPS: el profesional declara cuántos minutos estima tardar.
- Solo rol Personal y solo el profesional asignado (otro profesional → 404, Cliente y
  Administrador → 403).
- Body `{ minutos }`, entero 5..120 (zod) → si no, 400 `VALIDATION_ERROR`.
- La cita debe estar `Confirmada` → si no, 422 `ESTADO_INVALIDO`.
- `cita.fecha` debe ser hoy en America/Bogota → si no, 422 `FECHA_NO_ES_HOY`.
- Fija `en_camino_desde = now()` y `llegada_estimada = now() + minutos`. Llamarlo de
  nuevo actualiza ambos (nueva estimación). Responde la cita como `GET /citas/:id`.
- `GET /citas` y `GET /citas/:id` incluyen `en_camino_desde` y `llegada_estimada`
  (ISO-8601 o `null`) para todo rol que ya lee la cita (el cliente, en las suyas).
- Al pasar la cita a `Realizada`, `No atendida` o `Cancelada` ambos campos se ponen en
  `null`: el aviso solo tiene sentido mientras la cita sigue Confirmada.

## Roles conectados (QA PR C)
Lo que hace cada rol se ve en los otros dos.
- **P2‑1 · comprobante:** tras pagar, la cita queda `Programada`: el título dice «Pago recibido: tu cita está programada» (o «confirmada» solo si `estado_cita` ya lo es) y que el cliente será avisado cuando el profesional la confirme. `GET /pagos` trae `profesional`.
- **P2‑2 · avisos:** al pasar a `Confirmada` el cliente recibe «{Profesional} confirmó tu visita» (respeta `correo_recordatorio_cita`; una vez por confirmación). Al pasar a `Realizada` recibe **un** correo con el resumen y la invitación a calificar (una sola vez por cita, no depende de que se registre el tratamiento; el detalle de lo hecho queda en la app). Reprogramar o cambiar de profesional libera el aviso de confirmación.
- **P2‑3 · «No puedo atenderla»:** `POST /citas/:id/no-puedo { motivo }` (ver contrato). No cambia el estado, no avisa al cliente y no libera el horario: la administración decide. El aviso se retira al confirmar, reprogramar o cambiar de profesional (era de ese horario). La agenda del profesional muestra «Avisaste que no puedes atenderla» con su motivo; el panel muestra el chip «Avisó que no puede» y una alerta en el detalle. **Solo antes de la hora de inicio:** con la visita ya empezada la API responde 422 `CITA_YA_INICIADA` y la web oculta el botón (lo mismo vale para «Cambiar profesional»). Cada aviso nuevo (tras reasignar, reprogramar, confirmar o retirar el aviso) vuelve a llegar a la administración.
- **Retirar el aviso («Sí puedo atenderla» / «Retirar aviso»):** `POST /citas/:id/retirar-aviso` (ver contrato). Una visita **Confirmada** no tiene botón «Confirmar», así que el aviso no tenía salida; ahora el profesional asignado («Sí puedo atenderla», en su agenda) o la administración («Retirar aviso», en el detalle de la cita) lo retira. Limpia `no_puede_motivo` y `no_puede_en`; **no cambia el estado ni el profesional y no manda correo a nadie** (el cliente nunca supo del aviso). Solo con aviso activo (si no, 409 `SIN_AVISO`), visita Programada o Confirmada y **antes de la hora de inicio** (422 `CITA_YA_INICIADA`; la web oculta el botón). Los textos cambian según el estado: en Programada se puede confirmar o retirar; en Confirmada solo retirar.
- **P2‑4 · agendar y cambiar de profesional (Administrador):** «Nueva cita» busca la mascota (`GET /mascotas/buscar`), elige servicio y horario libre y usa `POST /citas` como Administrador (**sin cobro**: cortesías o atenciones cobradas fuera de la plataforma). «Cambiar profesional» usa `GET /citas/:id/profesionales` y `PATCH /citas/:id/profesional`. Dos cambios simultáneos: uno gana y el otro recibe 422 `CITA_MODIFICADA` o `PROFESIONAL_NO_DISPONIBLE`.
- **Reasignación en medio de una acción:** el profesional se autoriza al abrir la visita; si la administración se la pasa a otro justo mientras él confirma, cierra, cancela, avisa «en camino» o «no puedo», la acción se comprueba otra vez dentro de la transacción (o atada a `id_personal` en el `UPDATE`) y responde 404: para él la visita ya no existe y no la toca.
- **P2‑5 · panel completo:** `GET /citas` (Administrador) trae `cliente`; el detalle muestra profesional y cargo, cobertura (plan y su uso) o pago (valor, medio, referencia), devolución y calificación. Una cita creada por el administrador dice «Sin cobro registrado».
- **P2‑7 · quién recibe visitas:** un profesional es **asignable** si su ficha está `Disponible` y, si tiene cuenta, la cuenta está activada y activa (`personal/asignable.js`). Los invitados que aún no activan no aparecen en el catálogo (`atendible`), ni en la disponibilidad, ni como opción al agendar o cambiar. Las fichas sin cuenta siguen siendo asignables mientras estén `Disponible`.

## Tratamiento (RF-08) — POST /citas/:id/tratamiento
- Solo el Personal asignado (o Admin). Acceso del Personal: ver `06-personal.md`.
- La cita debe estar `Realizada` → si no, 422 `ESTADO_INVALIDO`.
- Crea TRATAMIENTO con tipo, descripción y datos clínicos opcionales.
- `peso_kg` opcional (número > 0, ≤ 200, máx. 2 decimales): queda en el tratamiento y,
  en la misma transacción, actualiza `MASCOTA.peso_kg` (peso actual). Alimenta la curva
  de peso de `GET /mascotas/:id/historial` (ver `02-mascotas.md`).
- `proximo_control` opcional: debe ser posterior a la fecha de la cita → si no, 400 `VALIDATION_ERROR` (no se guarda nada).

## Calificación (RF-12) — POST /citas/:id/calificacion
- Solo el Cliente dueño de la mascota de la cita.
- La cita debe estar `Realizada`.
- `puntaje` entero 1..5. Una cita se califica **una sola vez** (UQ) →
  segundo intento 422 `YA_CALIFICADA`.

## Historial del profesional (QA P3‑9) — GET /citas/historial
- Solo Personal; su `id_personal` sale de la sesión, así que nadie ve el de otro. `?page` (≥ 1) y `?limit` (1‑50, por defecto 20) estrictos: cualquier otro valor → 400.
- `resumen`: visitas `Realizada` y promedio de calificación con su cantidad (sobre todas sus citas, no solo la página).
- `data`: visitas `Realizada` y `No atendida` (con su `motivo`), de la más reciente a la más antigua, con la calificación y el comentario del cliente si los dejó.
  No trae ningún dato del cliente: ni nombre, ni correo, ni teléfono. Las canceladas no son visitas atendidas y no figuran.
- La web lo muestra en «Historial» (menú del profesional): cifras arriba, la lista y paginación.

## Escenarios de aceptación

**CP-05 — Programar cita (feliz):** cliente con mascota propia y servicio activo →
201 con cita `Programada`.

**Servicio que requiere veterinario:** `id_personal` no veterinario → 422
`REQUIERE_VETERINARIO`.

**Servicio de Estética:** `id_personal` que no es estilista → 422 `REQUIERE_ESTILISTA`.

**Solapamiento:** personal con cita que se cruza en horario → 422 `CITA_SOLAPADA`.

**Traslado (30 min):** con una visita de 9:00 y una vacunación (20 min) de 9:00 a 9:20, la siguiente cita del mismo profesional empieza a las 10:00; con
una consulta (40 min) a las 10:30; con un baño (60 min) a las 10:30. Con una visita a las 9:00 no se ofrece una consulta a las 8:00 (terminaría a las
8:40). Otro profesional libre puede tomar el horario. Dos reservas simultáneas no pueden dejar menos de 30 minutos.

**Cobertura y anticipación:** ciudad fuera de cobertura → 422 `CIUDAD_SIN_COBERTURA` y no se crea cita ni pago; con menos de 2 horas → 422
`ANTICIPACION_INSUFICIENTE` y no se crea cita ni pago; el Administrador se salta solo las 2 horas.

**CP-06 — Registrar tratamiento:** cita `Realizada` + personal asignado → 201 y el
tratamiento queda ligado a la cita; si la cita no está `Realizada` → 422.

**En camino:** profesional asignado, cita Confirmada de hoy, `minutos: 15` → 200 con
`llegada_estimada = en_camino_desde + 15 min`; repetir con 40 actualiza. Cita Programada →
422 `ESTADO_INVALIDO`; cita de otro día → 422 `FECHA_NO_ES_HOY`.

**Peso:** tratamiento con `peso_kg` → `MASCOTA.peso_kg` queda con ese valor.

**CP-07 — Calificar atención:** cita `Realizada` del cliente → 201; segundo intento
sobre la misma cita → 422 `YA_CALIFICADA`.

**CP-08 — Protección por rol:** un cliente no ve ni modifica citas de otro cliente
(404/403 según corresponda).

## Visita segura (QA PR A)
- **P1‑1** `GET /citas/:id` expone a Personal/Administrador `mascota.condiciones_medicas`, `sexo`, `fecha_nacimiento`, `esterilizado`
  aunque el cliente haya retirado `datos_mascota`; un profesional ajeno recibe 404. La web las muestra arriba de las acciones y en el formulario de tratamiento («Sin condiciones registradas» si no hay).
- **P1‑2** `GET /citas?desde=&hasta=`; la Agenda del profesional muestra 14 días (+ayer) con marca de los días con visitas, «Por confirmar» (todas las Programadas) y «Próximas».
- **P1‑5 / §6.2** Realizada desde la hora de inicio; «No atendida» solo tras la espera y con nota; motivos y excepciones (`PATCH /citas/:id/no-atendida`), extensión de plan (`PATCH /citas/:id/extender-plan`). Todo detrás de `POLITICA_NO_ATENDIDA_ACTIVA` (activa por defecto; `false` = interruptor de emergencia: ver DEPLOYMENT.md).
- **Datos** (migración 016): `cita.motivo_no_atendida|nota_no_atendida|excepcion_devolucion|excepcion_por|excepcion_en|excepcion_motivo|motivo_cancelacion`; `suscripcion.extension_por|extension_en|extension_motivo`.
