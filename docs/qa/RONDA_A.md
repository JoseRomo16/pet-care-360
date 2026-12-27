# Ronda de QA A — PR #19 (visita segura, inasistencias y cancelaciones)

**Fecha:** 27 dic 2026 · **Base:** `fix/visita-segura` · **Entorno:** BD propia `petcare360_qa_ra`, API `:3900` (pagos simulados, Mailpit), web `:5973`.
**Método:** recorrido por la UI (Playwright, 390 y 1440 px, modo claro y oscuro) y por la API (scripts con los cuatro roles y una cuenta nueva registrada por correo), leyendo cada correo en Mailpit.
Capturas con prefijo `qar-` (carpeta de trabajo del QA, no se versionan).

Severidad: **P1** bloquea · **P2** confunde · **P3** pulido · **Mejora** idea de UX.

## Resumen

| Severidad | Cantidad | Corregidos en este PR | Pendiente / decisión |
|---|---:|---:|---:|
| P1 | 0 | 0 | 0 |
| P2 | 9 | 8 | 1 |
| P3 | 15 | 4 | 11 |
| Mejora | 9 | 0 | 9 |

No apareció ningún P1 nuevo: la visita segura (alergias, agenda de 14 días, No atendida a los 15 min con nota, ventana de 2 h) se comporta como dice la política del informe (6.2 y 6.3).

## Hallazgos

