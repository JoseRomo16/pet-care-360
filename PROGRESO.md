# Progreso: plan de QA y Finanzas

Orden acordado (28 de diciembre): QA PR A → QA PR B → Tarea C (migraciones + reintento de pago) → **arreglo de pruebas que dependen de la fecha y la hora** → **planes anuales desde el panel** → Finanzas PR 1 → QA PR C → Finanzas PR 2 → QA PR D.
Reglas: un PR a la vez, cada uno en su rama desde `main` actualizado; se muestran los archivos a cambiar y se espera aprobación antes de escribir código; al terminar se corren todas las pruebas contra una base local, se abre el PR sin integrarlo y se detiene hasta que el propietario confirme la integración del anterior.

| # | PR | Rama | Estado |
|---|----|------|--------|
| 0 | Documentos del plan (`INFORME_QA_PETCARE.md`, `PLAN_FINANZAS.md`, este archivo) | `docs/plan-qa-y-finanzas` | Integrado (#16) |
| 1 | QA PR A: visita segura, inasistencias y cancelaciones | `fix/visita-segura` | Integrado (#19). Política de inasistencia **activa por defecto**; incluye `/ayuda` y la ronda de QA (`docs/qa/RONDA_A.md`) |
| 2 | QA PR B: solo Pasto, reservas con 2 horas y traslado | `feat/pasto-y-reservas` | Integrado (#22, 28 de diciembre). La migración 017 ya estaba aplicada y registrada en Supabase; producción verificada con lecturas (ver «Estado real de producción») |
| 3 | Tarea C: aviso de migraciones pendientes + reintento de pago con menos de 2 h | `feat/migraciones-y-reintento-pago` | Integrado (#23, 28 de diciembre). Sin migración nueva ni variables nuevas. Producción verificada con lecturas: `/health` con `migraciones_pendientes: 0`. Detalle: sección «Tarea C» |
| 3b | Arreglo de pruebas que dependían de la fecha y la hora (solo pruebas, sin tocar `src`) | `fix/ci-fechas-y-horas` | **PR abierto, sin integrar.** Sección «Arreglo de pruebas…» más abajo |
| 4 | Planes anuales desde el panel (Tarea B) | `feat/planes-anuales-panel` | Aprobada, pendiente de lista de archivos. Las cantidades se muestran antes de guardar y no dependen del nombre; el contenido de un plan con compras queda congelado |
| 5 | Finanzas PR 1: ingresos | `feat/finanzas-ingresos` | Pendiente (no empezar hasta que el propietario lo ordene) |
| 6 | QA PR C: roles conectados | `feat/roles-conectados` | Pendiente |
| 7 | Finanzas PR 2: profesionales | `feat/finanzas-profesionales` | Pendiente |
| 8 | QA PR D: salud y pulido | `feat/salud-y-pulido` | Pendiente |

## Pendiente fuera de estos PR
- Datos legales y de contacto reales (P1-6): los entrega el propietario; no se inventan.
- Revisión legal de Términos y Privacidad (Ley 1480). Los Términos v2026-12-27 (cancelación a 2 h, inasistencia) y la política de inasistencia ya están activos; el QA PR B sube Términos y Política de datos a **v2026-12-28** (Pasto, 2 h, traslado, ciudad de la visita) y falta la revisión del abogado antes de abrir al público. Pendientes para esa revisión: la jurisdicción «Pasto, Nariño» y la frase de reprogramación (conserva el pago o el uso; no devuelve nada).
- Canal de ayuda: con el QA PR B, `landing/contacto.ts` trae el correo de soporte (se ve en `/ayuda`, el pie de la portada y «Mis citas»); teléfono y WhatsApp siguen vacíos y no se muestran hasta que el propietario los entregue. Las respuestas a los correos automáticos ya llegan a `petcare360.soporte@gmail.com` (el «Responder a» de los correos es el buzón de soporte; antes este punto estaba pendiente).
- QA PR A: la migración 016 ya está aplicada en Supabase y los Términos v2026-12-27 estuvieron activos hasta el QA PR B.
- Migraciones: las 001 a 017 están aplicadas y registradas en Supabase (la 017, `cita.ciudad_atencion`, se aplicó antes de integrar el #22; verificado: sin nulos, valor por defecto «Pasto», 5 citas en Pasto, `petcare_app` lee y escribe la columna).
- Catálogo oficial: **todavía no cargado** (se hace desde el panel, no por código; ver «Decisiones del 28 de diciembre»).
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

