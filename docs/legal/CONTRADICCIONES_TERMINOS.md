# Términos y Condiciones: contradicciones con el sistema (para el abogado)

**Estado:** nota interna, **no se publica**. Se escribió al ordenar la documentación (etapa D1 de [`docs/PLAN_DOCUMENTACION.md`](../PLAN_DOCUMENTACION.md)).
**Qué se revisó:** el texto de `apps/web/src/pages/legal/Terminos.tsx` (versión 2026-12-28), contra lo que hace el código de la API y la web a esa fecha.
**Qué no se hizo:** no se cambió `Terminos.tsx` ni ninguna versión legal. Nada de lo de abajo es una conclusión jurídica: son diferencias entre lo que el texto dice y lo que el sistema hace, para que el abogado decida si se corrige el **texto** o se construye la **función**. Ver también [`PROPUESTA_POLITICA_AYUDA.md`](./PROPUESTA_POLITICA_AYUDA.md) (política de «Necesito ayuda»).

## A. El texto promete algo que el sistema no hace

| # | Sección de los Términos | Lo que dice | Lo que hace el sistema | Qué hay que decidir |
|---|---|---|---|---|
| A1 | «Precios, pagos y planes» | «Si el plan se renueva automáticamente, lo verás claramente antes de pagar y podrás cancelar la renovación desde la app antes de la fecha de cobro.» Y: las condiciones del plan incluyen la «renovación». | **No existe renovación automática.** Un plan se paga una sola vez (checkout de Wompi) y vence por fecha; no hay cobro recurrente ni tarjeta guardada ni botón para cancelar una renovación. La portada ya dice «sin renovación automática» (`apps/web/src/landing/catalogo.ts`). | Quitar la frase condicional del texto, o dejar constancia de que **hoy no hay renovación** y que, si algún día se crea, se avisará con una versión nueva de los Términos. |
| A2 | «Cancelaciones…» (último punto) | «Las condiciones de cancelación de planes y suscripciones están en la sección de pagos.» | La sección de pagos **no trae** condiciones de cancelación de un plan. Y en el sistema **el cliente no puede cancelar un plan** (la API solo permite ver sus suscripciones; el estado «Cancelada» lo pone el flujo de pago cuando un pago pendiente se rechaza o vence). | Decidir qué pasa si una persona quiere dejar su plan (y escribirlo), o quitar la remisión. |
| A3 | «Precios, pagos y planes» (retracto) | Derecho de retracto dentro de los 5 días hábiles, salvo que el servicio ya se haya prestado con consentimiento, y reversión del pago (artículo 51 de la Ley 1480). «Escríbenos a [correo de soporte] y te respondemos dentro de los plazos legales.» | **No hay un proceso de retracto ni de reversión** en el sistema. Las devoluciones que existen nacen de **cancelar una cita pagada individualmente** (tabla `devolucion`). De un **plan** se afirma: «No se devuelve dinero del plan» (sección de cancelaciones). Un correo al buzón de soporte **no tiene plazo ni seguimiento** (a diferencia de las consultas y reclamos de datos personales en «Necesito ayuda»). | Aclarar cómo se concilian el retracto y «no se devuelve dinero del plan», y por qué canal y con qué seguimiento se atiende un retracto (hoy sería a mano). |
| A4 | «Tu cuenta» | «Podemos suspender o cerrar cuentas por incumplimiento… informándote el motivo.» | La API **no tiene una función para suspender a un cliente**: el administrador solo activa o desactiva cuentas de **profesionales** (módulo `personal`). Tampoco existe un aviso con el motivo. | Si se va a ofrecer, decidir el proceso; si no, ajustar el texto. |
| A5 | «Cancelaciones…» (devolución con tarjeta) | «Si el pago fue con tarjeta intentamos anularlo en la pasarela.» | El código intenta la anulación automática, pero **no se ha probado de punta a punta con Wompi en producción** (el propietario solo usó el sandbox; ver `README.md`, «Qué falta para producción»). Si falla, queda «Fallida» o «Pendiente manual» para el administrador. | Confirmar la redacción cuando se pruebe en producción. |

## B. El texto no describe un paso que el sistema sí tiene

| # | Sección | Qué falta en el texto | Lo que hace el sistema |
|---|---|---|---|
| B1 | «Los servicios» (horarios) | Solo menciona los estados *Programada* y *Confirmada*. | Una atención pagada por separado queda **«Pendiente de pago»** (el horario se retiene unos minutos) y solo pasa a *Programada* cuando el pago se aprueba; si el pago se rechaza o vence, la reserva se libera. |
| B2 | «Cancelaciones…» (inasistencia) | «Te llama y espera 15 minutos.» | El sistema **no registra la llamada**: el profesional marca «No atendida» con una nota cuando pasó la espera configurada (`CITA_NO_ATENDIDA_ESPERA_MIN`). El «15» del texto es el valor por defecto de esa variable; si cambia, el texto queda desactualizado (hay un comentario en el código que lo advierte para la anticipación de 2 horas, no para estos 15 minutos). |
| B3 | «Visitas a domicilio» | «El profesional puede suspender la atención, sin devolución del valor del servicio ya iniciado.» | No hay un estado ni un motivo «suspendida por riesgo»: el profesional solo puede marcar la cita como realizada o no atendida (con motivo «Cliente ausente» o «Profesional no asistió»). Una suspensión a mitad de la visita habría que resolverla a mano. |

## C. Decisiones del negocio ya anotadas que el abogado debe validar
Estas ya figuran en `PROGRESO.md` y en comentarios de `Terminos.tsx`; se repiten aquí para tener todo junto.
1. **Cancelación a 2 horas, inasistencia sin devolución y descuento del uso del plan** (política activa por defecto): validar frente a la Ley 1480 de 2011.
2. **Reprogramar conserva el pago o el uso del plan y no devuelve nada**, ni siquiera cuando reprograma el equipo. (El texto ya se corrigió a esto, antes decía «siempre se devuelve».)
3. **Jurisdicción «Pasto, Nariño»** (la revisión del abogado es una nota interna: no se muestra en la página).
4. **Datos de la empresa «POR COMPLETAR»** que los Términos muestran con el aviso de datos pendientes: razón social, NIT, domicilio, teléfono, horario de atención y registro RNBD (`apps/web/src/legal/responsable.ts`).
5. **Teléfono y horario** que la sección de peticiones, quejas y reclamos menciona: hoy no existen (POR COMPLETAR).

## D. Lo que debe decidir el propietario antes de pasar esta lista al abogado
- Si una renovación automática de planes **se va a construir** (entonces el texto se deja y se crea la función) o **no** (entonces se quita la frase).
- Si el cliente podrá **dejar un plan** y cómo se trata el dinero.
- Qué canal y qué plazo tendrá un **retracto**.
