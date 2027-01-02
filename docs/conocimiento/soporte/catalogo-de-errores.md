---
id: soporte-catalogo-errores
titulo: ¿Qué significa cada mensaje de error y qué hago?
audiencia: [soporte, administrador, tecnico]
visibilidad: interna
temas: [errores, códigos, mensajes, soporte]
errores: [VALIDATION_ERROR, JSON_INVALIDO, CUERPO_GRANDE, DEMASIADAS_PETICIONES, ERROR_INTERNO, HTTPS_REQUERIDO, CORS_BLOQUEADO, NO_AUTENTICADO, SESION_REVOCADA, SIN_PERMISO, NO_ENCONTRADO, CONFLICTO, REGLA_VIOLADA, CUENTA_NO_ACTIVADA, TOKEN_INVALIDO, GOOGLE_TOKEN_INVALIDO, GOOGLE_NO_CONFIGURADO, CORREO_NO_CONFIGURADO, CONTRASENA_INCORRECTA, CONTRASENA_REPETIDA, CONSENTIMIENTO_REQUERIDO, FOTO_NO_VALIDA, FOTO_MUY_GRANDE, CIUDAD_SIN_COBERTURA, ANTICIPACION_INSUFICIENTE, FECHA_INVALIDA, DIA_SIN_ATENCION, HORARIO_FUERA_DE_JORNADA, HORARIO_NO_DISPONIBLE, HORARIO_SIN_CAMBIOS, CITA_SOLAPADA, DEMASIADAS_RESERVAS_PENDIENTES, SERVICIO_INACTIVO, PERSONAL_NO_DISPONIBLE, REQUIERE_VETERINARIO, REQUIERE_ESTILISTA, CANCELACION_TARDIA, CITA_YA_INICIADA, REPROGRAMACION_TARDIA, CITA_NO_REPROGRAMABLE, CITA_NO_REASIGNABLE, CITA_MODIFICADA, PROFESIONAL_NO_DISPONIBLE, PROFESIONAL_SIN_CAMBIOS, ESTADO_INVALIDO, VISITA_NO_INICIADA, FECHA_NO_ALCANZADA, FECHA_NO_ES_HOY, NO_ATENDIDA_PRONTO, NOTA_REQUERIDA, MOTIVO_REQUERIDO, YA_AVISADO, SIN_AVISO, YA_DEVUELTA, SIN_PLAN, POLITICA_NO_ATENDIDA_INACTIVA, YA_CALIFICADA, PLAN_INACTIVO, PLAN_YA_ACTIVO, PLAN_VENCIDO, PLAN_SIN_USOS, SERVICIO_FUERA_DEL_PLAN, PLAN_FUERA_DE_VIGENCIA, SUSCRIPCION_INVALIDA, PAGO_REQUERIDO, PLAN_SIN_PRECIO, SERVICIO_SIN_PRECIO, PAGO_NO_PENDIENTE, PAGO_EN_PROCESO, FIRMA_INVALIDA, DEVOLUCION_NO_REINTENTABLE, DEVOLUCION_EN_PROCESO, DEVOLUCION_OTRO_MODO, PASARELA_NO_RESPONDE, TRANSACCION_NO_COINCIDE, TRANSACCION_NO_ENCONTRADA, CIERRE_VERIFICADO_NO_PERMITIDO, SERVICIO_REPETIDO, PLAN_CON_COMPRAS, PLAN_BASE_INVALIDO, PLAN_ANUAL_DUPLICADO, PLAN_ANUAL_VIGENCIA_FIJA, CUENTA_YA_ACTIVA, CUENTA_PENDIENTE, CUENTA_INACTIVA, SIN_CUENTA, RANGO_DEMASIADO_GRANDE, SIN_VISITAS_POR_PAGAR, PORCENTAJE_SIN_DEFINIR, TOTAL_CAMBIO, PRODUCCION_LIQUIDADA, SOLICITUD_CERRADA, DATOS_SIN_RESPUESTA, LIMITE_SOLICITUDES, YA_REGISTRADO, MASCOTA_INACTIVA, LIMITE_REGISTROS, REGISTRO_CAMBIO, REGISTRO_VERIFICADO, NO_REQUIERE_VERIFICACION, FORMULA_NO_DISPONIBLE, FIRMA_REQUERIDA, TARJETA_REQUERIDA, FORMULA_VIGENTE, FORMULA_ANULADA, ENVIO_YA_USADO]
fuentes:
  - apps/api/specs/api-contract.md
  - apps/api/src
