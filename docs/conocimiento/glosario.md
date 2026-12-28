# Glosario

Cada término se define **una sola vez**, aquí. Los artículos de la base de conocimiento lo enlazan en vez de redefinirlo (ver [`README.md`](./README.md), regla 2). Cada definición dice de dónde sale (`Fuente`). Los números que se pueden configurar (anticipación, traslado, espera, plazos) **no se copian**: la fuente dice dónde mirarlos. Los precios y los planes tampoco: salen de la API.

## A–C
| Término | Qué significa | Fuente |
|---|---|---|
| **Administrador** | Rol de quien opera el negocio, desde escritorio: catálogo, equipo, citas, devoluciones, «Necesito ayuda» y Finanzas. | `README.md` (Roles y permisos) |
| **Anticipación mínima** | Tiempo mínimo que debe haber entre reservar y la hora de inicio de la visita. Es configurable; el valor vigente lo da `GET /api/v1/configuracion` (`cita_antelacion_min`). Solo la administración puede saltársela. | `apps/api/specs/api-contract.md` (configuración) |
| **Anual (plan)** | Plan de pago único que dura siempre 365 días y es una copia de un plan por periodo; editar o desactivar el plan base después no cambia lo ya vendido. | `apps/api/specs/data-model.md` (PLAN.periodo) |
| **Bandeja de ayuda** | Pantalla de la administración donde se leen y responden las solicitudes de «Necesito ayuda». | `apps/api/specs/features/11-ayuda.md` |
| **Calificación** | Puntaje de 1 a 5 y comentario que el cliente da a una cita **realizada**; una sola por cita. | `apps/api/specs/data-model.md` (CALIFICACION) |
| **Cita** | Una visita a domicilio agendada. Estados: *Pendiente de pago*, *Programada*, *Confirmada*, *Realizada*, *Cancelada* y *No atendida*. | `apps/api/specs/api-contract.md` (Transiciones de estado de CITA) |
| **Cliente** | Rol del dueño de una o más mascotas. | `README.md` (Roles y permisos) |
| **Cliente ausente** | Motivo de «No atendida» cuando nadie recibió la visita. | `apps/api/specs/api-contract.md` (Transiciones de estado de CITA) |
| **Confirmada / Programada** | *Programada*: la cita existe y está pagada o cubierta por un plan. *Confirmada*: el profesional asignado la aceptó. | `apps/api/specs/api-contract.md` |
| **Consentimiento** | Autorización que la persona acepta o retira y que queda registrada con su versión. Tres tipos: términos y condiciones, tratamiento de datos personales y datos de la mascota. | `apps/api/specs/features/09-legal-consentimientos.md` |
| **Consulta / reclamo (de datos personales)** | Dos tipos de solicitud de «Necesito ayuda» sobre los datos de la persona; cada una tiene un plazo en días hábiles y nunca se cierra sola. Los plazos están en la spec. | `apps/api/specs/features/11-ayuda.md` |

## D–M
| Término | Qué significa | Fuente |
|---|---|---|
| **Devolución** | Registro de que hay que devolver el dinero de una atención pagada y cancelada. Estados: *Solicitada*, *Procesada*, *Fallida* y *Pendiente manual*; método *pasarela* (se intenta anular el pago en Wompi) o *manual* (la administración la hace y la marca devuelta). Un plan no genera devolución de dinero: se devuelve el uso. | `apps/api/specs/data-model.md` (DEVOLUCION) |
| **En camino** | Aviso del profesional de que va hacia la casa, con una llegada estimada que él declara (sin GPS). | `apps/api/specs/features/05-citas.md` |
| **Excepción (de «No atendida»)** | Decisión de la administración que devuelve el dinero o el uso aunque la inasistencia fue del cliente; queda registrado quién, cuándo y por qué. | `apps/api/specs/api-contract.md` (`PATCH /citas/:id/no-atendida`) |
| **Finanzas** | Sección de la administración: ingresos, movimientos, planes vendidos, producción y pagos a profesionales. Los pagos de prueba no suman. | `apps/api/specs/features/10-finanzas.md` |
| **Liquidación** | Pago registrado a un profesional por un rango de fechas. | `apps/api/specs/data-model.md` (LIQUIDACION) |
| **Mascota** | Animal de un cliente. Estados: *Activa*, *Inactiva* y *Fallecida*; solo una mascota activa agenda. | `apps/api/specs/data-model.md` (MASCOTA) |
| **Migración** | Archivo SQL que cambia la base de datos (`db/migrations/NNN_nombre.sql`). `GET /api/v1/health` informa cuántas faltan por aplicar. | `apps/api/specs/data-model.md` (Mapa de migraciones) |

