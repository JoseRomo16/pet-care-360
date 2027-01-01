---
id: cliente-agendar-pagar
titulo: ¿Cómo agendo una visita y cómo pago una atención?
audiencia: [cliente]
visibilidad: publica
temas: [agendar, programar cita, horarios, pagar, pago pendiente, ir a pagar, pago rechazado, PSE, anticipación, ciudad, traslado, referencia, recibo]
errores: [CIUDAD_SIN_COBERTURA, ANTICIPACION_INSUFICIENTE, CITA_SOLAPADA, HORARIO_NO_DISPONIBLE, HORARIO_FUERA_DE_JORNADA, DEMASIADAS_RESERVAS_PENDIENTES, PAGO_REQUERIDO]
fuentes:
  - apps/api/specs/features/05-citas.md
  - apps/api/specs/features/04-suscripciones.md
  - apps/api/specs/features/09-notificaciones.md
  - apps/web/src/pages/cliente/Agendar.tsx
  - apps/web/src/pages/cliente/Citas.tsx
  - apps/web/src/pages/cliente/Pagos.tsx
  - apps/web/src/components/FormaDePago.tsx
  - apps/web/src/components/SelectorHorario.tsx
  - apps/web/src/pages/legal/Ayuda.tsx
revisado: 2026-12-31
---

## ¿Cómo agendo una visita?
1. Entra a «Citas» y toca «Programar cita» (también puedes empezar desde el inicio o desde la ficha de tu mascota, con el mismo botón).
2. En «Mascota y servicio», elige para quién es la cita y qué servicio necesitas.
3. En «Día y hora», elige el día y la hora de inicio entre los horarios que muestra la app. Las horas aparecen separadas en «Mañana» y «Tarde», y los días sin atención llevan la palabra «Festivo». La app nunca propone un festivo: deja marcado el siguiente día en que sí se atiende.
4. En «Pago y confirmación» revisa los detalles (mascota, servicio, cuándo, quién te atiende, ciudad y valor). Confirma o corrige la dirección de la visita y, si quieres, escribe las indicaciones para el profesional (por ejemplo, «timbre dañado, llamar al llegar»).
5. Toca el botón de confirmar, que se queda a la vista abajo de la pantalla: «Confirmar cita con mi plan» si la cubre un plan, o «Continuar al pago» seguido del valor si la pagas por separado.

Cada paso que terminas queda resumido en una fila. Para corregirlo, toca «Cambiar». En el celular, desde que eliges el servicio, la barra de abajo muestra el servicio, la fecha y el valor; en el computador ese resumen está al lado, en «Tu cita».

Antes de confirmar, la app te muestra hasta cuándo podrás cancelar o reprogramar y recuerda que alguien debe recibir al profesional.

## ¿Dónde atienden?
La app muestra las ciudades donde atendemos en la pantalla «Programar cita» y en la página «Ayuda». Si la ciudad de la visita no está en esa lista, no se puede programar la cita ni cobrarla: la app te lo dice antes de pagar. Puedes tener tu cuenta de otra ciudad, pero las visitas se programan solo en las ciudades de cobertura.

## ¿Con cuánta anticipación debo reservar?
Las visitas se reservan con una anticipación mínima: los horarios más cercanos no aparecen. La anticipación vigente se muestra en la página «Ayuda», en «Dónde atendemos y cuándo reservar». Solo la administración puede saltarse esa regla.

## ¿Por qué no veo horarios?
Un día puede no mostrar horarios por alguno de estos motivos:

- **Hoy ya no hay horarios:** pasó la hora o los que quedan no cumplen la anticipación mínima. Prueba con mañana.
- **Es festivo:** ese día no atendemos. La app lo dice y te sugiere otro día.
- **Ya se ocuparon todos:** elige otro día.
- **No hay un profesional disponible para el servicio:** la app muestra «Por ahora no hay un profesional disponible para este servicio». Cada servicio lo atiende un profesional del cargo que le corresponde (por ejemplo, las consultas las atiende un médico veterinario y el baño y la peluquería, un estilista).

Si la ciudad de la visita no tiene cobertura, la app lo avisa en «Programar cita».

