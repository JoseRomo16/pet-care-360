---
id: cliente-devoluciones
titulo: ¿Cómo y cuándo me devuelven el dinero de una atención?
audiencia: [cliente]
visibilidad: publica
temas: [devolución, reembolso, tarjeta, anulación, en proceso, en revisión, devuelto, cancelación, plan, banco]
errores: []
fuentes:
  - apps/api/specs/features/04-suscripciones.md
  - apps/api/specs/features/05-citas.md
  - apps/api/specs/features/09-notificaciones.md
  - apps/web/src/components/CoberturaCita.tsx
  - apps/web/src/components/ui.tsx
  - apps/web/src/lib/devoluciones.ts
  - apps/web/src/pages/cliente/Planes.tsx
  - apps/web/src/pages/legal/Terminos.tsx
  - apps/web/src/pages/legal/Ayuda.tsx
revisado: 2026-12-28
---

## ¿Cuándo me devuelven el dinero?
Se registra una devolución del valor pagado cuando una atención que pagaste por separado se cancela y le corresponde devolución. Los casos más comunes:

- **Cancelas a tiempo** desde la app (ver el artículo de cancelar y reprogramar).
- **Cancela el profesional o la administración** antes de que empiece la visita.
- **El profesional no asistió** a la visita.
- **La administración autoriza una excepción** (por ejemplo, una emergencia comprobada).
- **Tu pago se aprobó tarde** y el horario ya no estaba libre: la cita se cancela y se registra la devolución de lo pagado.

No hay devolución cuando la cita estaba «Pendiente de pago» (no se cobró nada), cuando solo la reprogramas (conservas el pago) ni cuando nadie recibió la visita y quedó «No atendida» por ausencia del cliente, salvo que la administración autorice una excepción.

## ¿Qué pasa si mi cita estaba cubierta por un plan?
No se devuelve dinero, porque no se cobró nada aparte: el uso vuelve a tu plan mientras el plan siga vigente. Si el plan ya venció, la administración puede ampliar su vigencia. Para retractarte o pedir la devolución del dinero de un plan que compraste, lee los Términos y Condiciones y escríbenos desde «Necesito ayuda», categoría «Pagos».

## ¿Cómo me devuelven el dinero si pagué con tarjeta?
Intentamos anular el pago en la pasarela de pagos y el valor vuelve al mismo medio de pago. No tienes que pedirlo ni hacer nada: se hace al cancelar. Según tu banco, puede tardar unos días en verse reflejado en tu extracto. No podemos asegurar un plazo, porque depende de tu banco.

Antes de dar una anulación por fallida, PetCare 360° le pregunta a la pasarela si ya devolvió el dinero.

## ¿Cómo me devuelven el dinero si pagué con otro medio (PSE, Nequi u otros)?
En los demás medios, nuestro equipo registra la devolución y te avisa por correo cuando está lista.

## ¿Cómo sigo el estado de mi devolución?
- En el detalle de la cita cancelada, en «Devolución», verás uno de estos estados: **«En proceso»**, **«En revisión»** o **«Procesada»**.
- En «Planes», en «Historial de pagos», el pago aparece como **«Devuelto»** cuando el dinero ya se devolvió.
- Te llegan dos correos: uno al pedirse la devolución («Devolución en proceso») y otro cuando queda lista («Devolución procesada»). No dependen de tus preferencias de avisos.

## ¿Qué significan «En proceso», «En revisión» y «Procesada»?
- **En proceso:** ya se pidió la devolución y estamos esperando la confirmación de la pasarela (tarjeta) o el trabajo de nuestro equipo (otros medios).
- **En revisión:** la anulación automática no se pudo confirmar. Una persona de la administración la revisa y la resuelve; no tienes que hacer nada ni pedirla de nuevo.
- **Procesada:** la devolución ya se hizo. La app indica cuánto se devolvió y que, según tu banco, puede tardar unos días en verse reflejada.

## ¿Qué hago si mi devolución no aparece o no me llegó?
Revisa primero el detalle de la cita y tu extracto: el banco puede tardar unos días. Si la devolución aparece como «Procesada» y pasaron varios días sin verla en tu cuenta, o lleva mucho tiempo «En proceso» o «En revisión», escríbenos desde «Necesito ayuda» en la categoría «Pagos», con la cita relacionada. Una persona de la administración la revisa. El asistente no puede decidir ni prometer devoluciones.
