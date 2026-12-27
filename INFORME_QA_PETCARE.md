# Informe QA y plan de corrección: PetCare 360°

**Fecha:** 27 dic 2026 · **Versión:** PR #15 (`606f2cf`), en local con base `petcare360_preview`
**Uso:** sirve como informe y como plan para Claude Code (prompts en la sección 7)
**Decisiones aplicadas:** se arranca solo en Pasto, reservas y cancelaciones con mínimo 2 horas, sin devolución si nadie abre la puerta y 30 minutos de traslado entre visitas (sección 6)

## 1. Resultado

El recorrido principal funciona entre los cuatro usuarios: registrar, pagar, agendar, confirmar, avisar «en camino», atender, calificar, cancelar y devolver. **No lo abriría a clientes reales** hasta corregir los 6 hallazgos P1.

| Prioridad | Cantidad | Significado |
|---|---:|---|
| P1 | 6 | Riesgo para la mascota, visitas perdidas o ventas bloqueadas |
| P2 | 10 | Confunde o rompe la relación entre roles |
| P3 | 9 | Pulido y mejoras |

Origen de cada hallazgo: **[App]** visto en pantalla · **[Código]** leído en el repo, sin reproducirlo.

## 2. Qué se probó

| Flujo | Resultado |
|---|---|
| Registro, activación e ingreso de cliente | Funciona, con fricción (P3-1) |
| Registrar mascota con alergia | Se guarda, pero no llega al profesional (P1-1) |
| Agendar y pagar una visita | Funciona; falla sin aviso con textos largos (P1-3) |
| Comprar plan: pago rechazado y aprobado | Funciona |
| Agendar con plan y reprogramar | Funciona |
| Confirmar, «en camino», realizar y registrar tratamiento | Funciona |
| Calificar y verla como administrador | Funciona |
| Cancelar, devolver y avisar por correo | Funciona |
| Crear profesional e invitarlo por correo | Funciona, sin validar datos (P2-6) |
| Bloqueo de rutas de administrador al profesional | Funciona |
| Vista a 390 px, modo oscuro | Sin desbordes en las páginas revisadas; un ícono ilegible (P3-2) |

**No se probó:** pago real con Wompi, ingreso con Google, recuperación de contraseña, activación completa del profesional, edición de planes y servicios, lector de pantalla, rendimiento y modo claro en todas las pantallas.

## 3. P1: corregir antes de abrir al público

### P1-1. El veterinario no ve las alergias [App]
- **Pasos:** registrar una mascota con «alérgica a la penicilina», agendar consulta y abrirla como Carlos.
- **Ocurre:** no aparece. El formulario dice que es información «que deba conocer el profesional», pero ni la cita ni el historial de la API la envían.
- **Corregir:** incluir `condiciones_medicas`, sexo, edad y esterilización en el detalle de la cita para Personal y Administrador, y en Atención mostrar una alerta arriba de los botones.
- **Aceptación:** la alergia se ve sin desplazarse a 390 px y también dentro del formulario de tratamiento. Si no hay, dice «Sin condiciones registradas».

### P1-2. Hay visitas que el profesional no puede ver en su agenda [App]
- **Pasos:** agendar para el 5 de enero y entrar como Diana.
- **Ocurre:** el cliente elige entre 14 días, pero la agenda muestra de ayer a 5 días adelante. La visita solo se abre desde el correo o con el enlace directo.
- **Corregir:** en `personal/Agenda.tsx`, ampliar a 14 días, marcar cuáles tienen visitas y añadir dos listas: «Por confirmar», sin importar la fecha, y «Próximas».
- **Aceptación:** toda visita futura asignada es accesible desde la agenda en máximo dos toques.

### P1-3. Agendar falla sin explicar por qué [App]
- **Pasos:** escribir más de 255 caracteres en «Indicaciones» y continuar al pago.
- **Ocurre:** la pantalla regresa al paso 2 sin mensaje. El campo permite 500 y la API 255. Al elegir hora de nuevo aparece el error, en inglés: «Too big: expected string…».
- **Causa:** `alFallar` en `Agendar.tsx` borra el horario ante **cualquier** error, y con él desaparece el paso 3, que contiene la alerta. También oculta errores de pago o de red.
- **Corregir:** igualar límites a 255 con contador; borrar el horario solo si el error es de horario ocupado; mostrar la alerta fuera del paso 3; traducir los mensajes de validación de la API.
- **Aceptación:** cualquier error se ve de inmediato, en español y sin perder lo escrito.