revisado: 2026-12-30
---

## ¿Cómo uso este catálogo?
Cada error de la API tiene un código y un mensaje en español. La persona ve el **mensaje**; el código solo aparece en la respuesta técnica. Busca por lo que dice el mensaje. El código HTTP y la definición exacta están en el [contrato de la API](../../../apps/api/specs/api-contract.md). Si el caso no se resuelve con lo que dice la columna «Qué hacer», sigue el [escalamiento](./escalamiento.md).

## ¿Qué hago con un error general de la aplicación?
| Código | Qué ve la persona | Qué hacer |
|---|---|---|
| `VALIDATION_ERROR` | El campo marcado y por qué | Corregir ese dato y volver a enviar. |
| `JSON_INVALIDO` | La petición no se entendió | No ocurre usando la app. Si ocurre, es falla técnica: escalar. |
| `CUERPO_GRANDE` | El envío es demasiado grande | Acortar el texto o usar una foto más pequeña. |
| `DEMASIADAS_PETICIONES` | Demasiados intentos | Esperar unos minutos antes de repetir. |
| `ERROR_INTERNO` | Algo falló de nuestro lado | Pedir la hora aproximada y qué estaba haciendo. Escalar a soporte técnico. |
| `HTTPS_REQUERIDO` | Conexión no segura | Entrar por la dirección `https://`. |
| `CORS_BLOQUEADO` | La página no puede hablar con el servidor | Confirmar que entra por la dirección oficial de la app. Si es la oficial, escalar. |
| `NO_ENCONTRADO` | No se encontró | El elemento no existe o no es suyo (la app no distingue). No confirmar datos de otra persona. |
| `CONFLICTO` | Ya existe o ya se hizo | Revisar si el correo, documento o nombre ya está registrado, o recargar la pantalla. |
| `REGLA_VIOLADA` | El dato no cumple una regla | Revisar el dato ingresado. Si es correcto, escalar. |

## ¿Qué hago si el error es de cuenta o de inicio de sesión?
| Código | Qué ve la persona | Qué hacer |
|---|---|---|
| `NO_AUTENTICADO` | Credenciales incorrectas o sesión vencida | Volver a entrar. Si olvidó la contraseña, usar la recuperación. |
| `SESION_REVOCADA` | La sesión ya no sirve | Entrar de nuevo. Pasa al cambiar la contraseña o desactivar la cuenta. |
| `SIN_PERMISO` | No tiene permiso | Confirmar que usa la cuenta correcta para su rol. |
| `CUENTA_NO_ACTIVADA` | La cuenta no está activada | Buscar el correo de activación (también en no deseados). La administración puede reenviarlo a un profesional. |
| `TOKEN_INVALIDO` | El enlace no es válido o venció | Pedir un enlace nuevo. |
| `GOOGLE_TOKEN_INVALIDO` | No se pudo entrar con Google | Intentar de nuevo o entrar con correo y contraseña. |
| `GOOGLE_NO_CONFIGURADO` | Entrar con Google no está disponible | Entrar con correo y contraseña y escalar a soporte técnico. |
| `CORREO_NO_CONFIGURADO` | No podemos enviar correos | Escalar a soporte técnico. |
| `CONTRASENA_INCORRECTA` | La contraseña actual no es correcta | Volver a escribirla o usar la recuperación. |
| `CONTRASENA_REPETIDA` | La nueva debe ser distinta | Elegir otra. |
| `CONSENTIMIENTO_REQUERIDO` | Falta una autorización | Aceptar la autorización que pide la pantalla; la acepta la propia persona. Al crear un profesional con cuenta, la administración marca que él ya autorizó el tratamiento de sus datos. |
| `FOTO_NO_VALIDA` | La foto no es JPEG ni WebP | Usar otra imagen. |
| `FOTO_MUY_GRANDE` | La foto supera el tamaño permitido | Usar una foto más liviana. |