## N–S
| Término | Qué significa | Fuente |
|---|---|---|
| **«Necesito ayuda»** | Función de la app con la que un cliente o un profesional escribe una solicitud y recibe la respuesta en la app y por correo. | `apps/api/specs/features/11-ayuda.md` |
| **No atendida** | Estado de una cita a la que nadie asistió, con motivo *Cliente ausente* o *Profesional no asistió*. Con *Cliente ausente* no se devuelve el valor y el uso del plan se descuenta; con *Profesional no asistió* se devuelve. | `apps/api/specs/api-contract.md` (Transiciones de estado de CITA) |
| **Pago** | Cobro de un plan o de una atención individual. Estados: *Aprobado*, *Rechazado*, *Pendiente* y *Reembolsado*. Se identifica con una **referencia**. | `apps/api/specs/data-model.md` (PAGO) |
| **Pago de prueba** | Pago del sandbox de Wompi, marcado para que no cuente como ingreso real. | `apps/api/specs/data-model.md` (migración 019) |
| **Pasarela** | Servicio que procesa el pago con tarjeta, PSE u otros medios. Hoy: **Wompi** (sandbox para pruebas y producción para cobros reales). | `DEPLOYMENT.md` (sección 5) |
| **Pendiente de pago** | Estado de una cita individual mientras se paga: el horario se retiene un tiempo limitado; si el pago se rechaza o vence, se libera. | `apps/api/specs/api-contract.md` |
| **Personal / profesional** | Rol de quien atiende en la casa. Cargos: médico veterinario, auxiliar, estilista, entrenador, cuidador. | `apps/api/specs/data-model.md` (PERSONAL) |
| **Plan** | Conjunto de servicios con cantidades por un periodo. Sus precios y contenido salen de la API, no de este glosario. | `GET /api/v1/planes`; `apps/api/specs/features/03-catalogo.md` |
| **POR COMPLETAR** | Marca de un dato que falta y que el propietario debe entregar. No se reemplaza con una suposición. | `docs/conocimiento/README.md` (regla 5) |
| **Producción (del profesional)** | Valor que genera cada visita para un profesional, sobre el que se calcula su pago según su porcentaje. | `apps/api/specs/features/10-finanzas.md` |
| **Recordatorio** | Correo automático antes de una visita o de un control o vacuna de la mascota. | `apps/api/specs/features/09-notificaciones.md` |
| **Reprogramar** | Mover una cita a otro horario conservando el pago o el uso del plan; no devuelve nada. | `apps/api/specs/features/05-citas.md` |
| **Retención** | Borrado de solicitudes de ayuda antiguas. **Apagada**: no se borra nada hasta que el abogado fije los plazos. | `DEPLOYMENT.md` (Migración 021) |
| **RLS** | Seguridad por filas de PostgreSQL, activada en todas las tablas sin políticas: la API REST automática de Supabase no ve datos. | `apps/api/SECURITY.md` |
| **Servicio** | Atención individual del catálogo (consulta, vacunación, baño y peluquería, desparasitación…). Precio y duración salen de la API. | `GET /api/v1/catalogo/publico`; `apps/api/specs/features/03-catalogo.md` |
| **Sesión revocable** | Al cambiar o restablecer la contraseña, o al desactivar la cuenta, los accesos anteriores dejan de servir. | `apps/api/SECURITY.md` |
| **Suscripción** | Un plan contratado para una mascota. Estado visible: *Pendiente*, *Vigente*, *Agotado* (se usó todo), *Vencido* o *Cancelada*. | `apps/api/specs/data-model.md` (SUSCRIPCION) |

## T–Z
| Término | Qué significa | Fuente |
|---|---|---|
| **Traslado** | Margen que se deja entre el fin de una visita y el inicio de la siguiente del mismo profesional. Es configurable; el valor lo da `GET /api/v1/configuracion` (`cita_traslado_min`). No se suma a la duración del servicio ni se cobra. | `apps/api/specs/api-contract.md` (configuración) |
| **Uso (de un plan)** | Cada servicio del plan que ya se gastó. Una cita lo consume mientras esté Programada, Confirmada o Realizada (o «No atendida» con motivo *Cliente ausente* y sin excepción). | `apps/api/specs/data-model.md` (migración 016) |
| **Visita** | Lo que ocurre en la casa: el profesional llega, atiende y registra el tratamiento. La cita es su reserva. | `PRODUCT.md` |