| ID | Sev. | Rol | Pasos | Esperado vs real | Captura | Causa / archivo | Estado |
|---|---|---|---|---|---|---|---|
| A-01 | P2 | Cliente, profesional | Recibir «Cita programada», «Visita no atendida» y «Devolución» | Los correos dicen «escríbenos desde Ayuda **(o responde a este correo)**», pero el pie dice «mensaje automático; **no respondas**» y `MAIL_FROM` es `no-responder@`. Quien responde no es leído | (Mailpit) | `mail/plantillas-notificaciones.js` | **Corregido** (el aviso solo remite a Ayuda) + prueba |
| A-02 | P2 | Cliente | Detalle de cita con menos de 2 h; `/ayuda` sin canal configurado | «…y **responde al correo de tu cita**» / «Responde al correo de tu cita»: contradice A-01 y manda a un buzón que nadie lee | `qar-cita5.png` | `Citas.tsx` (`AyudaCita`), `Ayuda.tsx` | **Corregido**: dice que el canal se está habilitando y que los correos son automáticos. **El canal real sigue pendiente (decisión del dueño, ver abajo)** |
| A-03 | P2 | Cliente, profesional | Correo «Cita programada» y su vista previa | «hasta 8:00 a. m.**.** Después…» y «10:00 a. m.**.**» (doble punto). Además la hora límite no decía «las» | (Mailpit) | `plantillas-notificaciones.js`, `notificaciones.service.js` | **Corregido** + prueba |
| A-04 | P3 | Profesional | Atención de una visita confirmada | «No atendida: disponible desde las 4:45 p. m.**..**» | `qar-pers-cita5.png` | `personal/Agenda.tsx:445` | **Corregido** |
| A-05 | P2 | Cliente | Registrar mascota con nombre «   » (solo espacios) | Debía rechazarse; se crea una mascota **sin nombre** y aparece como tarjeta vacía en Agendar y en Planes | `qar-ag-paso1.png`, `qar-qa-plan_det-1440-dark.png` | `mascotas.schema.js` (`nombre` sin `trim`) | **Corregido** + prueba |
| A-06 | P2 | Todos (API) | `POST` con JSON mal formado o de más de 100 kb | 400/413 en español; real: **500** «Ocurrió un error inesperado» (en desarrollo filtra «Unexpected token…») | — | `middleware/error.js` | **Corregido** + prueba |
| A-07 | P2 | Todos (API) | `GET /citas/99999999999999` (o mascotas, planes…) | 400; real: **500** («value out of range for type integer») | — | `*.schema.js` (id sin tope) | **Corregido** (`max(2147483647)`) + prueba |
| A-08 | P2 | Cliente | Modo oscuro, Inicio con el profesional «en camino» | El nombre «Carlos va en camino» se ve **oscuro sobre oscuro** (ilegible) | `qar-dark-home2.png` (después) | `tema.css`: el bloque mango fuerza tinta oscura y el panel interior es oscuro | **Corregido** |
| A-09 | P2 | Todos | Recargar cualquier pantalla con sesión | Pantalla **en blanco** 1–3 s (con la API lenta o caída, hasta ~8 s) | `qar-apicaida-t1.png`, `qar-skel2.png` | El esqueleto de `ExigirConsentimiento` quedaba con 0 px de ancho dentro de una rejilla centrada (`legal.css`) | **Corregido** |
| A-10 | P3 | Cliente, admin | Chip de pago devuelto | Dice «Reembolsado»; Términos, Ayuda y correos dicen «devolución» | — | `ui.tsx` | **Corregido** («Devuelto») |
| A-11 | P3 | Administrador | Panel a 1440 px con un nombre de mascota largo | La columna «Estado» queda cortada («Confirmad…») dentro de la tarjeta | `qar-admin-_admin-1440-dark.png` | `operacion.css:108` `.pc-citas td { white-space: nowrap }` (solo «Servicio» y «Dirección» se parten) | Pendiente: probé `overflow-wrap` y no basta; hay que dejar partir la columna «Mascota» |
| A-12 | P3 | Profesional | Visita ya cerrada | «Esta visita **está** no atendida» | `qar-na-hecho.png` | `personal/Agenda.tsx:459` | **Corregido** («quedó como…») |
| A-13 | P3 | Todos (API) | Violación de unicidad en producción | La respuesta incluye `detalle` con la llave (`Key (correo)=(…) already exists`) | — | `middleware/error.js` | **Corregido** (solo fuera de producción) |
| A-14 | P2 | Cliente | Registrarse con un correo ya usado | 409 «Ya existe una cuenta con ese correo»: **permite enumerar correos**. «Olvidé mi contraseña» y el ingreso sí son neutros | — | `auth.service.js` | **Decisión del dueño** (ver abajo) |
| A-15 | P3 | Cliente | 10 intentos de ingreso/registro/recuperación en 15 min desde la misma IP | Se cuentan también los ingresos buenos y los 400 de validación; en una red compartida (oficina, café) se bloquea a gente legítima. El mensaje 429 usa «intente» (usted) y no dice cuánto esperar | — | `middleware/rateLimit.js` | Pendiente (recomendación: contar solo fallos, usar `Retry-After` en el texto, mensaje en «tú») |
| A-16 | P3 | Cliente | Agendar: el día inicial es **Hoy** aunque ya no queden horarios | Aviso «Hoy ya no hay horarios disponibles, prueba mañana» y un paso extra | `qar-ag-paso1.png` | `Agendar.tsx` / `primerDiaAgendable` | Pendiente (Mejora de conversión: preseleccionar el primer día con horarios) |
| A-17 | P3 | Cliente | Reservar a las 4:17 p. m. para las 4:30 p. m. | Se permite con 13 min de anticipación | — | Regla 6.1 (2 h) | Pendiente: **es el QA PR B** |
| A-18 | P3 | Cliente | Fechas en el detalle del pago | «martes, 5 de enero…» en minúscula, y en otros sitios «Martes, 5 de enero» | `qar-ag-pago` | `fechaLarga` sin `mayus` | Pendiente |
| A-19 | P3 | Cliente | Mensajes de error de estado | «No se permite pasar de Cancelada a Cancelada con el rol Cliente» (jerga) | — | `citas.service.js` | Pendiente |
| A-20 | P3 | Cliente | Registrar mascota con nacimiento en 2030 o 1900 | Se acepta | — | `mascotas.schema.js` | Pendiente (validar que no sea futura ni anterior a ~30 años) |
| A-21 | P3 | API | Validación de campos | Etiquetas feas en la API: «Id mascota», «Acepta terminos», «Tipo documento»; peso negativo dice «Debe ser como mínimo 0» (debería ser «mayor que 0») | — | `validate.js` / etiquetas | Pendiente |
| A-22 | P3 | Cliente, profesional | Tamaño táctil | Enlace del logo en la cabecera 36 px de alto; «Subir foto» y «Retirar autorización» 36 px; casillas de 24 px; enlaces de tabla 17 px (la fila entera es clicable) | — | `app.css` | Pendiente (el mínimo del sistema es 44 px) |
| A-23 | P3 | Todos | API caída | El error «No hay conexión con el servidor» tarda ~8–10 s en salir (reintentos). Mensaje correcto | `qar-apicaida-t10.png` | `main.tsx` (`retry`) | Pendiente |
| A-24 | P3 | Cliente | Términos, «Si cancelamos nosotros» | Dice «cancela **o reprograma** … siempre se devuelve el valor»: reprogramar no devuelve nada | — | `Terminos.tsx` | **Decisión del dueño / revisión legal** |

### Mejoras de UX (ordenadas por impacto)

