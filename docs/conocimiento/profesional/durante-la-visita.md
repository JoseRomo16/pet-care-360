---
id: profesional-durante-la-visita
titulo: ¿Qué hago antes, durante y después de una visita?
audiencia: [profesional]
visibilidad: publica
temas: [voy en camino, realizada, tratamiento, no atendida, no puedo atenderla]
errores: [FECHA_NO_ES_HOY, VISITA_NO_INICIADA, NO_ATENDIDA_PRONTO, NOTA_REQUERIDA, CITA_YA_INICIADA, YA_AVISADO]
fuentes:
  - apps/api/specs/features/05-citas.md
  - apps/web/src/pages/personal/Agenda.tsx
revisado: 2026-12-31
---

## ¿Dónde están los botones de la visita?
Al abrir una visita ves la hora, la dirección, **Cómo llegar** y **Llamar**. Abajo (a un lado en el computador) hay solo la acción que toca ahora: **Confirmar visita**, **Voy en camino**, **Marcar realizada** o registrar la atención. Las demás están en **Más opciones** (el botón con tres puntos). Si todavía no hay nada que hacer, en su lugar aparece una línea que dice desde cuándo, o la hora a la que avisaste que llegas.

## ¿Cómo aviso que voy en camino?
Con una visita **confirmada** de **hoy**, pulsa **Voy en camino**, elige en cuántos minutos llegas y pulsa **Enviar aviso**. El cliente ve la hora estimada. Si cambia, en la visita pulsa **Más opciones** y **Actualizar hora de llegada** (en la agenda, **Actualizar hora**), elige los minutos y pulsa **Actualizar aviso**. La app no usa tu ubicación.

## ¿Cuándo marco la visita como realizada?
Con la visita **confirmada**, desde la hora de inicio, pulsa **Marcar realizada** y confirma con **Sí, marcar realizada**: es definitivo. El cliente recibe un resumen y puede calificar. Antes de la hora el botón aparece desactivado en **Más opciones**.

## ¿Cómo registro el tratamiento?
Al marcarla realizada se abre el formulario (también desde la visita). Escribe lo que hiciste, productos o medicamentos, recomendaciones y, si corresponde, el peso y la fecha del próximo control o vacuna. En una vacunación eliges la vacuna de la lista. El próximo control debe ser posterior al día de la visita. El peso máximo es 200 kg; si escribes uno poco común para la especie, la app te pide revisarlo y se guarda al pulsar **Guardar** otra vez.

## ¿Qué hago si nadie abre la puerta?
1. Llama al cliente al teléfono que muestra la visita.
2. Espera: con la visita **confirmada**, en **Más opciones**, el botón **No atendida** se habilita cuando pasa el tiempo de espera, y debajo dice desde qué hora.
3. Pulsa **No atendida**, escribe qué pasó y pulsa **Marcar no atendida**.

Úsalo solo si llegaste a la dirección y nadie recibió la visita. Queda como «cliente ausente».

## ¿Qué hago si no puedo atender una visita?
Antes de la hora de inicio, abre la visita, pulsa **No puedo atenderla**, escribe el motivo y pulsa **Avisar a la administración**. La visita sigue a tu nombre hasta que la administración decida, y el cliente no recibe aviso.

## ¿Qué hago si después sí puedo atenderla?
Antes de la hora de inicio, pulsa **Sí puedo atenderla** (si la visita aún no estaba confirmada, confirmarla también retira el aviso). Con la visita ya empezada, habla directamente con la administración.

## ¿Qué pasa si la administración le pasa mi visita a otra persona?
La visita desaparece de tu agenda y recibes un aviso. Ya no puedes verla ni cambiarla.