## ¿Qué hago si no deja reservar o elegir un horario?
| Código | Qué ve la persona | Qué hacer |
|---|---|---|
| `CIUDAD_SIN_COBERTURA` | Por ahora no atendemos en esa ciudad | No hay excepción posible, tampoco para la administración. |
| `ANTICIPACION_INSUFICIENTE` | Hay que reservar con más tiempo | Elegir un horario más adelante. |
| `FECHA_INVALIDA` | La fecha ya pasó | Elegir una fecha futura. |
| `DIA_SIN_ATENCION` | No atendemos ese día (festivo) | Elegir otro día. |
| `HORARIO_FUERA_DE_JORNADA` | El horario sale de la jornada | Elegir un horario que termine antes del cierre. |
| `HORARIO_NO_DISPONIBLE` | El horario ya no está libre | Elegir otro. |
| `HORARIO_SIN_CAMBIOS` | Es el mismo horario actual | Elegir uno distinto. |
| `CITA_SOLAPADA` | El profesional está ocupado o sin tiempo de traslado | Elegir otro horario. |
| `DEMASIADAS_RESERVAS_PENDIENTES` | Tiene reservas sin pagar | Terminar de pagar las pendientes o esperar a que venzan. |
| `SERVICIO_INACTIVO` | El servicio no está disponible | Revisar el catálogo. |
| `PERSONAL_NO_DISPONIBLE` | El profesional no está disponible | Elegir otro horario o profesional. |
| `REQUIERE_VETERINARIO` | Lo atiende un médico veterinario | Asignar un profesional con ese cargo. |
| `REQUIERE_ESTILISTA` | Lo atiende un estilista | Asignar un estilista. |

## ¿Qué hago si no deja cambiar, cancelar o cerrar una visita?
| Código | Qué ve la persona | Qué hacer |
|---|---|---|
| `CANCELACION_TARDIA` | Ya no puede cancelar desde la app | Recibir el caso por «Necesito ayuda»; lo decide la administración. |
| `CITA_YA_INICIADA` | La visita ya empezó | Ya no se cancela desde la cuenta del cliente ni se cambia de profesional. Si nadie atendió, se registra «No atendida». |
| `REPROGRAMACION_TARDIA` | Falta poco para la visita | Escalar a la administración. Tampoco puede reprogramarla: puede cancelarla o cambiar de profesional. |
| `CITA_NO_REPROGRAMABLE` | Ese estado no se reprograma | Solo se reprograman visitas programadas o confirmadas. |
| `CITA_NO_REASIGNABLE` | A esa cita no se le cambia el profesional | Solo se cambia en visitas programadas o confirmadas. |
| `CITA_MODIFICADA` | La cita cambió mientras la revisaba | Abrirla de nuevo y repetir. |
| `PROFESIONAL_NO_DISPONIBLE` | Ese profesional no puede tomarla | Elegir otro de la lista. |
| `PROFESIONAL_SIN_CAMBIOS` | Ya la atiende esa persona | Nada que cambiar. |
| `ESTADO_INVALIDO` | La acción no aplica en ese estado | Recargar y revisar el estado de la cita. |
| `VISITA_NO_INICIADA` | Aún no puede marcarla realizada | Esperar a la hora de inicio. |
| `FECHA_NO_ALCANZADA` | Aún no es el día de la visita | Esperar al día de la cita. |
| `FECHA_NO_ES_HOY` | «Voy en camino» es solo del día | Avisar el día de la visita. |
| `NO_ATENDIDA_PRONTO` | Aún no puede marcar «No atendida» | Esperar la hora que indica el mensaje. |
| `NOTA_REQUERIDA` | Falta la nota | Escribir qué ocurrió. |
| `MOTIVO_REQUERIDO` | Falta el motivo de la cancelación | Escribirlo: el cliente lo verá. |
| `YA_AVISADO` | Ya avisó que no puede atenderla | La administración ya lo sabe. |
| `SIN_AVISO` | No hay aviso que retirar | Recargar la pantalla. |
| `YA_DEVUELTA` | Ya tiene devolución o excepción | No se devuelve dos veces. |
| `SIN_PLAN` | La visita no usa un plan | No hay vigencia que ampliar. |
| `POLITICA_NO_ATENDIDA_INACTIVA` | La política de inasistencia está apagada | Escalar al propietario. |
| `YA_CALIFICADA` | La cita ya fue calificada | Solo se califica una vez. |