### P1-4. Se venden visitas en cualquier ciudad [App]
- **Pasos:** registrarse con ciudad «Bogotá», agendar y pagar.
- **Ocurre:** se acepta el pago y se asigna a Carlos. Además, la visita no muestra la ciudad y «Cómo llegar» busca «Calle 100 # 10-10, Colombia», que puede llevar a otra ciudad.
- **Corregir (cobertura inicial: solo Pasto):**
  - Lista de ciudades en configuración de la API (`CIUDADES_COBERTURA=Pasto`), expuesta a la web. Añadir una ciudad no debe exigir cambiar código.
  - Registro, perfil y agendamiento usan un selector, no texto libre. Al agendar se elige la ciudad de **la visita**, que se guarda en la cita (`ciudad_atencion`, migración nueva).
  - Comparar sin distinguir mayúsculas, tildes ni espacios: hay cuentas con la ciudad escrita a mano.
  - Quien vive en otra ciudad puede tener cuenta, pero ve «Por ahora solo atendemos en Pasto».
  - La API valida **antes de cobrar** en `POST /pagos/checkout`, `POST /pagos/checkout-cita` y `POST /citas`.
  - Mostrar la ciudad en la ficha y usarla en «Cómo llegar». La portada también debe decir que se atiende en Pasto.
- **Aceptación:** con una visita en Bogotá no se puede agendar, ni comprar un plan si el perfil está en Bogotá; la API responde 422 sin crear pago. «pasto» y «PASTO » se aceptan. El mapa busca «…, Pasto, Nariño, Colombia».

### P1-5. Una visita futura puede marcarse «No atendida» [App]
- **Pasos:** como Diana, confirmar la visita del 5 de enero y marcarla «No atendida» el 27 de diciembre.
- **Ocurre:** se acepta, no se puede deshacer y desaparece de «Próximas». El cliente no recibe correo.
- **Corregir:** aplicar la política de la sección 6.2.
  - El profesional marca «Nadie abrió la puerta» solo desde **15 minutos después** de la hora de inicio. `Realizada` se permite desde la hora de inicio; hoy basta con que sea el mismo día.
  - Antes de confirmar, la app le pide llamar al cliente y escribir una nota de lo ocurrido.
  - El cliente recibe un correo con lo que pasó y cómo reclamar. El canal de contacto llega con el P1-6: mientras no exista, el correo no lo inventa, y esta política no se publica en producción.
  - El administrador puede corregir el motivo o hacer una excepción, dejando quién, cuándo y por qué.
- **Aceptación:** la API responde 422 antes de esa hora, el botón explica desde cuándo se habilita y no se puede confirmar sin nota.

### P1-6. Faltan los datos legales y de contacto [Código]
- **Ocurre:** `legal/responsable.ts` tiene todos los datos de la empresa «POR COMPLETAR» y `landing/contacto.ts` está vacío. Un cliente que ya pagó no tiene cómo pedir ayuda desde la app.
- **Corregir:** completar los datos reales, que debe entregar el propietario, y añadir «Ayuda» en el menú de cuenta y en el detalle de cita y de pago. No inventar datos.
- **Aceptación:** `LEGAL_COMPLETO` es verdadero y el despliegue de producción falla si no lo es. Un abogado debe revisar los textos, como advierte el propio archivo.

## 4. P2: relación entre roles

| ID | Hallazgo | Corrección |
|---|---|---|
| P2-1 [App] | Tras pagar dice «tu cita está confirmada», pero queda «Programada», a la espera del profesional | «Pago recibido: tu cita está programada. Te avisaremos cuando Carlos la confirme» |
| P2-2 [App] | Al cliente no le llega correo cuando el profesional confirma ni cuando la visita termina | Avisar la confirmación; al terminar, enviar el resumen e invitar a calificar |
| P2-3 [App] | El profesional solo puede confirmar: no puede decir que no puede asistir | «No puedo atenderla», con motivo, que avise al administrador |
| P2-4 [Código] | El administrador no puede crear citas ni reasignar profesional desde la app. La API sí permite crearlas | Añadir «Nueva cita» y «Cambiar profesional» |
| P2-5 [App] | El detalle de cita del administrador no muestra quién atiende, el pago o plan, ni la calificación. La tabla no muestra el cliente | Completar ambos |
| P2-6 [App] | Se creó un profesional con celular «telefono» y documento «abc12» | Validar formato en web y API, también en registro y perfil |
| P2-7 [Código] | Un profesional que no ha activado su cuenta figura «Disponible» y puede recibir visitas | Asignar solo a cuentas activadas, o a fichas sin cuenta que el administrador habilite |
| P2-8 [App] | Firulais tiene una vacuna vencida y el Inicio del cliente no lo menciona | Tarjeta «Vacuna vencida», con botón que abra Agendar con mascota y servicio elegidos |
| P2-9 [Código] | La vacuna se identifica por texto libre y se propone «Vacunación». Si no se escribe igual que antes, la anterior sigue «Vencida» | Elegir la vacuna de una lista, con las ya aplicadas primero |
| P2-10 [App] | Una visita con plan «No atendida» devuelve el uso, aunque el detalle sigue diciendo «1 uso incluido». Es lo contrario de la política decidida | Se resuelve con la sección 6.2, en el PR A |