1. **Canal de ayuda real** (correo de soporte, WhatsApp y un formulario «Necesito ayuda» dentro de la app): hoy la política manda a «escribirnos» y no hay a dónde (A-02). Es lo que más pesa para abrir al público.
2. Correo de confirmación cuando **el cliente** cancela o reprograma (hoy solo llega el de devolución si había pago; con plan no llega nada).
3. Preseleccionar el primer día con horarios en Agendar (A-16) y mostrar cuántos días hay disponibles.
4. **Historial de pagos** del cliente: no existe `/cliente/pagos`; hoy solo se ve el pago dentro de cada cita o plan.
5. Reintentos más cortos / botón «Reintentar» inmediato cuando falta conexión (A-23).
6. En la agenda del profesional, el estado «En camino» debe verse en la tarjeta (hoy sigue «Confirmada» y el botón «Voy en camino»).
7. Mostrar la ciudad y la zona en la ficha de la visita (PR B).
8. Desde el aviso «menos de 2 h» ofrecer directamente el botón de ayuda con la cita ya indicada.
9. Contar por cuenta (no solo por IP) los intentos de ingreso (A-15).

## Decisiones del dueño

- **Canal de contacto (A-02):** en cuanto exista correo de soporte y WhatsApp, se llenan en `landing/contacto.ts` y `/ayuda`, el detalle de cita y los correos los muestran solos. Recomendación: un buzón `soporte@` real y un formulario en la app que lo alimente, antes de abrir al público.
- **Enumeración por registro (A-14):** recomendación: dejar el 409 (es mejor experiencia y el correo de recuperación ya es neutro) **o** responder igual que en recuperar («te enviamos un correo»). Es una decisión de producto, no un bug.
- **Términos (A-24):** revisar con el abogado la frase de «reprograma».

## Lo que funciona bien

- Política 6.2 y 6.3 de punta a punta: la API rechaza cancelar/reprogramar con menos de 2 h (`CANCELACION_TARDIA`, `REPROGRAMACION_TARDIA`), «No atendida» antes de los 15 min (`NO_ATENDIDA_PRONTO`, con la hora exacta), el profesional no cancela sin motivo, el administrador corrige a «Profesional no asistió» y se crea **una sola** devolución; reprogramar conserva el uso del plan; cancelar con plan devuelve el uso.
- La alerta de alergia sale en la ficha y sobre las acciones de Atención (390 px, claro y oscuro).
- Permisos: probados 36 casos entre roles (IDOR en mascotas, citas, pagos, devoluciones, calificación, tratamiento, en camino, historial; rutas de administración con otro rol; tokens basura y `alg: none`). Siempre 403/404, sin filtrar datos.
- Doble envío del pago: el segundo `checkout` devuelve el mismo pago; aprobar un pago ya aprobado no lo duplica; un pago aprobado tarde revive la cita si el horario sigue libre.
- Citas «Pendiente de pago» vencen a los 60 min y se cancelan solas.
- Recuperar contraseña: enlace por correo, 8–15 caracteres (7 y 16+ rechazados con mensaje claro), el enlace sirve una sola vez, la clave anterior deja de servir. Activación de profesional invitado por correo: funciona.
- XSS: nombre de mascota, condiciones, observaciones, notas y nombres con `<script>`/`<img onerror>` se muestran como texto en la web y se escapan en los correos HTML.
- Accesibilidad de formularios: etiquetas, errores con `role=alert`, foco al diálogo y de vuelta al botón con Escape, orden de tabulación lógico, árbol de accesibilidad con nombres y regiones.
- Cabeceras de seguridad (CSP `default-src 'none'`, HSTS, nosniff, frame-ancestors) y respuestas neutras en ingreso y recuperación.
- Móvil a 390 px sin desborde horizontal en ninguna pantalla de los tres roles.

## No probado y por qué

- Pago real con Wompi y «Continuar con Google»: requieren credenciales externas.
- PWA sin conexión / instalación y red lenta emulada: no se emuló (RAM limitada, un solo navegador); solo se probó API caída.
- Sesión revocada en otra pestaña y doble pestaña: cubierto por `tests/sesiones.test.js`, no repetido en navegador.
- Lector de pantalla real y Lighthouse (límite de RAM); solo el árbol de accesibilidad de Playwright.
- **768 px no se probó** (RAM limitada). Matriz hecha: 390 claro y oscuro (todas las pantallas de los tres roles), 1440 claro, y 1440 oscuro solo con métricas (sin revisar cada captura).
- Foto de perfil desde el selector del navegador (se probó la API: rechaza SVG, GIF falso y PNG sin reconvertir).
- Correos en clientes reales (Gmail/Outlook): solo HTML y texto en Mailpit.