## ¿Qué hago si el error es de un plan o de un pago?
| Código | Qué ve la persona | Qué hacer |
|---|---|---|
| `PLAN_INACTIVO` | El plan no está disponible | Elegir otro plan. |
| `PLAN_YA_ACTIVO` | La mascota ya tiene ese plan | Revisar sus planes: puede haber un pago en curso. |
| `PLAN_VENCIDO` | El plan venció | Comprar otro o pagar la atención por separado. |
| `PLAN_SIN_USOS` | Ya usó las atenciones incluidas | Comprar otro o pagar por separado. |
| `SERVICIO_FUERA_DEL_PLAN` | El plan no incluye ese servicio | Pagarlo por separado. |
| `PLAN_FUERA_DE_VIGENCIA` | La fecha pasa el vencimiento | Elegir un día dentro de la vigencia o pagar por separado. |
| `SUSCRIPCION_INVALIDA` | El plan no sirve para esa mascota, no está activo o se pagó en otro modo de pago (de prueba o real) | Revisar de qué mascota es el plan. Si se pagó en otro modo, no sirve ahora: escalar al propietario. |
| `PAGO_REQUERIDO` | Esta atención se paga | Seguir al pago. |
| `PLAN_SIN_PRECIO` / `SERVICIO_SIN_PRECIO` | No tiene precio cobrable | La administración corrige el precio en el catálogo. |
| `PAGO_NO_PENDIENTE` | Ese pago ya no se puede continuar | Hacer la compra de nuevo cuando venza. |
| `PAGO_EN_PROCESO` | El pago se está confirmando | **No pagar otra vez.** Esperar el resultado. |
| `FIRMA_INVALIDA` | (No lo ve la persona) | Un aviso de la pasarela llegó con firma inválida: escalar a soporte técnico. |

## ¿Qué hago si el error sale en Devoluciones?
| Código | Qué ve la administración | Qué hacer |
|---|---|---|
| `DEVOLUCION_NO_REINTENTABLE` | Solo se reintentan las automáticas fallidas | Las manuales se marcan como devueltas. |
| `DEVOLUCION_EN_PROCESO` | La anulación sigue en curso | **No devolver por fuera**: podría pagarse dos veces. Esperar a que se cierre o pase a «Fallida». |
| `DEVOLUCION_OTRO_MODO` | El pago es del otro modo (prueba o real) | No se gestiona en el modo actual. |
| `PASARELA_NO_RESPONDE` | Wompi no respondió | No se cambió nada. Intentar más tarde. |
| `TRANSACCION_NO_COINCIDE` / `TRANSACCION_NO_ENCONTRADA` | Wompi no puede confirmar el cobro | Revisar el panel de Wompi. Ver [cierre verificado](../administrador/devoluciones.md). |
| `CIERRE_VERIFICADO_NO_PERMITIDO` | No procede cerrar con verificación | Solo aplica a una automática «Fallida» que Wompi no puede confirmar. |