## 5. P3: pulido

1. **Registro:** la contraseña se pide tres veces (crear, activar e ingresar). Dejar la sesión iniciada al activar. [App]
2. **Inicio en modo oscuro:** el ícono de calendario sobre la tarjeta amarilla casi no se ve. [App]
3. **Cliente nuevo:** el Inicio dice «No tienes visitas» sin ningún botón. Guiarlo a «Registra tu primera mascota». [App]
4. **Agendar:** dice «desde $ 60.000», aunque el precio es fijo, y no indica qué servicios cubre el plan hasta el paso 3. [App]
5. **Anticipación:** a la 1:36 p. m. se pudo reservar para las 2:00 p. m., y el pago tenía plazo hasta las 2:36. Se corrige con el mínimo de 2 horas (sección 6.1). [App]
6. **Reprogramar:** abre en «Hoy» y no en la fecha actual de la cita; muestra «a. m..» con doble punto. [App]
7. **Catálogo:** «Baño y peluquería» dice que lo atiende «Cualquiera», pero la API exige estilista. Con los servicios actuales, a un auxiliar, cuidador o entrenador nunca se le asignan visitas. [App y Código]
8. **Perfil:** ofrece «Efectivo» como pago preferido, aunque no se puede pagar así. El profesional ve la autorización «Datos de salud de tus mascotas», que no le corresponde. [App]
9. **Profesional:** no tiene historial de visitas ni ve sus calificaciones. [App]

## 6. Reglas de negocio decididas

### 6.1 Reservas: mínimo 2 horas de anticipación

- Variable `CITA_ANTELACION_MIN=120` en la API, que la web lee y no repite como número fijo.
- Aplica al cliente al agendar, pagar una visita y elegir el **nuevo** horario al reprogramar. Se valida en `disponibilidad` y de nuevo al reservar.
- El administrador puede agendar con menos tiempo, para urgencias.
- El plazo de pago sigue en 60 minutos: con 2 horas mínimas, siempre vence antes de la visita.
- La portada y `primerDiaAgendable()` respetan la regla: si hoy ya no quedan cupos, proponen mañana.
- **Aceptación:** a las 1:36 p. m. el primer cupo de hoy es 4:00 p. m.; a la 1:30 p. m. exacta es 3:30 p. m. Una petición directa a la API con menos tiempo responde 422 y no crea pago.

### 6.2 Si nadie abre la puerta: no se devuelve el dinero ni el uso del plan

| Caso | Pago individual | Plan | Quién lo registra |
|---|---|---|---|
| **Cliente ausente** | No se devuelve | El uso se descuenta | Profesional, tras 15 minutos de espera y una llamada |
| **El profesional no llegó** | Se devuelve | El uso vuelve | Administrador |
| **Excepción** | Se devuelve | El uso vuelve | Administrador, con motivo |

**Cambios técnicos**
- Migración nueva en `cita`: `motivo_no_atendida` (`Cliente ausente` o `Profesional no asistió`), `nota_no_atendida`, `excepcion_devolucion` (por defecto falso) y los datos de quién la autorizó.
- Hoy `No atendida` siempre devuelve el uso. La nueva regla: **consume** si el motivo es `Cliente ausente` y no hay excepción. Las citas antiguas sin motivo conservan el comportamiento actual.
- Escribir la regla una sola vez en `suscripciones/uso.js` y usarla en `SQL_TIENE_USOS`, `usadosDeServicio`, `suscripciones.service.js` y la consulta de `exigirUsoDePlan` en `citas.service.js`, que hoy tiene los estados escritos a mano.
- No confundir con `ESTADOS_LIBERAN`, que define si el **horario** queda libre: ese no cambia.
- Si el profesional no asistió o hay excepción en un pago individual, crear la devolución en la misma transacción, con el flujo actual. Nunca dos por el mismo pago.
- Si el plan ya venció, devolver el uso no sirve al cliente: avisar al administrador para que lo resuelva.

