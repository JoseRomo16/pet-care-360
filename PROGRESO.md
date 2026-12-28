# Progreso: plan de QA y Finanzas

Orden vigente (cola de la noche del 28 al 29 de diciembre; sustituye al anterior): **planes anuales desde el panel** → QA PR C (roles conectados) → Finanzas PR 1 (ingresos) → Finanzas PR 2 (profesionales) → QA PR D (salud y pulido) → docs/orden-y-vigencia (solo si existe `PLAN_DOCUMENTACION_RAG.md`). Cada rama sale de la anterior y cada PR dice de cuál depende; **ninguno se integra solo: los integra el propietario, en ese orden**.
Reglas: un PR a la vez; se corren todas las pruebas contra una base local, se abre el PR sin integrarlo y se espera su CI en verde. Esta noche el propietario autorizó seguir de un PR al siguiente sin esperar aprobación de las listas de archivos; la integración sigue siendo suya.

| # | PR | Rama | Estado |
|---|----|------|--------|
| 0 | Documentos del plan (`INFORME_QA_PETCARE.md`, `PLAN_FINANZAS.md`, este archivo) | `docs/plan-qa-y-finanzas` | Integrado (#16) |
| 1 | QA PR A: visita segura, inasistencias y cancelaciones | `fix/visita-segura` | Integrado (#19). Política de inasistencia **activa por defecto**; incluye `/ayuda` y la ronda de QA (`docs/qa/RONDA_A.md`) |
| 2 | QA PR B: solo Pasto, reservas con 2 horas y traslado | `feat/pasto-y-reservas` | Integrado (#22, 28 de diciembre). La migración 017 ya estaba aplicada y registrada en Supabase; producción verificada con lecturas (ver «Estado real de producción») |
| 3 | Tarea C: aviso de migraciones pendientes + reintento de pago con menos de 2 h | `feat/migraciones-y-reintento-pago` | Integrado (#23, 28 de diciembre). Sin migración nueva ni variables nuevas. Producción verificada con lecturas: `/health` con `migraciones_pendientes: 0`. Detalle: sección «Tarea C» |
| 3b | Arreglo de pruebas que dependían de la fecha y la hora (solo pruebas, sin tocar `src`) | `fix/ci-fechas-y-horas` | Integrado (#24, 28 de diciembre); el CI de `main` volvió a verde. Sección «Arreglo de pruebas…» más abajo |
| 4 | Planes anuales desde el panel (Tarea B) | `feat/planes-anuales-panel` | **Integrado (#25, 28 de diciembre).** Sin migración ni variables nuevas. Sección «Planes anuales desde el panel» más abajo |
| 5 | QA PR C: roles conectados | `feat/roles-conectados` | **Integrado (#26, 28 de diciembre).** La migración 018 ya estaba aplicada y registrada en Supabase (18 migraciones) y `ADMIN_AVISOS_CORREO` ya está configurada en Render. Sección «Roles conectados» más abajo |
| 6 | Finanzas PR 1: ingresos | `feat/finanzas-ingresos` | **PR abierto, sin integrar** (su base ya es `main`, porque el #26 está integrado). **Lleva la migración 019: aplicarla en Supabase justo ANTES de integrar** (pasos y consulta de revisión en `DEPLOYMENT.md`). Sección «Finanzas PR 1» más abajo |
| 7 | Finanzas PR 2: profesionales | `feat/finanzas-profesionales` | **PR abierto, sin integrar** (sale de la rama del PR 6; depende de él). **Lleva la migración 020: aplicarla en Supabase ANTES de integrar y volver a ejecutar `02_supabase_app_role.sql`.** Sección «Finanzas PR 2» más abajo |
| 8 | QA PR D: salud y pulido | `feat/salud-y-pulido` | **PR abierto, sin integrar** (sale de la rama del PR 7; **no depende de Finanzas en el código**: va después solo por el orden de la cola). **Sin migración.** Sección «Salud y pulido» más abajo |

## Pendiente fuera de estos PR
- Datos legales y de contacto reales (P1-6): los entrega el propietario; no se inventan.
- Revisión legal de Términos y Privacidad (Ley 1480). Los Términos v2026-12-27 (cancelación a 2 h, inasistencia) y la política de inasistencia ya están activos; el QA PR B sube Términos y Política de datos a **v2026-12-28** (Pasto, 2 h, traslado, ciudad de la visita) y falta la revisión del abogado antes de abrir al público. Pendientes para esa revisión: la jurisdicción «Pasto, Nariño» y la frase de reprogramación (conserva el pago o el uso; no devuelve nada).
- Canal de ayuda: con el QA PR B, `landing/contacto.ts` trae el correo de soporte (se ve en `/ayuda`, el pie de la portada y «Mis citas»); teléfono y WhatsApp siguen vacíos y no se muestran hasta que el propietario los entregue. Las respuestas a los correos automáticos ya llegan a `petcare360.soporte@gmail.com` (el «Responder a» de los correos es el buzón de soporte; antes este punto estaba pendiente).
- QA PR A: la migración 016 ya está aplicada en Supabase y los Términos v2026-12-27 estuvieron activos hasta el QA PR B.
- **Antes de abrir al público:** desactivar (no borrar) «Plan Básico QA» y los dos servicios de prueba (consulta veterinaria a domicilio y baño y peluquería a domicilio, los del catálogo anterior), y reemplazar a los dos profesionales de prueba por los reales.
- Migraciones: las 001 a 018 están aplicadas y registradas en Supabase (la 017, `cita.ciudad_atencion`, se aplicó antes de integrar el #22; verificado: sin nulos, valor por defecto «Pasto», 5 citas en Pasto, `petcare_app` lee y escribe la columna; la 018, `cita.no_puede_*`, se aplicó antes de integrar el #26). Faltan la 019 (antes del #27) y la 020 (antes del #28, más volver a ejecutar `02_supabase_app_role.sql`); las aplica el propietario y avisa antes de cada integración.
- Catálogo oficial: **cargado en producción por el propietario desde el panel** (4 servicios, 2 planes y 2 anuales; no por código ni por PR; ver «Decisiones del 28 de diciembre»).
- Vacunas: la lista de `apps/web/src/lib/vacunas.ts` es una propuesta técnica; **un veterinario debe revisarla antes de abrir al público** (no bloquea el #29).
- Datos de la empresa «POR COMPLETAR» en `legal/responsable.ts` (razón social, NIT, domicilio, teléfono, horario, RNBD): la web solo avisa; `LEGAL_COMPLETO` aún no bloquea nada.
- Contraseña máxima de 15 caracteres: integrada (#17). Si se prefiere un tope de 20 a 32, es un cambio de una constante.
- Soporte: remitente y buzón configurados (#20; variables `MAIL_FROM`, `SOPORTE_CORREO`, `SOPORTE_NOMBRE`). Falta el formulario «Necesito ayuda» con su tabla de solicitudes y la pantalla de administrador.

## Decisiones del propietario (QA PR B y otros)
- **Datos legales:** correo de datos y de soporte `petcare360.soporte@gmail.com`; área de datos «Soporte PetCare 360»; jurisdicción Pasto, Nariño (la revisión del abogado es una nota interna: no se muestra en la página); cobertura Pasto, Nariño; pasarela Wompi; correo Brevo. **POR COMPLETAR:** razón social, NIT, domicilio, teléfono o WhatsApp (en la portada, vacío), horario, RNBD. Dominio provisional `https://petcare-web-765h.onrender.com`, en un solo lugar para cambiarlo.
- **`LEGAL_COMPLETO`:** solo aviso con la lista de campos pendientes; no es bloqueo hasta que el propietario lo confirme.
- **Otra ciudad:** el aviso sale al agendar; la API rechaza reserva y pago. Selector de ciudad solo si hay más de una; la portada dice que se atiende en Pasto.
- **Mínimo de 2 h:** solo el administrador puede saltárselo. **Traslado de 30 min:** también lo respeta el administrador; las citas existentes no se mueven pero cuentan al calcular horarios nuevos.
- **Teléfono y documento:** celular de 10 dígitos que empieza por 3 (con o sin +57), guardado en un solo formato; CC de 6 a 10 dígitos; CE y PAS alfanuméricos de 5 a 20; **sin TI** (la app es solo para mayores, migración 011). Las cuentas con datos antiguos siguen entrando.
- **Reprogramar:** conserva el pago o el uso y no devuelve nada; los Términos decían «si cancelamos o reprograma… siempre se devuelve». Se corrige la frase y se lleva a la revisión legal.
- **Precio del Plan Integral:** $330.000 (migración 015); la tabla de `DEPLOYMENT.md` decía $240.000 y se corrigió.

## Decisiones del 28 de diciembre
- **Catálogo oficial** (precios y duraciones del seed; **no se carga nada por código ni en producción desde un PR: se hace desde el panel**): Consulta general 40 min $60.000; Vacunación 20 min $45.000; Baño y peluquería 60 min $50.000; Desparasitación 20 min $35.000; Plan Básico $90.000 (30 días), Plan Integral $330.000 (90 días), anuales $918.000 y $1.122.000 (365 días). «Plan Básico QA» y los dos servicios de prueba se **desactivan**, no se borran.
- **Planes anuales desde el panel** (aprobado, en su propio PR): las cantidades se muestran antes de guardar y no dependen del nombre del plan; un plan que ya tiene compras no puede cambiar su contenido (así editar el plan base no altera los anuales ya vendidos).
- **Aviso de migraciones** (Tarea C, este PR): solo aviso; sin bloqueo ni variable que bloquee; `/health` responde siempre 200 y muestra solo la cantidad; los nombres van al registro; si había pendientes se vuelve a comprobar cada cierto tiempo.
- **Reintento de pago** (Tarea C, este PR): si ya existe una reserva pendiente vigente del mismo cliente, se le devuelve sin exigir otra vez la anticipación de 2 h.
- **«Otra ciudad» en el registro:** no se ofrece por ahora.

## Estado real de producción (28 de diciembre de 2026)
- Supabase: migraciones 001 a 017 aplicadas y registradas; `db:migrate` no repite la 015.
- QA PR B (#22) integrado y desplegado en Render. Verificado solo con lecturas: `/api/v1/health` ok; `/api/v1/configuracion` devuelve Pasto, 120 y 30; `/api/v1/catalogo/publico` responde; la web carga y `/terminos` muestra la versión del 28 de diciembre de 2026 (Pasto, Nariño, 2 horas, correo de soporte; sin notas del abogado).
- La 015 **no creó los planes anuales**: dependen de «Plan Básico» y «Plan Integral», que no existen en producción. Hoy solo existen «Plan Básico QA» ($90.000) y dos servicios de prueba (consulta veterinaria a domicilio, 45 min, $60.000; baño y peluquería a domicilio, 60 min, $45.000). El catálogo oficial está por crear (propuesta aparte).
- Render tiene desplegado el PR #20 con las variables de correo configuradas. Un correo real de recuperación llegó con el nombre y el «Responder a» correctos.
- La dirección visible del remitente es la del proveedor de correo (brevosend.com); usar la marca exige un dominio propio.
- Pendiente de probar por el propietario: inicio de sesión y aceptación de los Términos nuevos.
- **Actualización del 28 de diciembre (mediodía), por lo que informó el propietario:** #25 y #26 integrados; migración 018 aplicada y registrada en Supabase (18 migraciones); `ADMIN_AVISOS_CORREO` configurada en Render; catálogo oficial cargado (4 servicios, 2 planes y 2 anuales), con lo que el punto anterior sobre los planes anuales ya no aplica. Lo que sigue pendiente está en «Antes de abrir al público», más arriba. Desde el repositorio solo se leyó `/api/v1/health`; no se tocó Supabase, las variables de Render ni los datos de producción.

## QA PR B: solo Pasto, reservas con 2 horas y traslado (PR #22, integrado)
**Hecho:** la migración `apps/api/db/migrations/017_ciudad_atencion.sql` se aplicó en Supabase antes de integrar. **Variables en Render** (todas opcionales; sirven los valores por defecto, no se cambió ninguna): `CIUDADES_COBERTURA=Pasto`, `CITA_ANTELACION_MIN=120`, `CITA_TRASLADO_MIN=30`.

Qué cambia:
- **Cobertura (P1-4):** la lista de ciudades sale de `CIUDADES_COBERTURA` y la web la lee de `GET /api/v1/configuracion`; agregar una ciudad no pide código. La ciudad es un selector (con una sola ciudad no hay selector: «Atendemos en Pasto»). Registro, perfil, personal (admin) y Agendar usan el mismo componente. La ciudad de la visita se guarda en `cita.ciudad_atencion` y la usan la hoja de visita y «Cómo llegar». La API responde 422 `CIUDAD_SIN_COBERTURA` antes de cobrar en `POST /pagos/checkout-cita` y en `POST /citas`; `POST /pagos/checkout` (planes) solo mira la ciudad del perfil. Quien vive en otra ciudad puede tener cuenta y entrar; el aviso sale al agendar.
- **Anticipación de 2 h (§6.1, P3-5):** `POST /pagos/checkout-cita`, `POST /citas`, la disponibilidad y el NUEVO horario al reprogramar. No aplica a la compra de planes ni al pago aprobado tarde (`aplicarACita` solo revisa el traslado; si el horario ya no está libre, se mantiene la devolución). Solo el administrador se salta las 2 h (respeta ciudad y traslado). El diálogo de reprogramar abre en el día actual de la cita (P3-6).
- **Traslado de 30 min (§6.4):** entre el fin de una visita y el inicio de la siguiente del MISMO profesional, en los dos sentidos; no se suma a la duración que ve el cliente ni se exige tras la última visita del día. Una sola función (`utils/agenda.js`) para disponibilidad, reserva, asignación y pago tardío. **La capacidad baja:** de unas 10 a 7 consultas o baños por profesional al día y de 20 a 10 vacunaciones.
- **Celular y documento (P2-6):** celular colombiano de 10 dígitos que empieza por 3 (con o sin +57; se guarda siempre con 10 dígitos); CC de 6 a 10 dígitos, CE y PAS alfanuméricos de 5 a 20, sin TI. Web y API comparten reglas (hay una prueba que verifica que coinciden). Las cuentas con datos antiguos siguen entrando y solo se valida el campo que se cambia.
- **Datos legales (P1-6):** `legal/responsable.ts` y `landing/contacto.ts` con los datos entregados; lo que falta aparece como «POR COMPLETAR» con un aviso discreto. Dominio provisional en un solo lugar (`sitioUrl`).
- **Versiones legales:** Términos y Política de datos suben a **2026-12-28**; la autorización de datos de mascota no cambia (2026-12-21). Al próximo inicio de sesión se le pedirá aceptar de nuevo a **todas las cuentas existentes** (clientes, personal y administración) menos las 4 de demostración, que el seed ya deja al día. Si se integra otro día, ajustar la fecha en `responsable.ts` y `versiones.js`.

Qué probar a mano en producción (después de integrar):
1. Entrar con una cuenta existente: debe pedir aceptar Términos y Política nuevos; al aceptar, entra sin más avisos.
2. Registro: celular `+57 300 123 4567` y cédula con puntos se aceptan; un celular que empieza por 2 o una cédula de 4 dígitos se rechazan con el formato esperado; no hay campo de ciudad (solo «Atendemos en Pasto»).
3. Agendar: el primer día propuesto es hoy solo si cabe una visita con 2 h de margen (a la 1:36 p. m. el primer horario es 4:00 p. m.; a la 1:30 p. m. en punto, 3:30 p. m.); con una cuenta de otra ciudad, el aviso «Por ahora solo atendemos en Pasto» aparece al agendar y no deja continuar hasta elegir Pasto.
4. Traslado: con una visita a las 9:00 (vacunación de 20 min) el siguiente horario del mismo profesional es 10:00; después de una consulta de 40 min, 10:30. El administrador también lo respeta.
5. Detalle de la cita: muestra la ciudad de la visita y «Cómo llegar» abre el mapa con la ciudad. El correo de soporte aparece en el detalle cuando ya no se puede cancelar desde la app (faltan menos de 2 h), en `/ayuda` y en el pie de la portada.
6. Reprogramar: el diálogo abre en el día de la cita; mover a un horario con menos de 2 h dice que no se puede (el administrador sí puede).
7. `/terminos` y `/privacidad`: muestran Pasto, Nariño, el correo de soporte y la lista de datos por completar; no aparece ninguna nota del abogado.

## Tarea C: aviso de migraciones pendientes y reintento de pago (PR #23, integrado)
Sin migración nueva y sin variables nuevas en Render.

Qué cambia:
- **Aviso de migraciones pendientes:** al arrancar, la API compara los archivos de `db/migrations` con la tabla `schema_migrations` y, si falta alguna, lo dice en el registro (tipo `sistema.migraciones_pendientes`, con la cantidad y los **nombres**). Solo **lee**: no aplica nada, no frena el arranque y no hay ninguna variable que lo vuelva bloqueante. Mientras queden pendientes —o no se pueda leer la tabla— vuelve a comprobar cada 5 minutos y solo vuelve a hablar cuando el resultado cambia; al quedar al día se detiene.
- **`GET /api/v1/health`:** sigue respondiendo siempre `200` y ahora trae `migraciones_pendientes`: **solo la cantidad** (`0` = al día; `null` = todavía no se comprobó o no se pudo leer la tabla). Lee el dato guardado en memoria: no consulta la base en cada ping de Render. Los nombres nunca salen por aquí.
- **Reintento de pago con menos de 2 h:** si el cliente ya tiene SU reserva pendiente y vigente de ese mismo horario, `POST /api/v1/pagos/checkout-cita` se la devuelve sin exigir otra vez la anticipación (la cumplió al apartarla; el reloj siguió corriendo mientras pagaba). Sigue valiendo todo lo demás: ciudad, mascota, servicio y que la hora no haya pasado. Una reserva **nueva**, de **otro** cliente, **vencida** o de una hora que ya empezó se rechaza como siempre. Un guardia dentro de la transacción cubre la carrera «la reserva vence justo entre la comprobación y el pago».

**Riesgo que se comprobó (no ocurrió):** si el rol `petcare_app` no tiene permiso de lectura sobre `schema_migrations` (la tabla la creó otro rol), `/health` mostrará `null` y el registro dirá `GRANT SELECT ON schema_migrations TO petcare_app;`. No rompe nada. En producción `/health` mostró `0`, o sea que `petcare_app` sí puede leer la tabla y no hace falta el permiso. Ese permiso, de hacer falta, solo lo da el propietario, a mano, en el SQL Editor de Supabase; el código no lo hace.

Qué probar a mano:
1. Local: `curl http://localhost:3000/api/v1/health` devuelve `{"status":"ok","service":"petcare360-api","migraciones_pendientes":0}` con la base al día.
2. Apagar la API, borrar una fila de `schema_migrations` en una base **local** y arrancar de nuevo: el registro avisa con el nombre de la migración y `/health` pasa a `1` (sigue en 200). Volver a insertar la fila: a los 5 minutos `/health` vuelve a `0`.
3. Reintento: apartar un horario con más de 2 h, esperar a que falten menos de 2 h (o congelar el reloj en las pruebas) y repetir el pago: es la misma reserva, no una nueva. Otro horario con menos de 2 h sigue rechazado.
4. Producción (después de integrar, solo lectura): `/api/v1/health` debe mostrar `0`. Si muestra `null`, mirar el registro de Render. **Verificado el 28 de diciembre: `0`.**

## Arreglo de pruebas que dependían de la fecha y la hora (`fix/ci-fechas-y-horas`)
Solo pruebas: no cambia `src` ni el comportamiento de la aplicación, sin migración ni variables.

**Por qué:** tras integrar el #23 el CI de `main` quedó en rojo por tres pruebas que ya eran frágiles (reproducido también sobre el código anterior al #23). Las tres fallan en la madrugada de Colombia o en ciertas fechas; por eso un PR probado de día salía verde y el mismo código salía rojo de noche.
- **`reprogramar.test.js` («no reprograma Realizadas»):** «Realizada» solo se permite desde la hora de inicio y la prueba dejaba la cita de HOY a las 10:00, así que fallaba entre las 00:00 y las 10:00. Ahora la cita es de AYER y se comprueba que el cambio a «Realizada» responde 200 (antes no se revisaba y el error salía un paso después).
- **`plan.spec` (festivo):** `diaFuturo(14)` cayó en el 11 de enero de 2027 (Reyes Magos) y la API rechazó la cita. `diaFuturo(N)` ahora es el N-ésimo día **atendible** (sin festivos; los domingos sí se atienden), por lo que 14 y 15 nunca coinciden. Los festivos salen de la misma función de la API.
- **`personal.spec` («voy en camino»):** la agenda marca «Siguiente» a la primera visita del día por hora y otras pruebas crean visitas relativas a «ahora» (+45 y −90 min); de madrugada una quedaba antes que la de las 05:00. La visita de esta prueba pasa a las 00:00 y las relativas nunca empiezan antes de las 00:01.
- **Fin de la visita relativa:** sumar 30 minutos a un `TIME` da la vuelta a medianoche y viola el CHECK `cita_horas` (`hora_fin > hora_inicio`): pasaba con +45 entre las 22:45 y las 23:14 y con −90 entre la 01:00 y la 01:29. Desde las 23:30 el fin se acota a las 23:59:59.

**Cómo se validó:** `e2e/fechas-relativas.spec.ts` (nueva) simula los 1440 minutos del día con los tres desplazamientos y un año de calendario como «hoy». La prueba de reprogramar se corrió con el reloj congelado a las 00:10, 01:15, 05:30, 12:00, 19:30 y 23:00: la versión anterior falla a las tres primeras y la nueva pasa en las seis.

## Finanzas PR 1: ingresos (`feat/finanzas-ingresos`)
> **Aplicar la migración `019_pagos_prueba.sql` en Supabase ANTES de integrar** (agrega `pago.es_prueba`; sin ella no se puede pagar). Pasos y qué hacer con pagos reales previos en `DEPLOYMENT.md`. No se marcó ningún pago en producción.

- **Qué hay:** `/admin/finanzas` con tres pestañas: **Resumen** (cobrado, devuelto, neto frente al periodo anterior, gráfico de barras propio con tabla equivalente, por devolver), **Movimientos** (pagos y devoluciones con filtros, paginación y descarga CSV) y **Planes vendidos** (cliente, mascota, plan, vencimiento, estado y usos). Cifra «Ingresos de hoy» en el Panel.
- **Reglas:** cobrado = pagos Aprobado + Reembolsado por fecha de pago; devuelto = devoluciones Procesada por fecha de proceso; neto = cobrado − devuelto (no descuenta la comisión de la pasarela). Días en America/Bogota. Solo se ven los pagos del modo activo (prueba o real). Detalle: `apps/api/specs/features/10-finanzas.md`.
- **Decisiones:** (1) «por devolver» es lo pendiente **hoy**, no depende del periodo; (2) la 019 marca como prueba lo que ya existe (el propietario solo usó el sandbox) y no reclasifica al repetirse; (3) en el celular, **Devoluciones** sale de la barra inferior del administrador (6 destinos no caben) y se alcanza desde el Panel («Devoluciones por resolver») y desde Finanzas; (4) el filtro de periodo no aplica a «Planes vendidos» (muestra el estado de hoy); (5) no se agregó `finanzas:demo` (los datos de prueba salen de comprar de verdad con la pasarela simulada).
- **Pruebas:** `apps/api/tests/finanzas.test.js` (19: permisos, rangos, 23:30 de Bogotá, devolución que mueve el día, pendientes y rechazados fuera, modo real, CSV con fórmulas y suma = neto, límite de 10.000 filas, planes con usos que se recuperan o se pierden, migración 019 en un esquema temporal) y `apps/web/e2e/finanzas.spec.ts` (comprar → ver → filtrar → descargar CSV → plan vendido; un cliente no entra).

## Finanzas PR 2: profesionales (`feat/finanzas-profesionales`)
> **Aplicar la migración `020_produccion_profesional.sql` en Supabase ANTES de integrar y volver a ejecutar `db/security/02_supabase_app_role.sql`** (tablas nuevas). Pasos completos en `DEPLOYMENT.md`. No se ejecutó nada en producción, ni `finanzas:rellenar`.

- **Qué hay:** una cuarta pestaña **Profesionales** en `/admin/finanzas`: tabla comparativa (visitas realizadas, canceladas, con cliente ausente y no asistidas; producido; porcentaje; ganado; por pagar; calificación), detalle visita por visita, **Registrar pago** (persona, periodo, visitas y total; «la app no transfiere dinero») e historial de pagos. Alertas de profesionales sin porcentaje y de visitas realizadas sin cobro (con enlace a la cita). El Resumen suma «Servicio prestado»: lo producido del periodo y lo `por prestar` de planes vigentes. En **Personal → Editar** hay un campo «Porcentaje de pago».
- **Reglas:** una sola función (`finanzas/produccion.js`) decide el valor de cada visita, dentro de la misma transacción que la cierra. `Realizada` y «Cliente ausente» producen; «Profesional no asistió», canceladas y excepciones valen $0. Individual = lo pagado; plan = su parte del precio, congelada al comprar; sin pago = `sin_cobro` ($0 y alerta). El porcentaje y el valor se congelan al registrar la visita; **sin porcentaje el monto es «sin definir», nunca $0**, y no se puede pagar. Corregir una visita ya pagada → 409.
- **Decisiones:** (1) `finanzas:rellenar` por defecto solo **simula**; escribe con `--aplicar`; (2) los conteos de visitas vienen de la agenda y los montos solo del modo activo (prueba o real); (3) `medio_pago` del pago a profesionales: Transferencia, Efectivo u Otro; (4) la tabla incluye inactivos solo con actividad o saldo; (5) borrar la fila de producción cuando una excepción la deja en $0 (en vez de dejarla en 0).
- **Pruebas:** `apps/api/tests/finanzas_profesionales.test.js` (permisos, validación, criterios de aceptación del plan con montos exactos, valores congelados, sin cobro, sin porcentaje, liquidaciones y su carrera, excepciones con 409, falla de registro que revierte la cita, modo real, script de relleno y la migración 020 en un esquema temporal) y `apps/web/e2e/finanzas-profesionales.spec.ts`.

## Roles conectados (`feat/roles-conectados`, QA PR C)
> **Integrado (#26).** La migración `018_profesional_no_puede.sql` se aplicó en Supabase antes de integrar (aditiva e idempotente: dos columnas nulas en `cita`; la API nueva las lee al listar citas, así que sin ella `GET /citas` falla). **`ADMIN_AVISOS_CORREO` ya está configurada en Render**: sin ella el aviso «no puedo» no sale por correo y solo se ve en el panel.

**Correcciones tras la revisión del PR:** (a) cada aviso «no puedo» nuevo de una misma cita (tras reasignarla, reprogramarla o confirmarla) vuelve a llegar a la administración, y el doble clic sigue sin duplicarlo; (b) «No puedo atenderla» y «Cambiar profesional» se rechazan con `CITA_YA_INICIADA` si la visita ya empezó, y la web oculta esos botones.

Qué cambia, por punto del informe de QA (§4):
- **P2‑1** El comprobante del pago dice «tu cita está programada» (la cita queda `Programada` hasta que el profesional la confirma), con su nombre y qué esperar.
- **P2‑2** Correo al cliente cuando el profesional **confirma** y **uno** al terminar la visita (resumen + invitación a calificar). No hay un tercero al registrar el tratamiento: el detalle de lo hecho queda en la app.
- **P2‑3** «No puedo atenderla» en la visita del profesional (motivo obligatorio). No cambia el estado ni avisa al cliente; la administración lo ve (chip «Avisó que no puede», alerta en el detalle y correo).
- **P2‑4** El administrador puede **agendar una cita** («Nueva cita»: busca la mascota, servicio y horario libre; sin cobro) y **cambiar al profesional** de una visita (solo aparecen quienes pueden tomarla; la visita vuelve a «Programada» y se avisa al cliente, al nuevo y al anterior).
- **P2‑5** La lista de citas del administrador muestra al cliente; el detalle suma profesional, cobertura o pago, devolución y calificación.
- **P2‑7** Un profesional invitado que aún no activó su cuenta **no recibe visitas** (ni aparece en el catálogo, la disponibilidad ni las opciones de cambio). El panel de Personal lo dice y el contador «Profesionales disponibles» ya no lo cuenta.
- Pruebas: `apps/api/tests/roles_conectados.test.js` (34; incluye doble clic, dos cambios simultáneos, el segundo aviso tras reasignar o reprogramar y la visita ya empezada con el reloj congelado) y `apps/web/e2e/roles-conectados.spec.ts` (4: el flujo de punta a punta pedido, «No puedo atenderla» → cambio de profesional, visita ya empezada sin esos botones, y «Nueva cita»). Con la mutación del criterio de «asignable» y quitando los avisos, las pruebas fallan (comprobado).

Qué probar a mano (local): crear un profesional con cuenta y mirar que no aparece para agendar hasta activarla; pagar una cita, entrar como el profesional (ve la alergia), confirmar y mirar el correo en Mailpit; pulsar «No puedo atenderla» y, como administrador, «Cambiar profesional»; crear una cita desde «Nueva cita».

## Salud y pulido (`feat/salud-y-pulido`, QA PR D)
> **Sin migración.** Cambios de API aditivos: `GET /mascotas/vacunas-pendientes`, `GET /citas/historial`, `cargo_requerido` en los servicios y `correo` en la respuesta de `POST /auth/activar`. Nada se carga ni se toca en producción.

Qué cambia, por punto del informe de QA (§5):
- **P2‑8** El Inicio del cliente muestra una tarjeta «Vacuna vencida» por mascota (`GET /mascotas/vacunas-pendientes`, solo `Vencida`) con el botón «Agendar vacunación», que abre Agendar con la mascota y el servicio de vacunación ya elegidos (`?mascota=&servicio=`).
- **P2‑9** Al registrar una vacunación el profesional elige la vacuna de una lista: primero las que la mascota ya tiene (con su mismo texto, así la nueva aplicación cuenta como la misma y la anterior deja de figurar «Vencida»), luego unas pocas comunes por especie y «Otra». La lista (`apps/web/src/lib/vacunas.ts`) es una **propuesta mía para que la revise el equipo veterinario**; se cambia en un solo sitio.
- **P3‑1** Al activar la cuenta se entra sola, con la contraseña recién escrita (la API devuelve `correo`; la web usa el inicio de sesión de siempre; la API **no** emite sesión al activar). Si falla, queda el aviso «Tu cuenta está activa» con su botón.
- **P3‑2** El icono del bloque «No tienes visitas programadas» ya se ve en el tema oscuro. **P3‑3** Con el cliente sin mascotas, la tarjeta de visitas lleva a «Registra tu primera mascota». **P3‑4** Agendar muestra el precio fijo (sin «desde») y marca «Incluido en tu plan» en cada servicio que el plan de la mascota cubre.
- **P3‑7** El catálogo dice qué profesional atiende cada servicio (Veterinario / Estilista / Cualquiera) con el mismo criterio con que se asigna (`cargo_requerido`), no solo «requiere veterinario». **P3‑8** El perfil ya no ofrece «Efectivo» (la API lo sigue aceptando por si alguien lo tenía guardado) y solo el cliente ve la autorización de datos de mascotas.
- **P3‑9** «Historial» en el menú del profesional (`GET /citas/historial`): visitas atendidas, calificación promedio y el comentario del cliente en cada una; paginado; sin ningún dato del cliente.
- **Verificado, sin cambios:** P3‑5 (la antelación mínima ya es configurable, PR B) y P3‑6 (reprogramar abre en la fecha de la cita).
- **Pruebas:** `apps/api/tests/salud_pulido.test.js` (9) y `apps/web/e2e/salud-pulido.spec.ts` (5); `registro.spec.ts` y `profesional.spec.ts` ahora comprueban que la activación deja la sesión iniciada. Revisión visual a 390, 360 y 1280 px en claro y oscuro, sin desbordes.
- **Revertir:** `git revert` del PR; no hay datos ni migración que deshacer.

## Planes anuales desde el panel (`feat/planes-anuales-panel`)
Sin migración y sin variables nuevas. **No carga nada en producción: el catálogo oficial lo crea el propietario desde el panel** (orden en `DEPLOYMENT.md`, sección 4.1).

- **Crear un anual:** *Catálogo → Nuevo plan → Tipo de plan: Anual*. Se elige el plan base y el panel muestra, **antes de guardar**, lo que incluirá. La API fija 365 días y copia los servicios del base × `floor(365 ÷ vigencia del base)` (30 días → 12, 90 → 4, 100 → 3). El número sale de la vigencia, no del nombre.
- **Es una copia:** editar o desactivar el base después no cambia el anual ni lo que ya compraron.
- **La vigencia de un anual no se edita** (siempre 365).
- **Un plan con compras no cambia de contenido:** cambiar sus servicios o cantidades responde 409 con lo que hay que hacer (desactivarlo y crear otro con un nombre distinto). Solo cuenta un cambio **real**: el panel reenvía siempre los servicios y, si son los mismos, cambiar el precio funciona. «Con compras» incluye un pago en proceso.
- **Compras simultáneas:** la edición bloquea la fila del plan y comprueba las compras en la misma transacción. Una compra o espera a que la edición termine (y nace con el contenido final) o ya está confirmada cuando la edición mira (y esta responde 409). Probado con las dos carreras.
- **Portada:** si se desactiva el plan base, la portada deja de mostrar su anual aunque siga activo. El panel lo avisa en el formulario del base, en el del anual y en la tabla; no se desactiva nada solo.
- Un base tiene un solo anual **activo**.

Qué probar a mano (local): crear un base de 100 días y su anual (debe decir 3 veces); comprar el anual con la pasarela simulada y probar que cambiar una cantidad del plan vendido da el aviso; desactivar el base y ver el aviso en la tabla.
