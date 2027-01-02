---
id: cliente-cancelar-reprogramar
titulo: ¿Hasta cuándo puedo cancelar o reprogramar una cita y qué pasa con mi pago o mi plan?
audiencia: [cliente]
visibilidad: publica
temas: [cancelar, cancelación, reprogramar, cambiar horario, cancelación tardía, plan, devolución, emergencia]
errores: [CANCELACION_TARDIA, REPROGRAMACION_TARDIA, CITA_NO_REPROGRAMABLE, CITA_YA_INICIADA, ANTICIPACION_INSUFICIENTE, HORARIO_NO_DISPONIBLE, PLAN_FUERA_DE_VIGENCIA, FORMULA_VIGENTE]
fuentes:
  - apps/api/specs/features/05-citas.md
  - apps/api/specs/features/04-suscripciones.md
  - apps/web/src/pages/cliente/Citas.tsx
  - apps/web/src/components/ReprogramarCita.tsx
  - apps/web/src/lib/devoluciones.ts
  - apps/web/src/pages/legal/Terminos.tsx
revisado: 2027-01-01
---

## ¿Hasta cuándo puedo cancelar o reprogramar una cita?
Puedes cancelar o reprogramar desde la app hasta un límite antes de la hora de inicio de la visita. La hora exacta de tu cita la ves en su detalle («Puedes cancelar o reprogramar hasta…») y también al reservar, antes de confirmar. Si el límite es hoy verás solo la hora; si es otro día, también la fecha. Pasado ese límite, la app ya no permite cancelar ni reprogramar: el profesional ya está organizando su ruta.

Solo se pueden cancelar o reprogramar las citas que están «Programada» o «Confirmada».

Si el veterinario ya emitió la fórmula de esa visita, no se puede cancelar ni reprogramar: la app te lo dice. Primero el veterinario debe anularla; escríbele a soporte desde «Necesito ayuda».

## ¿Cómo cancelo una cita?
1. Entra a «Citas» y abre la cita.
2. Toca «Cancelar cita». La app te dice qué pasará con tu pago o con el uso de tu plan.
3. Confirma con «Cancelar cita». Si prefieres no hacerlo, toca «Conservar cita».

Cancelar libera el horario para otra persona y no se puede deshacer. Al terminar, la app te confirma qué quedó registrado («Cita cancelada. Se te devolvió 1 uso de tu plan» o «Cita cancelada. Registramos tu devolución»).

## ¿Qué pasa con mi dinero o con mi plan si cancelo a tiempo?
- **Si la cita estaba cubierta por un plan:** el uso vuelve a tu plan mientras el plan siga vigente. No se devuelve dinero, porque no se cobró nada aparte.
- **Si pagaste la atención por separado:** se registra la devolución del valor pagado. Cómo se hace y cuánto tarda: ver el artículo de devoluciones.
- **Si la cita estaba «Pendiente de pago»:** no se cobró nada, así que no hay nada que devolver. No tiene botón para cancelar: si no pagas, el horario se libera cuando se cumple la hora límite.

## ¿Cómo reprogramo una cita?
1. Entra a «Citas», abre la cita y toca «Reprogramar».
2. En «Reprogramar cita», elige el nuevo día y la nueva hora entre los horarios que muestra la app.
3. Toca «Confirmar nuevo horario». Ese botón queda fijo en la parte de abajo de la ventana. Si te arrepientes, toca «Conservar horario».

Al reprogramar conservas tu pago o el uso de tu plan para el nuevo horario: no se devuelve nada. El nuevo horario debe cumplir la misma anticipación mínima que al reservar y, si la cita es con plan, no puede pasar de la fecha en que el plan vence. Si el mismo profesional no está libre en el nuevo horario, la app te asigna otro profesional disponible; si ninguno está libre, no te deja reprogramar a esa hora.

Si tu cita estaba «Confirmada», al reprogramarla vuelve a «Programada» y el profesional debe confirmarla otra vez.

## ¿Qué hago si ya pasó el límite y tengo una emergencia?
En el detalle de la cita, la app dice que ya no puedes cancelar ni reprogramar desde ahí y te ofrece escribirnos. Toca «escríbenos desde la app» (se abre «Necesito ayuda» con tu cita ya relacionada) y cuéntanos qué pasó. Una persona de la administración revisa tu caso y decide si corresponde cancelar la visita y devolverte el valor o el uso. El asistente no decide ni promete devoluciones.

## ¿Qué pasa si la cancelación la hace el profesional o la administración?
Si el profesional o la administración cancela la visita antes de que empiece, se te devuelve el valor pagado o el uso del plan, y la app te muestra el motivo. Puedes programar otra cita en el horario que prefieras.

## ¿Puedo cancelar una cita que ya empezó?
No. Una vez pasada la hora de inicio, la cita ya no se puede cancelar desde la app. Si hubo un problema, escríbenos desde «Necesito ayuda».