**Texto propuesto para los Términos** (sección «Inasistencia», hoy redactada solo como posibilidad de cobro)

> Si el profesional llega a la dirección en el horario acordado y nadie lo recibe, esperará 15 minutos e intentará comunicarse contigo al número registrado. Si no es posible realizar la visita, la cita se marcará como «No atendida»: no se devolverá el valor pagado y, si usabas un plan, el uso se descontará. Si crees que hubo un error o tuviste una emergencia, escríbenos y revisaremos tu caso. Si quien no asiste es nuestro profesional, te devolveremos el valor o el uso.

**Aviso antes de pagar o confirmar con plan**

> Asegúrate de que alguien reciba al profesional. Si nadie abre tras 15 minutos de espera, la visita no se reembolsa.

- El aviso debe estar visible junto al botón, no solo en los Términos.
- Al cambiar el texto, subir la versión `terminos` en `consentimientos/versiones.js` y `VERSION_LEGAL` en `legal/responsable.ts`. Hoy la web usa una sola versión para todos los documentos: comprobar que no se pidan autorizaciones que no cambiaron.
- Publicar la regla antes de abrir a clientes reales. Si para entonces ya hay visitas agendadas, a esas se les aplica la política anterior.
- **Un abogado debe revisar la política antes de publicarla**, en especial frente a los derechos de retracto y reversión del pago que ya mencionan los Términos (Ley 1480 de 2011).

**Aceptación**
- [ ] Cliente ausente con plan: el uso pasa de 0 a 1 y no se puede volver a agendar con él.
- [ ] Cliente ausente con pago individual: no se crea devolución.
- [ ] Profesional no asistió: vuelve el uso, o se crea una sola devolución.
- [ ] Una excepción devuelve una sola vez, aunque se pulse dos veces.
- [ ] El detalle del cliente dice con claridad qué pasó con su dinero o su uso.
- [ ] El profesional no puede marcar «Profesional no asistió» ni hacer excepciones.

### 6.3 Cancelaciones: el cliente puede cancelar hasta 2 horas antes

| Quién y cuándo | Resultado |
|---|---|
| Cliente, con 2 horas o más | Cancela en la app; vuelve el dinero o el uso |
| Cliente, con menos de 2 horas | No puede cancelar en la app. Ve por qué y cómo pedir ayuda |
| Profesional o administrador, antes de la visita | Se devuelve siempre |
| Emergencia del cliente | El administrador puede cancelar y devolver, con motivo |

- Variable `CITA_CANCELAR_ANTELACION_MIN=120`. Es el mismo límite que ya existe para reprogramar.
- Validar en `cambiarEstado`, dentro de la transacción: hoy solo impide cancelar si la visita ya empezó. Código `CANCELACION_TARDIA`, 422.
- Dejar `REEMBOLSO_ANTELACION_MIN_HORAS=0`: toda cancelación que se le permita al cliente devuelve. Una segunda regla de tiempo solo confundiría.
- La API entrega `cancelable_hasta` y la web lo usa; no calcula la regla por su cuenta.
- El detalle muestra «Puedes cancelar o reprogramar hasta las 9:00 a. m.». Después, el botón se reemplaza por la explicación y el enlace de ayuda.
- El límite se informa antes de pagar y en el recordatorio de 24 horas. Si alguien reserva con poco más de 2 horas, se le avisa que casi no tendrá tiempo para cancelar.
- Actualizar en los Términos las cláusulas que hoy permiten cancelar mientras la visita no se haya realizado.

**Texto propuesto para los Términos**

> Puedes cancelar o reprogramar tu cita desde la app hasta 2 horas antes de la hora programada, y te devolveremos el valor pagado o el uso de tu plan. Después de ese momento ya no podrás hacerlo desde la app. Si tienes una emergencia, escríbenos y revisaremos tu caso. Si cancelamos nosotros, siempre te devolveremos el valor o el uso.

**Aceptación** (visita a las 11:00 a. m.)
- [ ] A las 9:00 a. m. exactas todavía se puede cancelar; a las 9:01 la API responde 422 y no cambia nada.
- [ ] El administrador puede cancelar a las 10:30 a. m. y se crea una sola devolución.
- [ ] Con plan, cancelar a tiempo devuelve el uso.

### 6.4 Traslado: 30 minutos entre visitas