## ¿Por qué un horario aparece ocupado si no tiene cita?
Entre una visita y la siguiente del mismo profesional se deja un margen para el traslado. Por eso algunos horarios aparecen ocupados aunque el profesional no tenga cita en ese momento. El margen vigente se muestra en la página «Ayuda». Ese margen no se suma a la duración del servicio ni se cobra.

## ¿Puedo usar mi plan o tengo que pagar la atención?
En el paso de confirmación, la app pregunta «¿Cómo quieres cubrir esta atención?»:

- **Con tu plan** («Usar mi plan …», con la indicación «Sin costo adicional»), si tu mascota tiene un plan vigente que incluye ese servicio, con usos disponibles, y la fecha de la cita no pasa de la fecha en que vence el plan.
- **Pagando solo esa atención** («Pagar solo esta atención», con el valor que muestra la app).

Si el plan no sirve para esa cita, la app lo dice («No puedes usar tu plan para esta cita») y te ofrece «Ver planes y comprar otro». Cómo funcionan los planes: ver el artículo de planes.

## ¿Cómo pago una atención?
1. Toca «Continuar al pago» seguido del valor.
2. La app te lleva a la página segura de la pasarela de pagos, donde eliges cómo pagar entre los medios que ofrece. PetCare 360° no guarda los datos de tu tarjeta.
3. Cuando terminas, la pasarela te devuelve a PetCare 360°, que muestra el estado de tu pago.

Mientras pagas, el horario queda apartado para ti por un tiempo limitado; la app muestra la hora límite. Solo cuando la pasarela confirma el pago, la cita queda **Programada**: volver a la app no aprueba el pago por sí solo.

## ¿Mi cita queda confirmada apenas pago?
No. Al aprobarse el pago, tu cita queda «Programada» y la app muestra «Pago recibido: tu cita está programada». Pasa a «Confirmada» cuando el profesional asignado la acepta: la app lo muestra y, si tienes activados los avisos de citas en «Perfil», también te llega un correo. La cita Programada ya es una cita real: el horario es tuyo.

## ¿Qué hago si salí de la página de pago sin terminar?
Tu cita sigue «Pendiente de pago» y el horario sigue apartado hasta la hora límite. Para retomarla:

1. Entra a «Citas» y abre la cita: dice «Tu horario está apartado, falta el pago».
2. Toca «Ir a pagar». Verás «Tu pago está pendiente» con la hora límite.
3. Toca «Continuar al pago». Es el mismo pago, no una compra nueva: no se te cobra dos veces.

Lo mismo vale para el pago de un plan sin terminar: lo encuentras en «Planes», en «Historial de pagos».

## ¿Qué significa «Estamos confirmando tu pago»?
Que la pasarela ya recibió tu pago pero todavía no lo confirma, algo que puede pasar, por ejemplo, con transferencias bancarias (PSE). No pagues otra vez: el horario se conserva mientras se resuelve, y en «Citas» ves el botón «Ver estado del pago». Cuando la pasarela lo confirme, tu cita queda Programada; si lo rechaza, el horario se libera.

## ¿Qué pasa si el tiempo para pagar se acaba?
El horario se libera para otras personas y la cita se cancela sin cobro. Al abrir el pago, la app explica que el plazo terminó y te ofrece «Elegir otro horario» (si era una cita) o «Volver al plan» (si era un plan). Si pagas justo cuando el plazo se cumple y la pasarela aprueba tu pago, el sistema intenta recuperar tu horario; si ya no está libre, la cita se cancela y se registra la devolución de lo pagado (ver el artículo de devoluciones).

## ¿Qué pasa si mi pago es rechazado?
La cita se cancela y el horario se libera; no se te cobra. En el detalle de la cita verás el motivo («Pago rechazado: horario liberado») y las indicaciones que escribiste se conservan. Puedes volver a programar y pagar con otro medio.

## ¿Por qué no me deja apartar otra cita?
Si tienes varias reservas esperando pago, la app te pide terminarlas o esperar a que venzan antes de apartar otra: «Ya tienes varias reservas esperando pago. Termina o espera a que venzan antes de apartar otra».

## ¿Dónde veo mis pagos y mi comprobante?
En «Planes», en «Historial de pagos», aparecen los pagos de planes y de atenciones; toca uno para ver su estado, su valor y su referencia. En el detalle de una cita pagada también aparecen el valor, el medio y la referencia del pago. Si pediste una devolución, el pago aparece como «Devuelto».
