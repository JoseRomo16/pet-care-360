# Progreso: plan de QA y Finanzas

Cola de la noche del 28 al 29 de diciembre, ya cumplida (el orden vigente está en «Orden vigente: cierres y turnos»): **planes anuales desde el panel** → QA PR C (roles conectados) → Finanzas PR 1 (ingresos) → Finanzas PR 2 (profesionales) → QA PR D (salud y pulido) → «Necesito ayuda» (#30) → documentación (`docs/PLAN_DOCUMENTACION.md`: D1 `docs/orden-y-vigencia` primero; el archivo `PLAN_DOCUMENTACION_RAG.md` nunca existió y lo reemplazó ese plan). Cada rama sale de la anterior y cada PR dice de cuál depende; **ninguno se integra solo: los integra el propietario, en ese orden**.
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
| 6 | Finanzas PR 1: ingresos | `feat/finanzas-ingresos` | **Integrado (#27, 28 de diciembre).** La migración 019 se aplicó en Supabase justo antes de integrar (19 migraciones; los 2 pagos que existían quedaron marcados como prueba). Sección «Finanzas PR 1» más abajo |
| 7 | Finanzas PR 2: profesionales | `feat/finanzas-profesionales` | **Integrado (#28, 28 de diciembre).** La migración 020 se aplicó en Supabase antes de integrar (20 migraciones) y se ejecutó `02_supabase_app_role.sql`: `petcare_app` tiene permisos sobre `produccion`, `liquidacion` y `suscripcion_valor`, y las tres tienen RLS activo. No se ejecutó `finanzas:rellenar` en producción. Sección «Finanzas PR 2» más abajo |
| 8 | QA PR D: salud y pulido | `feat/salud-y-pulido` | **Integrado (#29, 28 de diciembre; merge `7d6d090`).** Sin migración. El CI de `main` pasó en verde y Render desplegó: `/api/v1/health` en `ok` con `migraciones_pendientes: 0`, `GET /mascotas/vacunas-pendientes` sin sesión responde 401 (la ruta existe) y la web de producción trae el cambio. Sección «Salud y pulido» más abajo |
| 9 | «Necesito ayuda»: formulario y bandeja del administrador | `feat/ayuda-solicitudes` | **Integrado (#30, 28 de diciembre; merge `a9fddc2`).** La migración 021 y `02_supabase_app_role.sql` se aplicaron en Supabase antes de integrar (21 migraciones). El CI de `main` pasó en verde y Render desplegó. **La retención de solicitudes sigue apagada** (no se configuran `AYUDA_RETENCION_MESES` ni `AYUDA_RETENCION_DATOS_MESES` hasta que responda el abogado). Sección «Necesito ayuda» más abajo |
| 10 | Documentación D1: orden y vigencia (corrige lo desactualizado, crea `docs/conocimiento/` y guarda el plan D1 a D5) | `docs/orden-y-vigencia` | **Integrado (#31, squash `d610abb`, 28 de diciembre).** Solo documentación y un texto de `/ayuda`; no cambió el comportamiento de la app. Las etapas D2 a D5 siguen en `docs/PLAN_DOCUMENTACION.md` |
| 11 | Pagos: devolución anulada en Wompi pero «Fallida» en PetCare, «Ir a pagar» sin poder pagar y motivos de cancelación por pago | `fix/pagos-wompi` | **Integrado (#32, merge `45df0b4`, 30 de diciembre).** Sin migración ni variables nuevas. CI en verde (API 663, web y las E2E dos veces sobre la misma base). Sección «Pagos y devoluciones con Wompi» más abajo |
| 12 | Documentación D2: ayuda al cliente (11 artículos, `/ayuda` ampliada y 50 preguntas de evaluación) | `docs/ayuda-cliente` | Integrado (#33, 30 de diciembre). Solo documentación y textos de `/ayuda` |
| 13 | Documentación D3: mesa de ayuda (catálogo de errores, 20 casos, escalamiento y manuales del profesional y del administrador) | `docs/mesa-de-ayuda` | Integrado (#34, 30 de diciembre). Solo documentación |
| 14 | Documentación D4: soporte técnico (arquitectura, integraciones, fallas, conciliación, paso de Wompi a real y copias) y correcciones de los manuales de D3 | `docs/soporte-tecnico` | Integrado (#35, 30 de diciembre). Solo documentación |
| 15 | Arreglos antes de cobrar de verdad: planes por modo de pago, llaves de Wompi, fallos silenciosos, reprogramar fuera de plazo y texto del plazo de cancelación | `fix/antes-de-cobros-reales` | Integrado (#36, merge `d5490f4`, 30 de diciembre). Sin migración. CI de `main` en verde |
| 16 | Documentación D5: validador de la documentación en el CI | `docs/validador` | Integrado (#37, merge `2b86a1e`). Solo documentación y CI |
| 17 | Turno 2: fechas, validación de datos de salud y otros fallos de la revisión de calidad | `fix/qa-fechas-y-datos` | **Integrado (#42, merge `31308cb`, 31 de diciembre).** Sin migración. Sección «Turno 2» más abajo |
| 18 | Turno 4: la visita del profesional y la reserva en el celular (B1, B6, B8 y B9) | `feat/ux-visita-y-reserva` | **Integrado (#44, merge `42cf8e6`, 31 de diciembre).** Sin migración ni variables nuevas. Sección «Turno 4» más abajo |
| 19 | Reserva: festivos, fecha de «Nueva cita» y «Continuar al pago» en computador | `fix/reserva-primer-dia` | PR abierto, sin integrar. Sin migración ni variables nuevas. Sección «Después del turno 4» más abajo |

## Orden vigente: cierres y turnos (30 de diciembre)

Un PR a la vez, abierto y sin integrar hasta que el propietario lo autorice. Aprobar un plan no autoriza integrar, aplicar migraciones ni cambiar Render o Supabase.

**Primero, los cierres del trabajo anterior**
1. Integrar el #36. Hecho.
2. Validador de documentación (`docs/validador`, D5).
3. Copias de seguridad automáticas (`ops/copias-de-seguridad`). Hecho: #39 integrado y activadas el 31 de diciembre en el repositorio privado `petcare-copias`. El primer ensayo de restauración, el mismo día, salió correcto y sus recuentos coincidieron con los de producción. Falta el aviso externo (`COPIAS_PING_URL`); el próximo ensayo toca hacia el 31 de marzo de 2027.

**Después, los turnos** (el 1 fue el #36):

| Turno | Rama | Contenido | Antes hace falta |
|---|---|---|---|
| 2 | `fix/qa-fechas-y-datos` | Fechas y validación de datos de salud y otros fallos de la revisión de calidad | Los cierres |
| 3 | `feat/historial-datos-anteriores` | Vacunas, medicamentos, alergias y enfermedades anteriores; acceso del personal | Turno 2 |
| 4 | `feat/ux-visita-y-reserva` | Pantalla de la visita y reserva en el celular | Turno 3 |
| 5 | `feat/formula-medica` | Atención por pasos y fórmula en PDF | Turno 4 (hecho) y revisión de un veterinario (aprobó la muestra sin correcciones) |
| 6 | `feat/historial-documentos` | Exámenes y otros documentos | Turno 5 y copias de seguridad funcionando |
| 7 | `feat/avisos-salud` | Avisos al cliente sobre la salud | Turno 6 |
| 8 | `feat/ux-planes-y-admin` | Planes, perfil y panel de administración | Turno 7 |
| 9 | `feat/admin-clientes` | Sección de clientes | Turno 8 |
| 10 | `feat/identidad` | Identidad visual única | Turno 9 |

**Trabajo en paralelo (31 de diciembre).** Desde `d5490f4` hubo ramas a la vez. El orden previsto era turno 2, fórmula en PDF, copias, historial y clientes; la fórmula (#38), las copias (#39) y el historial médico (#40, con la migración 022 ya aplicada en Supabase) entraron antes, y el turno 2 los incluye. La sección de clientes (#41) sigue abierta.

**Wompi:** pagos y devoluciones se probaron en el sandbox el 28 y el 30 de diciembre; falta una compra real.

## Pendiente fuera de estos PR
- Datos legales y de contacto reales (P1-6): los entrega el propietario; no se inventan.
- Revisión legal de Términos y Privacidad (Ley 1480). Los Términos v2026-12-27 (cancelación a 2 h, inasistencia) y la política de inasistencia ya están activos; el QA PR B sube Términos y Política de datos a **v2026-12-28** (Pasto, 2 h, traslado, ciudad de la visita) y falta la revisión del abogado antes de abrir al público. Pendientes para esa revisión: la jurisdicción «Pasto, Nariño» y la frase de reprogramación (conserva el pago o el uso; no devuelve nada).
- Canal de ayuda: con el QA PR B, `landing/contacto.ts` trae el correo de soporte (se ve en `/ayuda`, el pie de la portada y «Mis citas»); teléfono y WhatsApp siguen vacíos y no se muestran hasta que el propietario los entregue. Sobre responder a los correos hay **una sola regla** (`apps/api/specs/features/09-notificaciones.md`): los correos automáticos no se responden y para escribir al equipo se usa «Necesito ayuda»; el «Responder a» técnico apunta al buzón de soporte, pero eso no es una promesa de atención. **Decisión del propietario pendiente:** si el buzón se va a leer y se quiere ofrecer ese camino.
- QA PR A: la migración 016 ya está aplicada en Supabase y los Términos v2026-12-27 estuvieron activos hasta el QA PR B.
- **Antes de abrir al público:** «Plan Básico QA» y los dos servicios de prueba (consulta veterinaria a domicilio y baño y peluquería a domicilio, los del catálogo anterior) **ya están desactivados en producción** (lo informó el propietario; se desactivan, no se borran). Falta reemplazar a los dos profesionales de prueba por los reales.
- Migraciones: las 001 a 021 están aplicadas y registradas en Supabase (21 migraciones; la 021 y los permisos de `petcare_app` sobre `soporte_solicitud` y `soporte_mensaje`, con RLS activo, se aplicaron antes de integrar el #30; la 020 y los permisos de `petcare_app` sobre `produccion`, `liquidacion` y `suscripcion_valor`, con RLS activo en las tres, se aplicaron antes de integrar el #28; no queda ninguna pendiente). Detalle de las anteriores: la 017, `cita.ciudad_atencion`, se aplicó antes de integrar el #22; verificado: sin nulos, valor por defecto «Pasto», 5 citas en Pasto, `petcare_app` lee y escribe la columna; la 018, `cita.no_puede_*`, antes del #26; la 019, `pago.es_prueba`, justo antes del #27, y marcó como prueba los 2 pagos que existían; la 020, `produccion`, `liquidacion` y `suscripcion_valor`, antes del #28).
- Catálogo oficial: **cargado en producción por el propietario desde el panel** (4 servicios, 2 planes y 2 anuales; no por código ni por PR; ver «Decisiones del 28 de diciembre»).
- Vacunas: la lista de `apps/web/src/lib/vacunas.ts` es una propuesta técnica; **un veterinario debe revisarla antes de abrir al público** (el #29 ya está integrado y no lo esperaba).
- Datos de la empresa «POR COMPLETAR» en `legal/responsable.ts` (razón social, NIT, domicilio, teléfono, horario, RNBD): la web solo avisa; `LEGAL_COMPLETO` aún no bloquea nada.
- Contraseña máxima de 15 caracteres: integrada (#17). Si se prefiere un tope de 20 a 32, es un cambio de una constante.
- Soporte: remitente y buzón configurados (#20; variables `MAIL_FROM`, `SOPORTE_CORREO`, `SOPORTE_NOMBRE`). El formulario «Necesito ayuda» con su tabla de solicitudes y la bandeja del administrador está integrado (#30; ver su sección más abajo).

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
- **Actualización del 28 de diciembre (noche):** el propietario terminó su prueba a mano (la vacuna, el pago al profesional y la tarjeta del cliente funcionan) y ordenó integrar el **#29** (merge `7d6d090`; sin migración). El CI de `main` pasó en verde y, tras el despliegue de Render, `/api/v1/health` da `ok` con `migraciones_pendientes: 0`; `GET /api/v1/mascotas/vacunas-pendientes` sin sesión responde 401 y la web de producción ya trae el cambio. «Plan Básico QA» y los dos servicios de prueba **ya están desactivados en producción** (lo informó el propietario; se desactivan, no se borran). Desde el repositorio solo se hicieron lecturas; no se tocó Supabase, las variables de Render ni los datos de producción.
- **Actualización del 28 de diciembre (noche, #30):** el propietario aplicó la migración 021 y volvió a ejecutar `02_supabase_app_role.sql` (21 migraciones), probó «Necesito ayuda» con los tres roles y ordenó integrar el **#30** (merge `a9fddc2`, cabeza `f5cf39b`, base `main`, api/web/e2e en verde en ese SHA). El CI de `main` pasó en verde (web, api y e2e) y Render desplegó: `/api/v1/health` da `ok` con `migraciones_pendientes: 0`; `GET /api/v1/ayuda/resumen` y `/ayuda/solicitudes` sin sesión responden 401 (las rutas existen) y la web de producción ya trae las pantallas de ayuda. **No se configuraron** `AYUDA_RETENCION_MESES` ni `AYUDA_RETENCION_DATOS_MESES`: el borrado sigue apagado. Desde el repositorio solo se hicieron lecturas; no se tocó Supabase, las variables de Render ni los datos de producción.
- **Actualización del 28 de diciembre (tarde), por lo que informó el propietario:** #25, #26, #27 y #28 integrados; migraciones 018, 019 y 020 aplicadas y registradas en Supabase (20 migraciones; los 2 pagos que existían, marcados como prueba); `02_supabase_app_role.sql` ejecutado (`petcare_app` con permisos sobre `produccion`, `liquidacion` y `suscripcion_valor`, las tres con RLS activo); `ADMIN_AVISOS_CORREO` configurada en Render; catálogo oficial cargado (4 servicios, 2 planes y 2 anuales), con lo que el punto anterior sobre los planes anuales ya no aplica. Tras integrar el #27, la web de producción ya trae las pantallas de Finanzas y `GET /api/v1/finanzas/resumen` sin sesión responde 401 (la ruta existe); tras integrar el #28, la web trae la pestaña Profesionales («Registrar pago»). `/health` sigue en `ok` con `migraciones_pendientes: 0`. La versión de la API no se puede leer desde fuera (todo `/finanzas` pide sesión de administrador). Lo que sigue pendiente está en «Antes de abrir al público», más arriba. Desde el repositorio solo se leyó `/api/v1/health`; no se tocó Supabase, las variables de Render ni los datos de producción.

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
> **Integrado (#27).** La migración `019_pagos_prueba.sql` se aplicó en Supabase justo antes de integrar (agrega `pago.es_prueba`; sin ella no se puede pagar) y marcó como prueba los 2 pagos que existían. Pasos y qué hacer con pagos reales previos en `DEPLOYMENT.md`. Desde el repositorio no se marcó ningún pago en producción.

- **Qué hay:** `/admin/finanzas` con tres pestañas: **Resumen** (cobrado, devuelto, neto frente al periodo anterior, gráfico de barras propio con tabla equivalente, por devolver), **Movimientos** (pagos y devoluciones con filtros, paginación y descarga CSV) y **Planes vendidos** (cliente, mascota, plan, vencimiento, estado y usos). Cifra «Ingresos de hoy» en el Panel.
- **Reglas:** cobrado = pagos Aprobado + Reembolsado por fecha de pago; devuelto = devoluciones Procesada por fecha de proceso; neto = cobrado − devuelto (no descuenta la comisión de la pasarela). Días en America/Bogota. Solo se ven los pagos del modo activo (prueba o real). Detalle: `apps/api/specs/features/10-finanzas.md`.
- **Decisiones:** (1) «por devolver» es lo pendiente **hoy**, no depende del periodo; (2) la 019 marca como prueba lo que ya existe (el propietario solo usó el sandbox) y no reclasifica al repetirse; (3) en el celular, **Devoluciones** sale de la barra inferior del administrador (6 destinos no caben) y se alcanza desde el Panel («Devoluciones por resolver») y desde Finanzas; (4) el filtro de periodo no aplica a «Planes vendidos» (muestra el estado de hoy); (5) no se agregó `finanzas:demo` (los datos de prueba salen de comprar de verdad con la pasarela simulada).
- **Pruebas:** `apps/api/tests/finanzas.test.js` (19: permisos, rangos, 23:30 de Bogotá, devolución que mueve el día, pendientes y rechazados fuera, modo real, CSV con fórmulas y suma = neto, límite de 10.000 filas, planes con usos que se recuperan o se pierden, migración 019 en un esquema temporal) y `apps/web/e2e/finanzas.spec.ts` (comprar → ver → filtrar → descargar CSV → plan vendido; un cliente no entra).

## Finanzas PR 2: profesionales (`feat/finanzas-profesionales`)
> **Integrado (#28).** La migración `020_produccion_profesional.sql` se aplicó en Supabase antes de integrar y se volvió a ejecutar `db/security/02_supabase_app_role.sql` (tablas nuevas: `produccion`, `liquidacion` y `suscripcion_valor`, con permisos para `petcare_app` y RLS activo). Pasos completos en `DEPLOYMENT.md`. Desde el repositorio no se ejecutó nada en producción, ni `finanzas:rellenar` (ni siquiera en simulacro); si hace falta rellenar lo anterior a la 020, lo decide y lo corre el propietario.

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

**Correcciones tras la revisión a mano** (sin migración):
- **Retirar el aviso «no puedo atenderla».** Si el profesional avisaba en una visita ya **Confirmada**, nadie podía retirar el aviso: el texto decía «confírmala y se retira el aviso», pero «Confirmar visita» solo existe en Programada. Ahora `POST /citas/:id/retirar-aviso` (contrato y `05-citas.md`): el profesional asignado ve **«Sí puedo atenderla»** (agenda) y la administración **«Retirar aviso»** (detalle de la cita), solo con un aviso activo, la visita Programada o Confirmada y **antes de la hora de inicio** (si no: 409 `SIN_AVISO`, 422 `ESTADO_INVALIDO`, 422 `CITA_YA_INICIADA`; la web oculta los botones). Limpia `no_puede_motivo` y `no_puede_en`; **no cambia el estado ni el profesional y no manda correo a nadie** (el cliente nunca supo del aviso; la administración ve que el aviso ya no está). Un aviso posterior vuelve a llegar a la administración (su «ocurrencia» es su instante). Los textos cambian según el estado: en Programada se puede confirmar o retirar; en Confirmada solo retirar; con la visita ya empezada la web no ofrece retirar.
- **Pago pendiente.** La página decía «confirmaremos la cita apenas se confirme el pago». Ahora: «Cuando se confirme el pago, tu cita quedará programada y te avisaremos cuando {profesional} la confirme» (la cita queda «Programada» hasta que el profesional la confirma). El texto de los planes no cambia.
- **Pruebas nuevas:** `roles_conectados.test.js` pasa de 34 a 44 (permisos por rol, doble clic y carrera profesional/administración, sin aviso, visita ya empezada con el reloj congelado y de un día anterior, otro profesional tras reasignar, visita cancelada, y avisar → retirar → avisar de nuevo con un correo por aviso); `roles-conectados.spec.ts` pasa de 4 a 5 pruebas (flujo completo con una visita Confirmada) y `cliente.spec.ts` comprueba el texto del pago pendiente. Rompiendo a propósito «aviso activo» y «visita ya empezada», 5 de las pruebas nuevas fallan (comprobado).

## «Necesito ayuda» (`feat/ayuda-solicitudes`, PR #30, integrado)
> **Integrado el 28 de diciembre (merge `a9fddc2`).** La migración 021 y `02_supabase_app_role.sql` se aplicaron en Supabase antes de integrar (21 migraciones; orden y verificación en `DEPLOYMENT.md`). La retención sigue **apagada**. Lo que sigue es lo que se hizo en el PR.

Un cliente o un profesional con sesión escribe una solicitud de ayuda; el administrador la atiende en una bandeja y responde ahí; cada respuesta también llega por correo. Quien no puede iniciar sesión sigue escribiendo al correo de soporte. Reglas completas: `apps/api/specs/features/11-ayuda.md`.

- **Tablas (migración 021, aditiva e idempotente, con RLS):** `soporte_solicitud` y `soporte_mensaje`. `id_usuario` es **`ON DELETE RESTRICT`**, no `CASCADE`: la base se niega a borrar un usuario con solicitudes, para no perder en silencio la constancia de un reclamo (hoy la app no borra usuarios; se desactivan). **Es una pregunta para el abogado** (`docs/legal/PROPUESTA_POLITICA_AYUDA.md`): la alternativa es anonimizar al usuario.
- **Permisos:** Cliente y Personal ven, responden y cierran solo lo suyo (lo ajeno es 404); el administrador ve todas y es el único que reabre (no crea).
- **«Mis datos personales»:** la persona elige consulta (10 días hábiles) o reclamo (15), como dice la Política; la API guarda el tipo y calcula `fecha_limite` con los festivos de Colombia. En la bandeja van primero, con aviso «por vencer» (3 días hábiles o menos) y «vencida». Tienen topes propios (10 abiertas y 10 por día) y, al alcanzarlos, se muestra el correo de soporte. **Nunca se cierran solas.** El correo con su respuesta lleva solo el aviso y el enlace.
- **Correos:** confirmación a la persona, aviso a `SOPORTE_CORREO` (con «responder a» la persona) y respuesta a la persona con su texto (salvo «datos personales»). Uno por mensaje, sin duplicados; un fallo del correo no pierde nada.
- **Contra el abuso:** topes por persona contados en la base, límite por IP, tope de avisos a soporte por hora, texto plano sin adjuntos, y un envío repetido (doble clic o reintento) devuelve la misma solicitud. Si alguien llega a un tope no pierde lo que escribió. Responder, cerrar y reabrir bloquean la fila.
- **Cierre automático** a los 14 días de una respuesta sin contestar (no aplica a «datos personales») y **retención APAGADA por defecto**: sin `AYUDA_RETENCION_MESES` / `AYUDA_RETENCION_DATOS_MESES` no se borra nada; hay un modo simulacro que **no modifica nada**: el autocierre y la retención solo cuentan (la prueba compara la base antes y después).
- **«Mis datos personales» (ajustes tras la prueba a mano del propietario):** el administrador **no puede cerrar** una de datos que el equipo aún no respondió (409 `DATOS_SIN_RESPUESTA`, con la fila bloqueada; el botón no aparece en la web; la persona sí cierra la suya). Los **tres correos** llevan solo número, tipo, plazo y enlace (ni asunto, ni texto, ni nombre); el de soporte dice «a más tardar el». Una vez respondida, el plazo deja de correr (nivel `respondida`): la alerta dice «Ya respondiste el [fecha]. Ciérrala si quedó resuelta» y el Panel y la bandeja separan las **vencidas sin responder** de las **respondidas por cerrar**. Textos: «qué datos míos tienen» y el reclamo menciona revocar la autorización. La migración 021 no cambió.
- **Política de datos:** no se sube la versión ni se cambia el texto publicado. La redacción propuesta (con la mención de Gmail y las preguntas para el abogado) está en `docs/legal/PROPUESTA_POLITICA_AYUDA.md`.
- **Pruebas de API:** `ayuda.test.js` (60), `ayuda_limites.test.js` (3), `ayuda_correo.test.js` (1) y `dias_habiles.test.js` (12), con pruebas de mutación de las reglas clave (bloqueo de fila, dueño, topes exactos, retención apagada, «datos» sin autocierre, cierre sin respuesta, simulacro sin cambios y sin asunto en el correo). Suite completa de la API en local con `main` ya dentro: **47 archivos, 619 pruebas, todas en verde**.
- **Web (celular y PC):** cliente y profesional comparten pantallas en `/cliente/ayuda` y `/personal/ayuda` (lista, «Necesito ayuda» y la conversación); el administrador tiene la bandeja en `/admin/ayuda` (pestañas Por atender / Respondidas / Cerradas / Todas, filtro por categoría y búsqueda por asunto, nombre o correo) y una tarjeta «Solicitudes de ayuda por atender» en el Panel. «Mis datos personales» pide elegir consulta (10 días hábiles) o reclamo (15) y muestra el plazo, con «por vencer» y «vencida» en la bandeja. Lo escrito se guarda en la sesión de la pestaña (por persona) y, si se llega a un tope, no se pierde: se muestra el correo de soporte con el asunto y el mensaje ya puestos. Las respuestas nuevas se ven con un punto en el menú de cuenta (celular) y en «Ayuda» de la barra lateral (escritorio). `/ayuda` y «Mis citas» enlazan al formulario. `ApiError` ya no se rompe con errores que traen `details` como objeto (los topes).
- **Revisado a mano** (celular 390 px y PC, claro y oscuro, con una API y una base propias): enviar, ver el plazo, responder como administrador, ver «respuesta nueva», cerrar, tope de abiertas, texto con `<b>` mostrado como texto.
- **Pruebas de la web:** `npm run typecheck` y `npm run lint` limpios. El E2E `apps/web/e2e/ayuda.spec.ts` (3 pruebas: flujo completo de datos personales con correos y reapertura, tope sin perder lo escrito, solicitud ajena y enlace en `/ayuda`) en local el E2E completo dio **78 de 79** (la que falló, una de ayuda, fue un `ECONNRESET` al llamar a la API, no una aserción; al repetir las 3 pruebas de ayuda pasaron) y el CI corrió todo en verde (api, web y e2e).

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

## Pagos y devoluciones con Wompi (`fix/pagos-wompi`)
Fallos comprobados con Wompi en modo de pruebas (28 de diciembre de 2026). **Sin migración y sin variables nuevas.**

1. **Devolución anulada en Wompi pero «Fallida» en PetCare (riesgo de devolver dos veces).** Wompi respondió al «anular» con la transacción todavía en `APPROVED` y un segundo después la dejó en `VOIDED`;
   el código tomaba esa respuesta por un fracaso y no llegó ningún webhook `VOIDED`. Ahora la respuesta al «anular» **no decide**: si no dice `VOIDED` (o la llamada se cortó por tiempo/red/5xx) se consulta la transacción
   (`GET /v1/transactions/{id}`, hasta 3 veces con una pausa corta) verificando referencia y monto del pago. `VOIDED` → devolución `Procesada`, pago `Reembolsado` y un solo correo; aún no → `Solicitada` (en proceso);
   `Fallida` solo si Wompi rechaza el «anular» (4xx) o la transacción no coincide con el pago. La llamada a Wompi ya no se hace con una transacción de base de datos abierta, los cambios de estado son atómicos y condicionados
   y una segunda orden idéntica no repite el «anular». Además, justo antes de pedir el «anular» la devolución se reclama con un `UPDATE` condicionado (si el administrador la cerró a mano entre tanto, no se pide nada) y «Marcar como devuelta» se niega mientras la devolución de tarjeta siga `Solicitada` (409 `DEVOLUCION_EN_PROCESO`); si Wompi anulara un cobro ya devuelto a mano queda `security.devolucion_anulada_tras_cierre_manual` en los logs.
   - **Conciliación** en la tarea periódica (`procesarRecordatorios`, cada 30 min): consulta (nunca anula) hasta 10 devoluciones `pasarela` `Solicitada`/`Fallida` de los últimos 30 días y cierra las que Wompi ya tiene en `VOIDED`
     (así se cierra también una «Fallida» antigua como la del fallo); una `Solicitada` sin confirmar pasados 60 min se marca como «segunda revisión» (con la hora en la nota) y, si una ejecución posterior (≥ 25 min después, lo exige el propio `UPDATE`) la sigue sin confirmar, pasa a `Fallida` (el plazo cuenta desde el último intento de anulación). Un fallo ahí no detiene los recordatorios. Respuesta del cron: `devoluciones { revisadas, cerradas, vencidas, sin_respuesta }`.
   - «Reintentar anulación» consulta primero y no envía otro «anular» si ya está `VOIDED`. «Marcar como devuelta» en un pago de tarjeta por Wompi consulta primero: si ya está `VOIDED` la cierra y avisa que no se devuelva otra vez; si Wompi no responde no la marca (503 `PASARELA_NO_RESPONDE`).
2. **«Ir a pagar» no dejaba pagar.** Nuevo `POST /pagos/:referencia/checkout`: retoma el MISMO pago (cita o plan; solo su dueño; `Pendiente`, vigente y sin transacción) y devuelve el checkout firmado. La pantalla del pago dice «Tu pago está pendiente» con la hora límite y
   «Continuar al pago»; «Estamos confirmando tu pago» solo si ya hay una transacción (p. ej. PSE) o el cliente vuelve de Wompi con su id. Si venció lo explica y ofrece otro horario o volver al plan. `GET /pagos` y `GET /pagos/:referencia` traen `reanudable` e `id_transaccion`.
3. **Detalles.** «La cita se confirma cuando se aprueba el pago» pasó a «tu cita quedará programada y el profesional la confirmará» (con la hora límite); se quitó el doble punto de «5:30 p. m..»; el motivo de una cancelación por pago rechazado, vencido o aprobado tarde
   se guarda en `cita.motivo_cancelacion` (columna que ya existía, migración 016) y **no** en `cita.observaciones`, así que las indicaciones del cliente se conservan; la web lo muestra como motivo de la cancelación y no marca «Programada» (`cancelada_por_pago`).
   Las citas canceladas por pago **antes** de este cambio conservan el texto viejo en `observaciones` (y sin las indicaciones, que ya se habían borrado): no se corrigen solas.

**Ajuste tras la revisión del #32.** La conciliación revisa primero las `Solicitada`, sin límite de antigüedad, y las `Fallida` de los últimos 30 días solo en el cupo que sobre; empezando cada vez en un punto distinto dentro de cada grupo para que unas pocas sin respuesta no se lleven todas las pasadas; y solo pagos del modo activo (`pago.es_prueba`). Un 404 de Wompi ya no se confunde con «no respondió»: pasado el plazo queda «Fallida» con esa nota.
**Cierre verificado:** una `Fallida` cuya transacción Wompi no encuentra (o no coincide) se cierra desde el panel con confirmación expresa y nota; queda quién, cuándo y un evento de seguridad. **Modo:** Devoluciones (lista, resumen, aviso del Panel y acciones) solo ve el modo activo.
**Pruebas sin fecha fija:** las E2E eligen un día con horarios libres y un hueco real; las de la API usan `futura()` / `diaAtendible()`; el CI corre además `main` cada semana.

## Antes de cobrar de verdad (`fix/antes-de-cobros-reales`)
Los cuatro fallos anotados al escribir D4, reproducidos primero con una prueba que fallaba. **Sin migración y sin variables nuevas.**

1. **Planes y modo de pago.** Un plan solo sirve en el modo (prueba o real) de su pago aprobado: agendar, reprogramar, ampliar vigencia y «Mis planes». Un plan o pago en curso del otro modo
   no bloquea la compra y aprobar un pago no cierra planes del otro modo. No se borra ni cancela nada. Una suscripción sin ningún pago aprobado ya no sirve para agendar.
2. **Llaves de Wompi.** Si mezclan pruebas y producción la API no arranca; un prefijo desconocido solo advierte. Los mensajes nombran variables, nunca valores.
3. **Fallos silenciosos.** El workflow de recordatorios falla si la conciliación, la ayuda o la liberación de reservas devuelven `null`, o si fallan todos los correos (dos o más);
   advierte por envíos sueltos o Wompi sin respuesta, y no escribe la respuesta de la API en el registro.
4. **Reprogramar.** Fuera de plazo la administración no ve el botón, sino qué puede hacer.

**Plazo de cancelación (commit aparte).** En la web se muestra solo la hora si vence hoy; si no, «mañana» o el día. En los correos va siempre la fecha completa.

## Turno 2 (`fix/qa-fechas-y-datos`)
Un commit por punto, cada fallo reproducido primero con una prueba. **Sin migración y sin variables nuevas.** No cambia reglas de dinero, precios ni textos legales.

- **A1.** Las fechas con hora se muestran en el día de Colombia.
- **A2.** API y web rechazan pesos y nacimientos imposibles y confirman los pesos raros; un registro antiguo fuera de rango se ve y se puede corregir.
- **A3, A4.** Un solo estado por fila en «Citas»; las barras del Panel muestran la parte sobre el total.
- **A5.** La visita de otro día dice desde cuándo se puede marcar.
- **A6, A7.** Singulares, horas que no se parten, «Perro/Gato/Otra», «Programar cita» y contraste de «Sin costo adicional».
- **Reprogramar.** Con un plan pagado en el otro modo, la administración ve la explicación y no el botón.
- **B2, B3, B19.** Confirmación antes de «Marcar realizada», aviso flotante que no tapa botones en móvil y alerta de condiciones con borde completo.
- **A8** (mínimo de Wompi) se revisó y quedó como propuesta: no se cambió ningún precio.

## Turno 4 (`feat/ux-visita-y-reserva`)
Cada hallazgo se reprodujo primero con una prueba. **Sin migración y sin variables nuevas.** No cambia reglas de dinero, precios ni textos legales. B4 queda para el turno 5.

- **B1.** La barra de la visita muestra solo la acción que toca («Confirmar visita», «Voy en camino», «Marcar realizada» o registrar la atención) o una línea de texto; las demás están en «Más opciones». Hora, dirección, «Cómo llegar» y «Llamar» van antes de la línea de avance, también en la ficha del administrador.
- **B6.** Cada paso terminado de la reserva queda en una fila con «Cambiar»; las horas van en «Mañana» y «Tarde»; la tira marca los festivos; una barra inferior lleva servicio, fecha, valor y continuar. `GET /configuracion` suma `festivos`. «Nueva cita» de la administración hereda los grupos y los festivos.
- **B8.** «Confirmar nuevo horario» queda fijo abajo en la ventana de reprogramar.
- **B9.** «Resumen» abre con la próxima vacuna o control y las próximas visitas; «Dar de baja» queda al final. Se aparta del orden del plan H1, que ponía primero «qué toma ahora».
- **Accesibilidad.** El nombre de cada día y el del botón de cuenta incluyen el texto visible (`axe`), y el enlace de la marca mide 44 px.
- **Pendiente, fuera de alcance:** la reserva puede proponer un festivo como primer día (se corrige en `fix/reserva-primer-dia`).

## Después del turno 4 (`fix/reserva-primer-dia`)
Cada fallo se reprodujo primero con una prueba de fecha fija. **Sin migración, sin variables nuevas** y sin cambios de precios, pagos ni textos legales.

- La reserva, la portada y «Nueva cita» no proponen un festivo: ofrecen el siguiente día en que sí se atiende.
- En «Nueva cita», elegida la hora, la fecha ya no cambia con el paso del tiempo.
- En computador, «Continuar al pago» queda a la vista en el paso de confirmar.
- **Prueba inestable corregida:** `visita-barra.spec.ts` medía los botones de un diálogo mientras se abría (escala 0,98 → 43 px). Dejó en rojo el CI de `main` tras integrar el #44, en los dos intentos. Ahora mide cuando el diálogo termina de aparecer; el mínimo sigue en 44 px.
- **Anotado, sin corregir:** al reprogramar una cita cuya fecha ya pasó, el día propuesto todavía puede ser un festivo.

## Turno 5 (`feat/formula-medica`, PR #46, integrado) — H2 del historial médico, con B4
**Integrado el 1 de enero de 2027** con #45: la migración 023 y el script `02_supabase_app_role.sql` están aplicados en Supabase y producción responde bien.

**Migración 023** (solo agrega) **y sin variables nuevas.** Se aplica en Supabase **antes** de integrar. No cambia reglas de dinero, precios ni textos legales.

- **Atención por pasos** para el médico veterinario (estilistas: formulario corto). En el celular, pantalla completa, «Guardar» siempre a la vista y borrador en el dispositivo por usuario y visita (B4).
- **Fórmula:** etapas de dosis con fechas calculadas, peso o motivo, alergias revisadas y declaración de control especial; número por año, una vigente por visita, firma del veterinario, anulación con motivo y PDF guardado una sola vez.
- **Quién la ve:** dueño y veterinario (descarga registrada); administración solo número, fecha, estado y profesional; estilista nada.
- **Ficha:** los medicamentos de una fórmula pasan a «qué toma ahora»; fórmulas y exámenes pendientes en «Historial».
- **Opcionales que la muestra no trae y el plan sí:** «Pronóstico» y «Nota de compra».
- **Una prueba existente ajustada:** «la API no carga el generador al arrancar» contaba cualquier archivo de `modules/formulas`; ahora hay rutas, así que vigila pdfkit y fontkit. Tres E2E de la visita pasan además por los pasos.
- **Revisión antes del PR** (cada punto con su prueba): repetir un envío ya anulado o cambiado se rechaza (`ENVIO_YA_USADO`); repetir el registro de atención no lo duplica; sin firma o tarjeta se puede guardar el tratamiento; el límite de 30 días vale también para visitas confirmadas sin cerrar; la administración no recibe la valoración clínica; los borradores vencidos se borran al abrir la app; los medicamentos de fórmula no gastan el tope de la ficha.
- **Corrección tras la revisión del propietario:** la fórmula imprimía «ninguna informada» aunque la ficha tuviera escrito «Alergia a la penicilina» en condiciones médicas (ahora lo imprime tal cual, desde la API); y volver a ejecutar `02_supabase_app_role.sql` devolvía a la API el borrado de fórmulas (el script lo vuelve a quitar).
- **Para después, sin corregir:** decidir qué pasa con la fórmula si se cancela la visita.
- **Anotado sin corregir:** `01_app_role.sql` (PostgreSQL propio) también devuelve ese borrado si se vuelve a ejecutar; «Subir foto» y «Atajos de teclado» miden 36 px y «Ayuda» 43 px; cancelar o marcar «no atendida» una visita ya formulada no anula la fórmula; si cambian al profesional después de formular, la anula solo quien la emitió.
- **Pendiente:** avisos al cliente (turno 7), subir resultados de exámenes (turno 6), confirmación de abogado sobre la firma en imagen y el tiempo de conservación.

## Correcciones del turno 5 (`fix/formula-consistencia`)
**Sin migración y sin variables nuevas.** Cada punto se reprodujo primero con una prueba.

- **Alergias:** con texto en la ficha, ninguna pantalla dice «Ninguna registrada»; muestra lo escrito, como el PDF.
- **Fórmula vigente:** la visita no pasa a «Cancelada» ni a «No atendida» (cliente, profesional y administración) hasta anularla. Las cancelaciones automáticas solo tocan reservas «Pendiente de pago», que no tienen fórmula.
- **Al emitir y al anular** la pantalla se actualiza con la respuesta, sin esperar la recarga.
- **Peso:** al formular llega el de la visita; si cambia, queda igual en la ficha, el historial y el PDF.
- **Escritorio:** los pasos de la atención caben sin barra de desplazamiento.
- **Perfil del estilista:** ya no pide la firma.
- **Tras la revisión del PR:** con fórmula vigente tampoco se reprograma ni se cambia de profesional (quien emitió dejaba de ver la visita y no podía anular). «No puedo atenderla» le dice al veterinario que anule primero. La visita del estilista ya no pide las fórmulas. Se agregó `recorrido-completo.spec.ts`; la prueba «sin firma» ahora simula la falta de firma en vez de borrar la de Carlos, porque las dos corren a la vez.
- **Aprobado por el propietario:** el peso sin cambios no toca la ficha; en tableta los pasos usan dos líneas; las visitas antiguas no se tocan.
- **Anotado sin corregir:** una visita que ya hubiera cambiado de profesional con fórmula vigente antes de esta corrección sigue igual.
