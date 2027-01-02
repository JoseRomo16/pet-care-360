---
id: profesional-durante-la-visita
titulo: ¿Qué hago antes, durante y después de una visita?
audiencia: [profesional]
visibilidad: publica
temas: [voy en camino, realizada, tratamiento, fórmula, firma, anular fórmula, no atendida, no puedo atenderla]
errores: [FECHA_NO_ES_HOY, VISITA_NO_INICIADA, NO_ATENDIDA_PRONTO, NOTA_REQUERIDA, CITA_YA_INICIADA, YA_AVISADO, FORMULA_NO_DISPONIBLE, FIRMA_REQUERIDA, TARJETA_REQUERIDA, FORMULA_VIGENTE, FORMULA_ANULADA, ENVIO_YA_USADO]
fuentes:
  - apps/api/specs/features/05-citas.md
  - apps/web/src/pages/personal/Agenda.tsx
  - apps/web/src/pages/personal/Atencion.tsx
  - apps/api/specs/features/14-formula-medica.md
revisado: 2027-01-01
---

## ¿Dónde están los botones de la visita?
Al abrir una visita ves la hora, la dirección, **Cómo llegar** y **Llamar**. Abajo (a un lado en el computador) hay solo la acción que toca ahora: **Confirmar visita**, **Voy en camino**, **Marcar realizada** o registrar la atención. Las demás están en **Más opciones** (el botón con tres puntos). Si todavía no hay nada que hacer, en su lugar aparece una línea que dice desde cuándo, o la hora a la que avisaste que llegas.

## ¿Cómo aviso que voy en camino?
Con una visita **confirmada** de **hoy**, pulsa **Voy en camino**, elige en cuántos minutos llegas y pulsa **Enviar aviso**. El cliente ve la hora estimada. Si cambia, en la visita pulsa **Más opciones** y **Actualizar hora de llegada** (en la agenda, **Actualizar hora**), elige los minutos y pulsa **Actualizar aviso**. La app no usa tu ubicación.

## ¿Cuándo marco la visita como realizada?
Con la visita **confirmada**, desde la hora de inicio, pulsa **Marcar realizada** y confirma con **Sí, marcar realizada**: es definitivo. El cliente recibe un resumen y puede calificar. Antes de la hora el botón aparece desactivado en **Más opciones**.

## ¿Cómo registro el tratamiento?
Al marcarla realizada se abre la atención (también desde la visita, con **Registrar tratamiento**). Si eres médico veterinario va **por pasos**: Antes, Valoración, Tratamiento, Fórmula, Exámenes, Recomendaciones y Revisar. Puedes saltar a cualquiera; **Guardar tratamiento** está abajo mientras no haya medicamentos; con medicamentos, el botón es **Revisar y emitir** (y sigue **Guardar tratamiento** si te falta la firma o la tarjeta: lo formulado queda en el borrador). En el celular ocupa toda la pantalla, y lo que escribes queda como borrador en ese dispositivo hasta que guardas o cierras sesión (o pasan 48 horas). Los estilistas tienen el formulario corto.

El próximo control debe ser posterior al día de la visita. El peso máximo es 200 kg; si escribes uno poco común para la especie, la app te pide revisarlo y se guarda al pulsar **Guardar** otra vez. En una vacunación eliges la vacuna de la lista.

## ¿Cómo hago una fórmula?
1. Antes de la primera, entra a **Perfil** y en **Tu firma** sube la imagen de tu firma (PNG o JPG, hasta 200 KB).
2. En el paso **Fórmula** pulsa **Agregar medicamento**. Cada uno lleva una o varias etapas de dosis. La app calcula las fechas; las dosis las escribes tú. El día 1 es el de la emisión; puedes elegir un inicio posterior.
3. Escribe el peso, o el motivo por el que no se pesó. Si la visita ya tiene un peso registrado, llega escrito; si lo cambias al emitir, la ficha, el historial y la fórmula quedan con el nuevo valor.
4. Pulsa **Revisar y emitir**, confirma que revisaste las alergias y que no hay medicamentos de control especial, mira la **Vista previa** si quieres y pulsa **Emitir fórmula** y **Sí, emitir**. Si la ficha de la mascota tiene escrito algo sobre alergias o condiciones médicas, la fórmula lo imprime tal cual, aparte de las alergias registradas.

También puedes formular con la visita **confirmada** desde su día: **Más opciones** y **Formular**. Se puede formular hasta 30 días después de la visita. En una visita ya registrada, el botón **Formular** está en la parte de «Atención».

## ¿Cómo corrijo una fórmula?
Una fórmula emitida no se edita. En la visita, en **Fórmula**, pulsa **Anular**, escribe el motivo y pulsa **Anular fórmula**; después emite otra. La anulada se conserva y su descarga dice «ANULADA». Solo la anula quien la emitió.

Mientras la fórmula esté vigente, la visita no se puede cancelar, marcar como no atendida, reprogramar ni pasar a otro profesional: primero anúlala.

## ¿Qué hago si nadie abre la puerta?
1. Llama al cliente al teléfono que muestra la visita.
2. Espera: con la visita **confirmada**, en **Más opciones**, el botón **No atendida** se habilita cuando pasa el tiempo de espera, y debajo dice desde qué hora.
3. Pulsa **No atendida**, escribe qué pasó y pulsa **Marcar no atendida**.

Úsalo solo si llegaste a la dirección y nadie recibió la visita. Queda como «cliente ausente».

## ¿Qué hago si no puedo atender una visita?
Antes de la hora de inicio, abre la visita, pulsa **No puedo atenderla**, escribe el motivo y pulsa **Avisar a la administración**. La visita sigue a tu nombre hasta que la administración decida, y el cliente no recibe aviso.

Si ya emitiste la fórmula de esa visita, **anúlala primero** (en la visita, en «Fórmula»): la app te lo recuerda. El aviso le llega igual a la administración, pero no podrá reasignar ni cancelar la visita mientras la fórmula esté vigente.

## ¿Qué hago si después sí puedo atenderla?
Antes de la hora de inicio, pulsa **Sí puedo atenderla** (si la visita aún no estaba confirmada, confirmarla también retira el aviso). Con la visita ya empezada, habla directamente con la administración.

## ¿Qué pasa si la administración le pasa mi visita a otra persona?
La visita desaparece de tu agenda y recibes un aviso. Ya no puedes verla ni cambiarla.
