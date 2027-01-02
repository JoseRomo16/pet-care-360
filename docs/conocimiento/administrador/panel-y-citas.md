---
id: administrador-panel-y-citas
titulo: ¿Cómo manejo el Panel y las citas?
audiencia: [administrador]
visibilidad: interna
temas: [panel, citas, reprogramar, cambiar profesional, cancelar, no atendida, plan]
errores: [CITA_NO_REASIGNABLE, CITA_YA_INICIADA, CITA_MODIFICADA, YA_DEVUELTA, PRODUCCION_LIQUIDADA, MOTIVO_REQUERIDO, FORMULA_VIGENTE]
fuentes:
  - apps/api/specs/features/05-citas.md
  - apps/web/src/pages/admin/Panel.tsx
  - apps/web/src/pages/admin/NuevaCita.tsx
revisado: 2027-01-01
---

## ¿Qué muestra el Panel y qué hago con cada cifra?
El **Panel** muestra visitas por atender y de hoy, profesionales disponibles, devoluciones por resolver, ingresos de hoy y solicitudes de ayuda. Cada cifra abre su sección. Atiende primero las solicitudes de datos personales vencidas o por vencer y las visitas de hoy con la marca «Avisó que no puede».

## ¿Cómo agendo una visita para un cliente?
En **Citas**, pulsa **Nueva cita**: busca la mascota, elige el servicio, el día y la hora. La fecha propuesta nunca es un festivo y, una vez elegida la hora, no cambia sola. No genera cobro: úsala para cortesías o atenciones ya cobradas por fuera. Puedes saltarte la anticipación mínima, pero no la cobertura, los festivos ni el traslado entre visitas.

## ¿Cómo reprogramo o cambio de profesional?
Abre la cita. **Reprogramar** cambia día y hora sin devolver dinero; la cita vuelve a «Programada» y, si el profesional no está libre en el nuevo horario, la app asigna otro. Cuando falta poco para la visita ya no se puede reprogramar, tampoco desde la administración: en lugar del botón, la app dice que puedes cambiar de profesional o cancelar (con la visita empezada, solo cancelar). Una cita cubierta por un plan pagado en otro modo de pago (de prueba o real) tampoco se puede reprogramar: en lugar del botón, la app lo explica. **Cambiar profesional** solo ofrece a quienes pueden tomarla; la cita vuelve a «Programada» y se avisa al cliente y a los dos profesionales. Con la visita empezada ya no se puede cambiar de profesional.

## ¿Qué hago cuando un profesional avisa que no puede?
Abre la cita, lee el motivo y elige **Cambiar profesional** o **Cancelar cita**. El cliente todavía no sabe nada. Si el profesional sí puede, pulsa **Retirar aviso** (confirmar una cita «Programada» también retira el aviso). Con la visita empezada ya no se cambia de profesional ni se retira el aviso.

## ¿Cómo cancelo una cita?
Pulsa **Cancelar cita** y escribe el motivo: el cliente lo ve. Lee en el diálogo el efecto sobre el pago o el plan antes de confirmar. Si la visita ya empezó no hay devolución automática: si estaba pagada, queda una «Pendiente manual» para que decidas.

## ¿Cómo registro que no se atendió?
Desde la hora de inicio, en la cita, pulsa **El cliente no estuvo** (solo con la cita «Confirmada»; no se devuelve el pago y el uso del plan se descuenta) o **El profesional no asistió** (con la cita «Programada» o «Confirmada»; se devuelve el pago o el uso y se avisa al cliente). La nota es obligatoria.

## ¿Cómo corrijo una «No atendida» o autorizo una excepción?
En la cita usa **El profesional sí faltó** o **Autorizar excepción (devolver)** y escribe la razón. Se devuelve una sola vez y queda registrado a tu nombre. Si esa visita ya se pagó al profesional, la app no la cambia.

## ¿Cómo amplío un plan que venció con un uso devuelto?
Si la cita muestra que el plan venció, pulsa **Ampliar vigencia**, elige la fecha y escribe el motivo.

## ¿Qué veo de una fórmula veterinaria?
En la visita, en «Fórmula»: número, fecha, estado y profesional. No ves los medicamentos ni puedes descargarla. Solo puedes anularla si el veterinario que la emitió está **desactivado**: pulsa «Anular», escribe el motivo y pulsa «Anular fórmula». Queda quién la anuló y cuándo.

Con una fórmula **vigente**, la visita no se puede cancelar, marcar como no atendida (ni «El cliente no estuvo» ni «El profesional no asistió»), reprogramar ni pasar a otro profesional: la app te lo dice al intentarlo. Primero la anula el veterinario que la emitió o, si está desactivado, tú; después ya puedes hacer el cambio.
