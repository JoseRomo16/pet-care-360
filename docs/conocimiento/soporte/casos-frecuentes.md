---
id: soporte-casos-frecuentes
titulo: ¿Cómo resuelvo las consultas más frecuentes?
audiencia: [soporte, administrador]
visibilidad: interna
temas: [casos, pagos, citas, cuenta, devoluciones, datos personales]
errores: [CUENTA_NO_ACTIVADA, TOKEN_INVALIDO, PAGO_EN_PROCESO, CANCELACION_TARDIA, DEVOLUCION_EN_PROCESO, LIMITE_SOLICITUDES]
fuentes:
  - apps/api/specs/features/05-citas.md
  - apps/api/specs/features/09-notificaciones.md
  - apps/api/specs/features/11-ayuda.md
  - apps/api/specs/api-contract.md
revisado: 2026-12-30
---

## ¿Qué hago si no llega el correo de activación?
**Causa probable:** está en no deseados, el correo se escribió mal o el envío falló. **Decirle:** que revise no deseados y que confirme la dirección. **Revisar:** si es cliente, puede pedir el reenvío en la pantalla de acceso, que lo ofrece al intentar entrar con la cuenta sin activar. Si es profesional, en Personal dice «Pendiente de activación»; usa «Reenviar activación». **Escalar:** a soporte técnico si tampoco llega el reenvío.

## ¿Qué hago si el enlace de activación o de contraseña venció?
**Causa:** los enlaces vencen y sirven una sola vez. **Decirle:** que pida uno nuevo (ver [cuenta y acceso](../cliente/cuenta-y-acceso.md)). **Escalar:** si el enlace recién enviado también falla.

## ¿Qué hago si la persona no puede iniciar sesión?
**Causa:** contraseña errada, cuenta sin activar, cuenta desactivada o correo distinto. **Decirle:** que use la recuperación de contraseña. **Nunca** pedirle la contraseña. **Escalar:** a la administración si cree que la cuenta fue desactivada.

## ¿Qué hago si no aparecen horarios?
**Causa probable:** festivo, ciudad sin cobertura, poca anticipación, horarios ya ocupados o nadie habilitado para ese servicio. **Decirle:** que pruebe otro día. **Revisar:** que haya un profesional «Disponible», con cuenta activada y con el cargo que exige el servicio. **Escalar:** a la administración si falta personal para un servicio.

## ¿Qué hago si el pago quedó «pendiente»?
**Causa:** el banco o la pasarela aún no confirman (pasa con PSE). **Decirle:** que **no pague otra vez**; si nunca abrió la pasarela, puede usar «Continuar al pago» mientras esté vigente. **Revisar:** el estado y la referencia en Finanzas, filtrando «Pendiente». **Escalar:** a soporte técnico si el banco ya debitó y sigue pendiente.

## ¿Qué hago si la persona dice que le cobraron y no tiene la cita?
**Causa posible:** el pago se aprobó tarde y el horario ya no estaba libre; en ese caso se crea una devolución. **Revisar:** la cita y Devoluciones con la referencia del pago. **Decirle:** lo que muestre el estado, sin prometer plazos del banco. **Escalar:** a la administración siempre que haya dinero cobrado sin cita ni devolución.

## ¿Qué hago si pide dónde está su devolución?
**Causa:** la anulación puede tardar o la devolución es manual. **Revisar:** el estado en Devoluciones. **Decirle:** lo que la persona ve en su app, según el estado: «En proceso» si está «Solicitada» o «Pendiente manual»; «En revisión» solo si está «Fallida»; «Procesada» cuando terminó. Si está procesada, el tiempo en que aparece en su cuenta depende de su banco (ver [devoluciones](../cliente/devoluciones.md)). **Escalar:** a la administración; soporte no decide dinero.

## ¿Qué hago si pide una devolución que las reglas no dan?
**Decirle:** que se registra la solicitud y la revisa la administración; no prometer resultado. **Revisar:** estado de la cita y motivo. **Escalar:** siempre.

## ¿Qué hago si quiere cancelar y la app ya no lo deja?
**Causa:** falta poco para la visita o ya empezó (`CANCELACION_TARDIA`). **Decirle:** que la administración revisa el caso. **Escalar:** a la administración de inmediato, porque el profesional puede estar saliendo.

## ¿Qué hago si no puede reprogramar?
**Causa:** falta poco, el plan vence antes de la fecha nueva o no hay horario libre. **Decirle:** lo que indique el mensaje. **Escalar:** a la administración si la visita está muy cerca: el plazo para reprogramar también rige para la administración, que solo puede cancelar o cambiar de profesional.

## ¿Qué hago si el profesional no llegó?
**Decirle:** que se va a verificar. **Revisar:** si avisó «voy en camino» y llamar al profesional. **Escalar:** a la administración, que puede registrar «El profesional no asistió» (devuelve el pago o el uso del plan).

## ¿Qué hago si la persona discute una visita «No atendida»?
**Revisar:** la nota del profesional y la hora. **Decirle:** que se revisa lo ocurrido. **Escalar:** a la administración, única que corrige el motivo o autoriza una excepción.

## ¿Qué hago si el profesional avisó que no puede atender?
**Situación:** el cliente todavía no lo sabe. **Hacer:** la administración cambia el profesional o cancela desde la cita. **Escalar:** de inmediato si la visita es hoy.

## ¿Qué hago si no llegó el recordatorio de la visita?
**Causa posible:** la persona apagó los recordatorios en su perfil, el correo está en no deseados, la visita se agendó con tan poca anticipación que ese recordatorio no aplica, o el envío programado se retrasó (corre entre las 7:00 a. m. y las 9:00 p. m.). **Revisar:** preferencias y correo. **Escalar:** a soporte técnico si les pasa a varias personas.

## ¿Qué hago si la persona respondió un correo automático?
**Decirle:** que los correos automáticos no se atienden por respuesta y que use «Necesito ayuda» (regla en [notificaciones](../../../apps/api/specs/features/09-notificaciones.md#responder-a-los-correos-regla-%C3%BAnica)).

## ¿Qué hago si el plan perdió un uso que la persona no usó?
**Causa:** una visita «Cliente ausente» descuenta el uso; una cancelada lo devuelve. **Revisar:** las citas de ese plan. **Escalar:** a la administración si hay que autorizar una excepción.

## ¿Qué hago si el plan venció después de devolverle un uso?
**Hacer:** la administración abre la cita y usa «Ampliar vigencia». **Escalar:** siempre a la administración.

## ¿Qué hago si pide datos, corrección o borrado de sus datos?
**Decirle:** que lo pida en «Necesito ayuda», categoría «Mis datos personales», como consulta o reclamo. Tiene plazo legal. **Escalar:** a la administración el mismo día. No responder datos por chat o teléfono.

## ¿Qué hago si pregunta por la salud de su mascota o qué darle?
**Decirle:** que esto no lo resuelve soporte y que consulte a un veterinario; en una urgencia, que acuda a una clínica (ver [urgencias y límites](../cliente/urgencias-y-limites.md)). **No** dar diagnósticos ni dosis.

## ¿Qué hago si la app tarda mucho en abrir o no carga?
**Causa probable:** el servidor estaba inactivo y tarda en arrancar, o la conexión de la persona. **Decirle:** que espere un minuto y recargue. **Escalar:** a soporte técnico si sigue igual o les pasa a varias personas.