## ¿Qué hago si el error sale en Catálogo, Personal o Finanzas?
| Código | Qué ve la administración | Qué hacer |
|---|---|---|
| `SERVICIO_REPETIDO` | Un servicio está dos veces en el plan | Dejarlo una sola vez. |
| `PLAN_CON_COMPRAS` | El plan ya tiene compras | Desactivarlo y crear otro con otro nombre. |
| `PLAN_BASE_INVALIDO` | El plan base no sirve para un anual | Elegir un plan por periodo, activo y con servicios. |
| `PLAN_ANUAL_DUPLICADO` | Ese base ya tiene anual activo | Desactivar el anterior antes. |
| `PLAN_ANUAL_VIGENCIA_FIJA` | La vigencia de un anual no cambia | No enviar otra vigencia. |
| `CUENTA_YA_ACTIVA` | El profesional ya activó | Enviar enlace de restablecimiento. |
| `CUENTA_PENDIENTE` | Aún no activó | Reenviar la activación. |
| `CUENTA_INACTIVA` | La cuenta está inactiva | Cambiar primero su «Estado» a «Disponible» en Personal. |
| `SIN_CUENTA` | El profesional no tiene cuenta | No hay correo que enviar. |
| `RANGO_DEMASIADO_GRANDE` | Demasiados movimientos para descargar | Acotar las fechas. |
| `SIN_VISITAS_POR_PAGAR` | No hay nada por pagar en ese periodo | Revisar las fechas. |
| `PORCENTAJE_SIN_DEFINIR` | Falta el porcentaje de la persona | Definirlo en Personal. |
| `TOTAL_CAMBIO` | El total cambió | Revisar la cifra nueva y confirmar otra vez. |
| `PRODUCCION_LIQUIDADA` | La visita ya se pagó al profesional | No se cambia en la app: el ajuste se hace por fuera. |

## ¿Qué hago si el error sale en «Necesito ayuda»?
| Código | Qué ve la persona | Qué hacer |
|---|---|---|
| `SOLICITUD_CERRADA` | La solicitud está cerrada | La persona abre otra; solo la administración reabre. |
| `DATOS_SIN_RESPUESTA` | No se puede cerrar sin responder | Responder la consulta de datos antes de cerrarla. |
| `LIMITE_SOLICITUDES` | Llegó al tope de solicitudes o mensajes | Lo escrito no se pierde. Puede escribir al correo de soporte que muestra el mensaje. |

## ¿Qué hago con un error al guardar datos de salud de la mascota?
| Código | Qué ve la persona | Qué hacer |
|---|---|---|
| `YA_REGISTRADO` | Ese dato ya está | Buscarlo en la ficha. Si la fecha es otra, corregir el que existe. |
| `MASCOTA_INACTIVA` | La mascota está dada de baja | No recibe datos nuevos. Si la baja fue un error, escalar. |
| `LIMITE_REGISTROS` | Llegó al máximo de registros | Retirar los que sobran. Si los necesita todos, escalar. |
| `REGISTRO_CAMBIO` | El dato cambió mientras lo miraba | Recargar, revisar de nuevo y repetir. |
| `REGISTRO_VERIFICADO` | Un veterinario ya lo verificó | El propietario no puede cambiarlo. Si está mal, escalar a la administración. |
| `FORMULA_NO_DISPONIBLE` | Esta visita no admite fórmula | Se formula en una visita confirmada desde su día, o realizada hasta 30 días después. |
| `FIRMA_REQUERIDA` | Falta la firma del veterinario | El veterinario la carga en «Perfil», en «Tu firma». |
| `TARJETA_REQUERIDA` | Falta la tarjeta profesional | La administración la registra en «Personal». |
| `FORMULA_VIGENTE` | La visita ya tiene una fórmula | Para emitir otra, o para cancelar, marcar «No atendida», reprogramar o cambiar de profesional la visita, anularla primero con el motivo. La anula quien la emitió; la administración, solo si esa persona está desactivada. |
| `FORMULA_ANULADA` | Ya estaba anulada | No hay que hacer nada más. |
| `ENVIO_YA_USADO` | Ese envío ya se usó | Revisar la fórmula de la visita y volver a pulsar «Emitir fórmula». |
| `NO_REQUIERE_VERIFICACION` | La agregó un veterinario | No hay que hacer nada. |
