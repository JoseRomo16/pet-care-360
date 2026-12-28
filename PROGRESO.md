# Progreso: plan de QA y Finanzas

Orden acordado: QA PR A → QA PR B → Finanzas PR 1 → QA PR C → Finanzas PR 2 → QA PR D.
Reglas: un PR a la vez, cada uno en su rama desde `main` actualizado; se muestran los archivos a cambiar y se espera aprobación antes de escribir código; al terminar se corren todas las pruebas contra una base local, se abre el PR sin integrarlo y se detiene hasta que el propietario confirme la integración del anterior.

| # | PR | Rama | Estado |
|---|----|------|--------|
| 0 | Documentos del plan (`INFORME_QA_PETCARE.md`, `PLAN_FINANZAS.md`, este archivo) | `docs/plan-qa-y-finanzas` | Integrado (#16) |
| 1 | QA PR A: visita segura, inasistencias y cancelaciones | `fix/visita-segura` | Integrado (#19). Política de inasistencia **activa por defecto**; incluye `/ayuda` y la ronda de QA (`docs/qa/RONDA_A.md`) |
| 2 | QA PR B: solo Pasto, reservas con 2 horas y traslado | `feat/pasto-y-reservas` | **PR #22 abierto, sin integrar.** Aplicar la migración 017 en Supabase **antes** de integrar (Render publica al integrar). Qué probar a mano: sección «QA PR B» más abajo |
| 3 | Finanzas PR 1: ingresos | `feat/finanzas-ingresos` | Pendiente |
| 4 | QA PR C: roles conectados | `feat/roles-conectados` | Pendiente |
| 5 | Finanzas PR 2: profesionales | `feat/finanzas-profesionales` | Pendiente |
| 6 | QA PR D: salud y pulido | `feat/salud-y-pulido` | Pendiente |

## Pendiente fuera de estos PR
- Datos legales y de contacto reales (P1-6): los entrega el propietario; no se inventan.
- Revisión legal de Términos y Privacidad (Ley 1480). Los Términos v2026-12-27 (cancelación a 2 h, inasistencia) y la política de inasistencia ya están activos; el QA PR B sube Términos y Política de datos a **v2026-12-28** (Pasto, 2 h, traslado, ciudad de la visita) y falta la revisión del abogado antes de abrir al público. Pendientes para esa revisión: la jurisdicción «Pasto, Nariño» y la frase de reprogramación (conserva el pago o el uso; no devuelve nada).
- Canal de ayuda: con el QA PR B, `landing/contacto.ts` trae el correo de soporte (se ve en `/ayuda`, el pie de la portada y «Mis citas»); teléfono y WhatsApp siguen vacíos y no se muestran hasta que el propietario los entregue. Falta decidir a dónde llegan las respuestas a los correos automáticos (`MAIL_FROM`).
- QA PR A: la migración 016 ya está aplicada en Supabase y los Términos v2026-12-27 están activos.
- Migraciones: las 001 a 016 ya están aplicadas en Supabase. La 017 (QA PR B) se aplica **antes** de integrar el PR, porque Render publica al integrar. Es idempotente: `ciudad_atencion` con valor por defecto «Pasto», así que el código anterior sigue funcionando mientras se despliega.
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

## Estado real de producción (27 de diciembre de 2026)
- Supabase: migraciones 001 a 016 aplicadas y registradas; `db:migrate` no repite la 015.
- La 015 **no creó los planes anuales**: dependen de «Plan Básico» y «Plan Integral», que no existen en producción. Hoy solo existen «Plan Básico QA» ($90.000) y dos servicios de prueba (consulta veterinaria a domicilio, 45 min, $60.000; baño y peluquería a domicilio, 60 min, $45.000). El catálogo oficial está por crear (propuesta aparte).
- Render tiene desplegado el PR #20 con las variables de correo configuradas. Un correo real de recuperación llegó con el nombre y el «Responder a» correctos.
- La dirección visible del remitente es la del proveedor de correo (brevosend.com); usar la marca exige un dominio propio.
- Pendiente de probar por el propietario: inicio de sesión y aceptación de los Términos nuevos.

## QA PR B: solo Pasto, reservas con 2 horas y traslado (PR #22 abierto)
**Antes de integrar:** aplicar `apps/api/db/migrations/017_ciudad_atencion.sql` en Supabase. **Variables en Render** (todas opcionales; estos son los valores por defecto): `CIUDADES_COBERTURA=Pasto`, `CITA_ANTELACION_MIN=120`, `CITA_TRASLADO_MIN=30`.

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