- Variable `CITA_TRASLADO_MIN=30`. Entre el fin de una visita y el inicio de la siguiente **del mismo profesional** debe haber al menos ese tiempo, en ambos sentidos.
- No se suma a la duración que ve el cliente ni se exige después de la última visita del día.
- Crear una sola función para detectar choques y usarla en los cuatro lugares que hoy lo calculan por separado: `disponibilidad`, `insertarReserva`, `profesionalParaHorario` (`citas.service.js`) y `aplicarACita` (`pagos.service.js`, pagos aprobados tarde).
- También aplica cuando agenda el administrador, porque el profesional igual debe desplazarse.
- No mover las visitas ya agendadas. Las canceladas y no atendidas siguen sin ocupar horario.

| Visita a las 9:00 a. m. | Termina | Siguiente cupo del mismo profesional |
|---|---|---|
| Vacunación o desparasitación, 20 min | 9:20 | 10:00 a. m. |
| Consulta general, 40 min | 9:40 | 10:30 a. m. |
| Baño y peluquería, 60 min | 10:00 | 10:30 a. m. |

**Efecto en la capacidad:** por profesional, en la jornada de 8:00 a. m. a 6:00 p. m., el máximo baja de 10 a 7 consultas o baños al día, y de 20 a 10 vacunaciones.

**Aceptación**
- [ ] Se cumplen los tres casos de la tabla.
- [ ] Con una visita a las 9:00 a. m. no se ofrece una consulta a las 8:00 a. m., porque terminaría a las 8:40.
- [ ] Otro profesional libre sí puede tomar ese horario.
- [ ] Dos reservas simultáneas no pueden dejar menos de 30 minutos.

**Más adelante:** no exigir traslado cuando un cliente agenda dos mascotas seguidas en la misma dirección.

## 7. Plan para Claude Code

**Reglas:** leer `apps/api/specs/constitution.md` y `DESIGN.md`; una rama y un PR por bloque; no integrar a `main`; no editar migraciones existentes y usar el siguiente número libre; sin dependencias nuevas; cada corrección lleva una prueba que falle antes y pase después. Verificar cada hallazgo contra el código antes de tocarlo.

| PR | Rama | Contenido |
|---|---|---|
| A | `fix/visita-segura` | P1-1, P1-2, P1-3, P1-5, P2-10 y secciones 6.2 y 6.3 |
| B | `feat/pasto-y-reservas` | P1-4, P1-6, P2-6, P3-5 y secciones 6.1 y 6.4 |
| C | `feat/roles-conectados` | P2-1 a P2-5 y P2-7 |
| D | `feat/salud-y-pulido` | P2-8, P2-9 y el resto de P3 |

**Orden con `PLAN_FINANZAS.md`:** PR A → PR B → Finanzas PR 1 → PR C → Finanzas PR 2 → PR D. Finanzas PR 2 calcula lo que se paga al profesional con `Realizada` y `Cliente ausente`, que define el PR A.

**Prueba de punta a punta obligatoria (PR C):** un cliente registra una mascota con alergia → paga → el profesional ve la alergia y confirma → el cliente recibe el aviso → atiende y registra → el cliente califica → el administrador ve pago, profesional y calificación en la misma cita.

**Prompt para el PR A**

> Lee INFORME_QA_PETCARE.md completo y trabaja solo el PR A de la sección 7, con las políticas de las secciones 6.2 (nadie abre la puerta) y 6.3 (cancelaciones), partiendo de la rama del PR #15 si aún no está integrado. Primero reproduce cada hallazgo con una prueba que falle y muéstrame la lista de archivos que vas a cambiar. Espera mi aprobación. Después corrige, ejecuta las pruebas de API, lint, build y E2E, y abre el PR sin integrarlo.

**Prompt para el PR B**

> Lee INFORME_QA_PETCARE.md completo y trabaja solo el PR B de la sección 7, desde main con el PR A integrado. La cobertura inicial es solo Pasto y la anticipación mínima es de 2 horas (sección 6.1) y se dejan 30 minutos de traslado entre visitas (sección 6.4). Muéstrame primero los archivos que vas a cambiar y espera mi aprobación. Pídeme los datos legales y de contacto que falten; no los inventes. Después ejecuta las pruebas de API, lint, build y E2E, y abre el PR sin integrarlo.

Para C y D, usa el mismo prompt cambiando la letra.

## 8. Datos de prueba que quedaron en la base de vista previa

- Profesional «Prueba Auxiliar QA» (`qa.auxiliar@demo.co`), inactivo.
- Cliente «Prueba Cliente QA» (`qa.cliente@demo.co`) y su mascota «Luna QA».
- Citas 4 a 8: una realizada, una no atendida, una cancelada con devolución procesada y dos programadas (28 y 30 de diciembre).
- Plan Básico activo para Firulais y una calificación de 5 estrellas a Carlos.
