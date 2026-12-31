---
id: cliente-dia-visita
titulo: ¿Qué pasa el día de la visita y después de ella?
audiencia: [cliente]
visibilidad: publica
temas: [visita, en camino, llegada estimada, nadie abre la puerta, no atendida, cliente ausente, profesional no llegó, calificar, tratamiento, recordatorios]
errores: [YA_CALIFICADA]
fuentes:
  - apps/api/specs/features/05-citas.md
  - apps/api/specs/features/09-notificaciones.md
  - apps/web/src/components/Visita.tsx
  - apps/web/src/components/CoberturaCita.tsx
  - apps/web/src/components/DetalleCita.tsx
  - apps/web/src/pages/cliente/Citas.tsx
  - apps/web/src/pages/cliente/Agendar.tsx
  - apps/web/src/pages/legal/Terminos.tsx
revisado: 2026-12-28
---

## ¿Cómo sé en qué estado está mi cita?
Tu cita pasa por estos estados:

- **Programada:** la cita existe y ya está pagada o cubierta por tu plan.
- **Confirmada:** el profesional asignado la aceptó.
- **Realizada:** la visita se hizo.
- **No atendida:** la visita no se pudo realizar (ver más abajo).
- **Cancelada:** se canceló; el detalle muestra el motivo.

Una cita «Pendiente de pago» todavía no está programada: falta el pago (ver el artículo de agendar y pagar). Los estados los ves en «Citas».

## ¿Qué recibo antes de la visita?
Recibes la confirmación de que tu cita está programada y, cuando el profesional la confirma, un aviso de que la confirmó. Antes de la visita llegan recordatorios por correo. Puedes apagar los recordatorios de citas en «Perfil», en «Avisos por correo», con la opción «Recordatorios de citas».

## ¿Cómo sé que el profesional va en camino?
Cuando el profesional sale hacia tu casa, marca «En camino» e indica en cuántos minutos estima llegar. En la app, tu cita muestra «… va en camino» con una hora estimada de llegada (por ejemplo, «Llega hacia las…» o «Está por llegar»), y si se retrasa, «Llegará más tarde de la hora acordada, hacia las…». Si tienes activados los avisos de citas, también te llega un correo.

Es una referencia que el propio profesional declara: la app no usa GPS y el tiempo real puede variar por tráfico, clima u otras causas.

## ¿Qué debo preparar para la visita?
Los Términos y Condiciones piden, para que la atención salga bien:

- Indicar una dirección correcta y completa, con indicaciones de acceso, y estar disponible (o una persona adulta de confianza) en el horario acordado.
- Disponer de un espacio seguro, iluminado y adecuado.
- Avisar antes de la visita si tu mascota es agresiva, ha mordido, tiene miedo intenso o tiene condiciones médicas relevantes, y tener a mano su carné de vacunación si lo tienes.
- Tener a la mascota controlada y sin alimento cuando el profesional lo indique.

Las condiciones completas están en los Términos y Condiciones. Puedes dejar indicaciones (por ejemplo, «timbre dañado, llamar al llegar») al agendar, en «Indicaciones para el profesional».

## ¿Qué pasa si nadie abre la puerta?
El profesional llega a la hora acordada, te llama y espera un tiempo; la app muestra cuántos minutos de espera son al confirmar la reserva y en el detalle de la cita. Si pasado ese tiempo no es posible realizar la visita, la cita queda **«No atendida»** por ausencia del cliente: no se devuelve el valor pagado y, si la visita estaba cubierta por un plan, se descuenta ese uso. No se cobra nada adicional.

Si crees que hubo un error o tuviste una emergencia, escríbenos desde «Necesito ayuda» y revisaremos tu caso: la administración puede, en casos justificados, devolver el valor o el uso. El asistente no decide esas excepciones.

## ¿Qué pasa si el profesional no llega o avisa que no puede?
Si el profesional avisa que no podrá atender, la administración revisa la cita y decide si cambia de profesional o la cancela; si cambia de profesional, te llega un aviso por correo con quién te atenderá. Si el profesional no asistió, la visita queda «No atendida» por «Profesional no asistió»: se te devuelve el valor pagado o el uso del plan. Si te cancelan, la app te muestra el motivo.

## ¿Qué pasa después de la visita?
Cuando el profesional termina, la cita queda «Realizada» y te llega un correo con el resumen de la visita y la invitación a calificarla. Lo que se le hizo a tu mascota (medicamentos, observaciones y recomendaciones) queda en el detalle de la cita y en el historial de la ficha de tu mascota, en «Tratamientos y servicios».

## ¿Cómo califico la atención?
1. Entra a «Citas» y abre la cita realizada.
2. En «Califica la atención», elige de 1 a 5 estrellas y, si quieres, escribe un «Comentario».
3. Toca «Enviar calificación».

Cada cita se califica una sola vez; después ves «Tu calificación».
