# Contrato de la API — PETCARE 360° (v1)

Base URL: `/api/v1`. Todo JSON. Autenticación: `Authorization: Bearer <jwt>`.

## Convenciones

- **Éxito:** recurso (objeto) o colección. Colecciones paginables:
  `{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 57 } }`.
- **Error:** `{ "error": { "code", "message", "details?: [] } }`.
- **JWT payload:** `{ "sub": <id_usuario>, "rol": "Cliente|Personal|Administrador" }`,
  expira en `JWT_EXPIRES` (p. ej. `1d`).
- Fechas en ISO-8601. Dinero como número en COP.

## Endpoints

**Contraseña nueva** (registro, restablecer, activar cuenta de profesional y cambiar): de 8 a 15 caracteres, con una letra y un número; si no, 400 `VALIDATION_ERROR` con el criterio que falla. El inicio de sesión y la «contraseña actual» aceptan hasta 72 para no dejar fuera cuentas anteriores (`src/utils/politicaContrasena.js`).

Todas las rutas cuelgan de `/api/v1` (verificadas contra el código: 100 rutas más `/health`). Un recorrido por módulo; los detalles de cada regla están en `features/`. Para la lista de errores, ver «Códigos de error» al final. Límites por IP: global 300 peticiones / 15 min; `auth` y `/perfil/contrasena` 10 / 15 min; `reenviar-activacion` 5 / 15 min; «Necesito ayuda» 10 / 15 min (`AYUDA_LIMITE_IP_MAX`).

### Auth — `/auth`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| POST | `/auth/register` | — | RF-01 | Crea USUARIO (rol Cliente) sin activar. Exige `autoriza_datos=true` y `declara_mayor_edad=true` (400 si falta). `tipo_documento`: `CC`, `CE` o `PAS`. 201 `{ usuario, requiere_activacion, correo_enviado, mensaje }`, sin token de sesión; envía correo de activación (`token_dev` fuera de producción). |
| POST | `/auth/login` | — | RF-02 | Credenciales → `{ usuario, token }`. Sin activar (clave correcta) → 403 `CUENTA_NO_ACTIVADA`. |
| GET | `/auth/me` | JWT | RF-02 | Perfil del usuario autenticado. |
| POST | `/auth/forgot-password` | — | RF-02 | `{ correo }` → 200 `{ mensaje }` siempre (no revela si existe). Emite token de un solo uso (30 min). Fuera de producción incluye `token_dev`. |
| POST | `/auth/reset-password` | — | RF-02 | `{ token, contrasena }` → 200 `{ mensaje }`. Token inexistente/usado/vencido → 422 `TOKEN_INVALIDO`. |

| POST | `/auth/activar` | — | RF-01 | `{ token, contrasena }` → 200 `{ mensaje, correo }` (el `correo` de la cuenta recién activada: la web lo usa para iniciar sesión con la contraseña que la persona acaba de escribir, QA P3‑1; **no** emite token ni cookie); inválido/usado/vencido o contraseña distinta a la del registro → 422 `TOKEN_INVALIDO` (sin `correo`) (con clave errada el enlace no se consume). En cuentas creadas por el administrador `contrasena` es la contraseña nueva (política incumplida → 400). |
| POST | `/auth/reenviar-activacion` | — | RF-01 | `{ correo }` → 200 `{ mensaje }` siempre. 5 / 15 min por IP. |
| POST | `/auth/google` | — | RF-02 | `{ credential }` → `{ usuario, token }` o `{ requiere_registro, perfil }`. 401 `GOOGLE_TOKEN_INVALIDO`, 409, 503 `GOOGLE_NO_CONFIGURADO`. |
| POST | `/auth/google/registro` | — | RF-01 | `{ credential, tipo_documento, numero_documento, nombres, apellidos, telefono, direccion, ciudad, autoriza_datos, acepta_terminos, declara_mayor_edad }` → 201 `{ usuario, token }`. |
| PATCH | `/auth/me` | JWT | RF-02 | Edita `nombres`, `apellidos`, `telefono`, `direccion`, `ciudad` (spec 07 §5). El celular solo se valida si cambia (ver «Formato de celular y documento» en `features/01-auth.md`). |

`register`, `login`, `forgot-password`, `reset-password`, `activar` y `google*` tienen límite estricto
(10 peticiones / 15 min por IP). Spec: `features/01-auth.md`.

### Perfil — `/perfil` (JWT, cualquier rol, solo el propio) · `features/08-perfil.md`
| Método | Ruta | Descripción |
|-------|------|-------------|
| GET | `/perfil` | `{ usa_google, preferencias, ficha }` (`ficha` solo Personal). |
| GET | `/perfil/foto` | `{ foto: "data:image/…;base64,…" \| null }`. |
| POST | `/perfil/foto` | `{ imagen }` (base64, JPEG/WebP, ≤60 KB) → `{ foto }`. |
| DELETE | `/perfil/foto` | 204. |
| PATCH | `/perfil/preferencias` | Las del rol; ajena → 403. |
| POST | `/perfil/contrasena` | `{ actual, nueva }` → 200 `{ token }` (token nuevo; los anteriores quedan revocados); actual errónea → 422 `CONTRASENA_INCORRECTA`. Límite estricto. |
| GET | `/perfil/mis-datos` | Copia JSON de los datos propios. |

### Mascotas — `/mascotas`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| POST | `/mascotas` | Cliente | RF-03 | Registra mascota del usuario autenticado. |
| GET | `/mascotas` | Cliente | RF-03 | Lista las mascotas del usuario. |
| GET | `/mascotas/:id` | Cliente(dueño) | RF-03 | Detalle de una mascota propia. |
| PATCH | `/mascotas/:id` | Cliente(dueño) | RF-03 | Actualiza datos de la mascota. Los límites de abajo solo se aplican a los campos enviados. |
| DELETE | `/mascotas/:id` | Cliente(dueño) | RF-03 | Baja lógica (estado=Inactiva). |
| GET | `/mascotas/buscar?q=` | Administrador | QA P2‑4 | Busca mascotas **activas** de clientes con cuenta activa por nombre de la mascota, del propietario o correo (`q` 2‑60; los comodines `%` y `_` se tratan como texto). Máx. 20; devuelve solo `id_mascota, nombre, especie, raza, propietario, ciudad`. Es para «Nueva cita» del administrador. |
| GET | `/mascotas/vacunas-pendientes` | Cliente | QA P2‑8 | Vacunas **vencidas** de las mascotas `Activa` del cliente: `[{ id_mascota, mascota, vacuna, aplicada, proxima }]` (la última aplicación de cada vacuna, con el mismo cálculo del historial; solo `Vencida`, no «Por vencer»). Solo lo propio; Personal/Admin → 403. |
| GET | `/mascotas/:id/historial` | Cliente(dueño)/Personal(con cita confirmada, hasta 30 días después)/Admin | RF-08 | Historial de salud: `alcance`, `tratamientos`, `pesos`, `vacunas`, `vacunas_sin_fecha` (ver abajo). Sin acceso o inexistente → 404. Con `alcance: "cuidados"` (personal que no es veterinario) las listas viajan vacías. |
| GET | `/mascotas/:id/salud` | Igual que el historial | H1 | `{ alcance, condiciones, medicamentos, vacunas }` vigentes, cada una con `origen`, `registrada_por`, `puede_editar` y `version`; las vacunas, además, `verificada_por`, `verificada_en` y `puede_verificar`. |
| POST | `/mascotas/:id/vacunas` · `/medicamentos` · `/condiciones` | Cliente(dueño)/Veterinario(con cita) | H1 | Agrega un dato anterior a PetCare → 201. Repetido → 409 `YA_REGISTRADO`; tope → 422 `LIMITE_REGISTROS`; mascota de baja → 422 `MASCOTA_INACTIVA`. |
| PATCH | `/mascotas/:id/{vacunas\|medicamentos\|condiciones}/:idRegistro` | Quien lo registró | H1 | Corrige; exige `version`. Cambió antes → 409 `REGISTRO_CAMBIO`; ya verificado → 409 `REGISTRO_VERIFICADO`. |
| DELETE | `/mascotas/:id/{vacunas\|medicamentos\|condiciones}/:idRegistro` | Quien lo registró | H1 | Retiro lógico → 204. Ya verificado → 409 `REGISTRO_VERIFICADO`. |
| POST | `/mascotas/:id/vacunas/:idRegistro/verificar` | Veterinario(con cita) | H1 | `{ version }`. Solo las informadas por el cliente; si no → 422 `NO_REQUIERE_VERIFICACION`. |

Reglas completas: `features/12-historial-medico.md`.

**Límites de la ficha** (`POST` y `PATCH`; si no, 400 `VALIDATION_ERROR` con `details`): `peso_kg` entre 0,01 y 200 (el mismo máximo de la visita);
`fecha_nacimiento` ni futura ni de hace más de 40 años (día de America/Bogota). Un dato guardado antes fuera de estos límites se sigue
leyendo y se corrige con `PATCH`.

**`GET /mascotas/:id/historial`** →
```json
{
  "tratamientos": [{ "id_tratamiento", "id_cita", "fecha": "YYYY-MM-DD", "servicio", "categoria",
                     "profesional", "tipo_tratamiento", "descripcion", "medicamentos", "dosis",
                     "recomendaciones", "proximo_control": "YYYY-MM-DD|null", "peso_kg": 12.5 }],
  "pesos":   [{ "fecha": "YYYY-MM-DD", "peso_kg": 12.5 }],
  "vacunas": [{ "id_tratamiento", "nombre", "aplicada": "YYYY-MM-DD", "proxima": "YYYY-MM-DD|null",
                "estado": "Vencida|Por vencer|Al día|Sin refuerzo" }]
}
```
`tratamientos` va del más reciente al más antiguo (`fecha` = fecha de la cita); `pesos`,
ascendente (solo tratamientos con `peso_kg`, entregado como número). Es vacuna el
tratamiento cuyo `tipo_tratamiento` o servicio contiene "vacun" (sin distinguir
mayúsculas); `nombre` = `tipo_tratamiento` si lo contiene, si no `medicamentos`. Se
conserva solo la última aplicación por nombre. `estado` respecto a hoy (America/Bogota):
sin `proximo_control` → `Sin refuerzo`; anterior a hoy → `Vencida`; entre hoy y hoy+30
días → `Por vencer`; después → `Al día`. Orden: Vencida, Por vencer, Al día, Sin refuerzo.

### Catálogo — `/planes`, `/servicios`, `/catalogo/publico`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| GET | `/catalogo/publico` | Pública | RF-04 | Servicios y planes **activos** para la portada, sin datos personales: `{servicios:[{id_servicio,nombre,categoria,descripcion,duracion_min,precio_base,requiere_veterinario}], planes:[{id_plan,nombre,descripcion,precio,vigencia_dias,servicios:[{id_servicio,nombre,cantidad_incluida}]}], actualizado_en}`. Precios en pesos COP enteros. Sujeta al rate limit global. `Cache-Control: public, max-age=300`. |
| GET | `/planes` | JWT | RF-04 | Lista planes activos (incluye servicios del plan y `periodos_anuales`: cuántas veces cabe el plan en 365 días, `floor(365 ÷ vigencia_dias)`; `0` si no tiene versión anual: menos de 2 periodos, o ya es un anual). Admin con `?todos=true`: también inactivos. |
| GET | `/planes/:id` | JWT | RF-04 | Detalle de un plan con sus servicios. |
| POST | `/planes` | Administrador | RF-10 | Crea un plan. Por defecto `periodo: "Periodo"` (con `vigencia_dias` y `servicios`). Con `periodo: "Anual"` se envía `id_plan_base` y **no** `servicios` ni otra vigencia: la API fija 365 días y copia los servicios del base × `floor(365 ÷ vigencia_dias del base)`. `422 PLAN_BASE_INVALIDO` (base inexistente, inactiva, anual, sin servicios, de más de 182 días o que pase de 1000 unidades por servicio); `409 PLAN_ANUAL_DUPLICADO` si el base ya tiene un anual activo. |
| PATCH | `/planes/:id` | Administrador | RF-10 | Edita/activa/desactiva un plan. Los `servicios` solo se reescriben si **de verdad cambian** (reenviar la misma lista es inocuo). Si el plan **ya tiene compras** (suscripción pagada o en proceso de pago), cambiar servicios o cantidades responde `409 PLAN_CON_COMPRAS` y no cambia nada; la comprobación y el cambio van en una transacción con la fila del plan bloqueada (`FOR UPDATE`). Nombre, descripción, precio, estado y vigencia siguen editables. En un plan anual la vigencia es siempre 365 (`422 PLAN_ANUAL_VIGENCIA_FIJA` si se envía otra); reactivar un anual con otro activo del mismo base responde `409 PLAN_ANUAL_DUPLICADO`. |
| GET | `/servicios` | JWT | RF-04 | Lista servicios activos. Admin con `?todos=true`: también inactivos. Cada servicio trae `cargo_requerido` (`"Médico veterinario"` si `requiere_veterinario`, `"Estilista"` si la categoría es Estética, `null` si lo atiende cualquiera; el mismo criterio con que se asigna al profesional, QA P3‑7); `GET /catalogo/publico` **no** lo trae (su contrato es cerrado). |
| POST | `/servicios` | Administrador | RF-10 | Crea un servicio. |
| PATCH | `/servicios/:id` | Administrador | RF-10 | Edita un servicio. |

### Suscripciones — `/suscripciones`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| GET | `/suscripciones` | Cliente | RF-05 | Suscripciones de las mascotas del usuario (incluye `Pendiente` mientras se confirma el pago) con `estado_efectivo` (solo las pagadas en el modo de pago activo; `Vigente\|Agotado\|Vencido\|Pendiente\|Cancelada`), `usos_por_servicio` y `vigencia_restante_dias`. |

### Configuración — `/configuracion` (público, sin sesión)
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/configuracion` | `{ ciudades: string[], cita_antelacion_min: number, cita_traslado_min: number, festivos: { fecha: "YYYY-MM-DD", nombre: string }[] }` (`CIUDADES_COBERTURA`, `CITA_ANTELACION_MIN`, `CITA_TRASLADO_MIN`; `festivos` son los de Colombia del año en curso y el siguiente, los mismos con los que se rechaza agendar). La web los muestra y nunca los repite como números fijos. `Cache-Control: public, max-age=300`. |
| GET | `/health` | Salud del servicio (público, **siempre 200**): `{ status: "ok", service, migraciones_pendientes }`. `migraciones_pendientes` es solo la CANTIDAD de migraciones sin registrar en `schema_migrations` (`0` = al día; `null` = no comprobada o ilegible); los nombres van al registro del servidor, nunca aquí. Lee un valor en memoria: no consulta la base en cada llamada. |

### Pagos — `/pagos`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| POST | `/pagos/checkout-cita` | Cliente(dueño) | RF-06, RF-11 | Compra individual: crea la cita `Pendiente de pago` (retiene el horario) + PAGO `Pendiente` por `servicio.precio_base` y devuelve `{ pago, cita, checkout }`. Mismas validaciones de horario que `POST /citas`, incluidas **la cobertura** (`ciudad_atencion`, 422 `CIUDAD_SIN_COBERTURA`) **y la anticipación mínima** (422 `ANTICIPACION_INSUFICIENTE`), ambas **antes de cobrar** (no se crea cita ni pago) (+ 409 `DEMASIADAS_RESERVAS_PENDIENTES`). **Reintento:** si el cliente ya tiene SU reserva pendiente y vigente de ese mismo horario (mascota, servicio, profesional, fecha y hora), se le devuelve esa misma reserva (`cita: null`) aunque ya falten menos de la anticipación mínima; una reserva nueva, ajena, vencida o de una hora que ya empezó se rechaza como siempre. Al aprobarse → cita `Programada`; rechazado/vencido → `Cancelada`. |
| POST | `/pagos/checkout` | Cliente(dueño) | RF-05, RF-11 | Crea SUSCRIPCION y PAGO `Pendiente` (referencia única, atómico) y devuelve `{ pago, checkout }`. Solo valida la **ciudad del PERFIL** del cliente (sin cobertura → 422 `CIUDAD_SIN_COBERTURA` y no se crea nada); un plan no tiene horario, así que no aplica la anticipación. Doble envío: reutiliza el pago pendiente vigente. 409 `PLAN_YA_ACTIVO` si la mascota ya tiene ese plan activo o un pago suyo en curso; un plan distinto es un cambio de plan (al aprobarse cierra el anterior). |
| GET | `/pagos` | Cliente | RF-11 | Historial de pagos/recibos propios. Cada pago de una cita trae `profesional` (nombre completo, o `null`) y `estado_cita`: el comprobante dice «programada» o «confirmada» según el estado real (QA P2‑1). Todo pago trae `id_transaccion` (la de la pasarela, `null` si aún no hay) y `reanudable`. |
| GET | `/pagos/:referencia[?id=<tx>]` | Cliente(dueño) | RF-11 | Estado del pago. Con `id` (retorno de Wompi) se contrasta con la API de Wompi. `reanudable: true` = pago `Pendiente`, vigente (`expira_en` futuro), **sin** `id_transaccion` y de la pasarela activa: la web ofrece «Continuar al pago» solo en ese caso; con transacción asociada (p. ej. PSE esperando al banco) muestra «Estamos confirmando tu pago». |
| POST | `/pagos/:referencia/checkout` | Cliente(dueño) | RF-11 | **Retoma el pago de una compra sin terminar** (cita o plan): vuelve a dar `{ pago, checkout }` del MISMO pago (misma referencia, misma hora límite); no crea otro pago, otra cita ni otra suscripción. Idempotente. 404 si el pago no es suyo o no existe; 409 `PAGO_EN_PROCESO` si ya hay una transacción en curso (no se ofrece pagar de nuevo); 422 `PAGO_NO_PENDIENTE` si venció (el mensaje lo dice), ya se aprobó, se rechazó o se devolvió, o es de otra pasarela que la activa. |
| POST | `/pagos/:referencia/simular` | Cliente(dueño) | — | Solo con `PAGOS_PROVEEDOR=simulada` fuera de producción; en otro caso 404. |
| POST | `/pagos/webhook/wompi` | Público (checksum) | RF-11 | Eventos `transaction.updated`. 200 si válido; 401 con firma inválida. |

### Citas — `/citas`
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| GET | `/citas/disponibilidad` | Cliente/Admin | RF-06 | `?id_servicio&fecha[&excluir_cita]` (la cita excluida no ocupa horario; sirve para reprogramar) → horarios 08:00–18:00 (paso 30 min) con profesional asignado (spec 07 §1). No ofrece horarios con menos de `CITA_ANTELACION_MIN` de anticipación (al Administrador sí) ni los que dejarían a un profesional con menos de `CITA_TRASLADO_MIN` minutos entre dos visitas. Incluye `motivo_sin_horarios` (null, `Festivo: <nombre>` o sin profesionales); en festivos de Colombia no hay horarios y `POST /citas` y reprogramar responden 422 `DIA_SIN_ATENCION`. |
| POST | `/citas` | Cliente(dueño)/Admin | RF-06 | Programa una cita `Programada`. Cuerpo: `ciudad_atencion?` (la ciudad de la visita; sin ella se usa la del perfil) → 422 `CIUDAD_SIN_COBERTURA` si no está en la cobertura (también el Administrador) y 422 `ANTICIPACION_INSUFICIENTE` si faltan menos de `CITA_ANTELACION_MIN` minutos (**solo el Administrador se la salta**); el traslado entre visitas del mismo profesional (`CITA_TRASLADO_MIN`) lo respeta todo el mundo (422 `CITA_SOLAPADA`). Cliente: **requiere `id_suscripcion`** (consume 1 uso; 422 `PLAN_VENCIDO`/`PLAN_SIN_USOS`/`SERVICIO_FUERA_DEL_PLAN`/`PLAN_FUERA_DE_VIGENCIA`/`SUSCRIPCION_INVALIDA`); sin plan → 409 `PAGO_REQUERIDO`. Admin: para cualquier cliente, sin cobro. Valida solapamiento del personal y `requiere_veterinario`. |
| GET | `/citas` | según rol | RF-07 | Cliente: sus citas. Personal: su agenda (se ignora `id_personal` ajeno). Admin: todas. Filtros `?estado&fecha&id_personal&id_mascota`. Incluye `mascota`, `especie`, `servicio`, `personal`, `en_camino_desde`, `llegada_estimada`. |
| GET | `/citas/:id` | dueño/personal asignado/admin | RF-07 | Detalle con `mascota`, `servicio`, `personal`, tratamiento y calificación, `en_camino_desde` y `llegada_estimada` (ISO-8601 o `null`); Personal/Admin reciben además `cliente` (contacto). Cita ajena → 404. |

### Personal — `/personal` (Administrador)
| Método | Ruta | Auth | RF | Descripción |
|-------|------|------|----|-------------|
| GET | `/personal` | Administrador | RF-05* | Lista fichas con `tiene_cuenta`. |
| POST | `/personal` | Administrador | RF-05* | Crea ficha y, con `cuenta {direccion, ciudad, autoriza_datos}` (sin contraseña), su usuario rol Personal pendiente de activación y envía la invitación → `{…ficha, correo_enviado, token_dev?}`. |
| POST | `/personal/:id/reenviar-activacion` | Administrador | RF-05* | Reenvía la invitación (cuenta pendiente). |
| POST | `/personal/:id/restablecer-contrasena` | Administrador | RF-05* | Envía el enlace de restablecimiento (cuenta activa). |
| GET | `/personal/calificaciones` | Administrador | RF-12 | Solo lectura: `{ total, promedio, profesionales[{ id_personal, profesional, cargo, total, promedio }], calificaciones[…últimas 200: id_calificacion, id_cita, puntaje, comentario, fecha, profesional, servicio, mascota, cliente] }`. |
| PATCH | `/personal/:id` | Administrador | RF-05* | Edita contacto, cargo, tarjeta, estado (sincroniza la cuenta) y `porcentaje_pago` (0–100, 2 decimales; `null` = sin definir). Al definirlo se completan solo sus visitas sin monto. El porcentaje solo lo ve el administrador. |

\* Numeración del documento maestro (RF-05 = personal responsable). Spec: `features/07-soporte-frontend.md`.
| PATCH | `/citas/:id/estado` | personal asignado/admin/dueño | RF-07 | `{ estado, nota?, motivo? }`. Cambia estado según transiciones válidas para el rol. `nota` (1‑500) es obligatoria al marcar «No atendida» y al cancelar como Personal/Administrador (el cliente la ve como motivo de la cancelación); `motivo` ∈ `Cliente ausente` (por defecto) · `Profesional no asistió` (solo Administrador). Ver «Inasistencia y cancelación». Con una fórmula vigente, pasar a `Cancelada` o `No atendida` → 409 `FORMULA_VIGENTE` (para todos los roles): primero se anula. |
| GET | `/citas/historial?page=&limit=` | Personal | QA P3‑9 | Historial del **propio** profesional (su `id_personal` sale de la sesión): `{ resumen: { realizadas, calificacion: { promedio, cantidad } }, data: [{ id_cita, fecha, hora_inicio, estado, motivo, servicio, mascota, calificacion: { puntaje, comentario } \| null }], meta: { page, limit, total } }`. Solo citas `Realizada` y `No atendida`, de la más reciente a la más antigua (`page` ≥ 1, `limit` 1‑50, por defecto 20; otro valor → 400). **No incluye datos del cliente** (ni nombre ni contacto). Cliente/Admin → 403. |
| GET | `/citas/politicas` | autenticado | QA §6.2/6.3 | `{ cancelar_antelacion_min, no_atendida_espera_min, politica_no_atendida_activa }`: la web muestra estos valores, no los calcula. |
| GET | `/citas?desde=&hasta=` | según rol | QA P1‑2 | Filtro de rango de fechas (`YYYY-MM-DD`, inclusive) además de `fecha` y `estado`. |
| PATCH | `/citas/:id/no-atendida` | Administrador | QA §6.2 | `{ motivo?: 'Profesional no asistió'\|'Cliente ausente', excepcion?: true, razon }` (razón 3‑255, al menos motivo o excepción). Corrige el motivo o autoriza una excepción (devuelve el uso/pago una sola vez; `422 YA_DEVUELTA` si ya se devolvió). Queda registrado quién, cuándo y por qué. |
| PATCH | `/citas/:id/extender-plan` | Administrador | QA §6.2 | `{ fecha_fin, razon }`: amplía la vigencia del plan cuya cita devolvió un uso cuando ya había vencido (se registra). |
| PATCH | `/citas/:id/reprogramar` | dueño/Admin | RF-07 | `{ fecha, hora }`. Cita Programada/Confirmada con ≥ 2 h de antelación (`CITA_REPROGRAMAR_ANTELACION_MIN`); Confirmada → Programada. Errores 422: `CITA_NO_REPROGRAMABLE`, `REPROGRAMACION_TARDIA`, `FECHA_INVALIDA`, `ANTICIPACION_INSUFICIENTE` (el NUEVO horario; el Administrador se la salta), `HORARIO_SIN_CAMBIOS`, `HORARIO_FUERA_DE_JORNADA`, `HORARIO_NO_DISPONIBLE`. Con una fórmula vigente: 409 `FORMULA_VIGENTE` (cliente y administración). Cliente ajeno → 404; Personal → 403. Devuelve la cita. |
| POST | `/citas/:id/en-camino` | Personal(asignado) | RF-07 | `{ minutos: 5..120 }` (entero). Fija `en_camino_desde = ahora`, `llegada_estimada = ahora + minutos`; repetirlo actualiza la estimación. Cita Confirmada y de hoy (America/Bogota). Devuelve la cita con la forma de `GET /citas/:id`. Cliente/Admin → 403; cita de otro profesional → 404. |
| POST | `/citas/:id/no-puedo` | Personal(asignado) | QA P2‑3 | `{ motivo }` (5‑500). El profesional avisa que **no podrá** atender: guarda `no_puede_motivo` y `no_puede_en`, avisa por correo a `ADMIN_AVISOS_CORREO` (si está configurado) y **no cambia el estado ni avisa al cliente**. Solo Programada/Confirmada (422 `ESTADO_INVALIDO`) y **antes de la hora de inicio** (con la visita ya empezada: 422 `CITA_YA_INICIADA`); repetirlo → 409 `YA_AVISADO` (atómico: dos clics a la vez dan 200 y 409). **Un correo por aviso:** su «ocurrencia» es el instante `no_puede_en`, así que un aviso nuevo de la misma cita (tras reasignarla, reprogramarla o confirmarla, que retiran el anterior) sí le llega a la administración y el doble clic no lo duplica. Cliente/Admin → 403; cita de otro profesional → 404. Confirmar, reprogramar o cambiar de profesional la visita retira el aviso (era de ese horario). Devuelve la cita como `GET /citas/:id`. |
| POST | `/citas/:id/retirar-aviso` | Personal(asignado), Administrador | Pulido QA | Sin cuerpo. **Retira el aviso «no puedo atenderla»** («Sí puedo atenderla» del profesional, «Retirar aviso» de la administración): limpia `no_puede_motivo` y `no_puede_en` **sin cambiar el estado, sin cambiar de profesional y sin enviar ningún correo** (el cliente nunca supo del aviso). Es el único camino para una visita **Confirmada** (confirmar solo existe en Programada). Solo con un aviso activo (si no, 409 `SIN_AVISO`; atómico: dos clics a la vez dan 200 y 409), la visita Programada/Confirmada (422 `ESTADO_INVALIDO`) y **antes de la hora de inicio** (422 `CITA_YA_INICIADA`). Un aviso posterior es otro aviso y vuelve a llegar a la administración. Cliente → 403; sin sesión → 401; cita de otro profesional o inexistente → 404. Devuelve la cita como `GET /citas/:id`. |
| GET | `/citas/:id/profesionales` | Administrador | QA P2‑4 | Profesionales que pueden tomar la visita: asignables (ficha Disponible y, si tienen cuenta, activada), del cargo que exige el servicio y libres a esa hora (traslado incluido). Cita cerrada → 422 `CITA_NO_REASIGNABLE`; visita ya empezada → 422 `CITA_YA_INICIADA`. |
| PATCH | `/citas/:id/profesional` | Administrador | QA P2‑4 | `{ id_personal }`. Cambia al profesional de una cita Programada/Confirmada en la misma fecha y hora; la cita vuelve a `Programada` (el nuevo debe confirmarla) y se borran `en_camino` y el aviso «no puedo». Transacción con el día bloqueado y `FOR UPDATE`. 422: `CITA_NO_REASIGNABLE`, `CITA_YA_INICIADA` (la hora de inicio ya llegó o pasó), `PROFESIONAL_SIN_CAMBIOS`, `PROFESIONAL_NO_DISPONIBLE`, `CITA_MODIFICADA` (cambió mientras tanto). Con una fórmula vigente: 409 `FORMULA_VIGENTE`. Avisa al cliente (aunque tenga apagados los recordatorios: cambia quién llega a su casa), al nuevo profesional y al anterior. |
| POST | `/citas/:id/tratamiento` | Personal(asignado)/Admin | RF-08 | Registra TRATAMIENTO; requiere cita Realizada. `peso_kg` opcional (>0, ≤200, 2 decimales): en la misma transacción actualiza `mascota.peso_kg`. `proximo_control` opcional, **posterior a la fecha de la cita** (si no, 400 `VALIDATION_ERROR` en `proximo_control`). |
| POST | `/citas/:id/calificacion` | Cliente(dueño) | RF-12 | Califica (1..5) una cita Realizada; única por cita. |

### Consentimientos — `/consentimientos` (JWT, solo los propios) · `features/09-legal-consentimientos.md`
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/consentimientos` | `{ consentimientos[{ tipo, version_vigente, aceptado, version_aceptada, fecha, vigente }], pendientes[] }` para `terminos`, `datos_personales` y `datos_mascota`. `pendientes` son los obligatorios (`terminos`, `datos_personales`) sin aceptar en su **versión vigente**: la web los vuelve a pedir en el siguiente ingreso. |
| POST | `/consentimientos` | `{ tipos[] (1–3 de los anteriores), origen? ('reaceptacion'\|'mascota'\|'perfil') }` → **201** con el mismo estado. Siempre agrega una fila (queda la constancia de cada aceptación). |
| DELETE | `/consentimientos/:tipo` | Retira la autorización. **Solo `datos_mascota`** (400 con cualquier otro tipo). Devuelve el estado. Sin ella no se pueden registrar mascotas: 403 `CONSENTIMIENTO_REQUERIDO`. |

### Interno — `/internal/recordatorios` (planificador, no es API pública)
`POST /internal/recordatorios` con el secreto `CRON_SECRET` en `X-Cron-Secret` o `Authorization: Bearer`. Sin `CRON_SECRET` configurado responde **404** (apagado); con secreto inválido, 401 `NO_AUTENTICADO`. Envía los recordatorios de visita (24 h y 2 h), los de vacunas, libera reservas vencidas y corre el mantenimiento de «Necesito ayuda». Cuerpo opcional: `limite`, `simulacro_ayuda` (true = no modifica nada en «ayuda»). Respuesta: `{ ahora, cita24h, cita2h, salud, reservasLiberadas, devoluciones, ayuda }`. `reservasLiberadas`, `devoluciones` y `ayuda` son `null` si esa parte falló (los recordatorios salen igual y la respuesta sigue siendo 200; el workflow termina en rojo). `devoluciones` = `{ revisadas, cerradas, vencidas, sin_respuesta, errores }`: la **conciliación de anulaciones** (ver Devoluciones); si Wompi no responde, los recordatorios ya salieron y el campo queda en `null` o con `sin_respuesta`. La llama GitHub Actions (`.github/workflows/recordatorios.yml`) cada 30 minutos entre las 07:00 y las 20:59 de Bogotá; el cron de GitHub no es exacto.

### Fórmula veterinaria — `features/14-formula-medica.md` (H2)
| Método | Ruta | Quién | Qué hace |
|---|---|---|---|
| GET/POST/DELETE | `/formulas/mi-firma` | Médico veterinario | Su firma `{ imagen }` (PNG o JPEG en base64, ≤ 200 KB; cuerpo propio de 300 KB). Se guarda sin datos ocultos. |
| GET | `/citas/:id/atencion` | Veterinario asignado | Lo que ve antes de empezar: alergias, qué toma, vacunas por verificar, peso, firma, fórmula vigente, fórmulas suyas anteriores y `puede_formular`. `peso_kg` es el de la ficha y `peso_visita_kg` el registrado en esta visita (o `null`). |
| POST | `/citas/:id/formula/vista-previa` | Veterinario asignado | Valida todo y devuelve un PDF «BORRADOR». No guarda nada ni usa número. |
| POST | `/citas/:id/formula` | Veterinario asignado | Emite. Si `peso_kg` difiere del registrado en la visita (o no había), queda en la visita y en la ficha. `{ clave (UUID), alergias_revisadas: true, sin_control_especial: true, peso_kg \| motivo_sin_peso, medicamentos[1–20], … }`. Repetir el mismo envío → 200 con la misma; la `clave` ya usada con otro contenido o anulada → 409 `ENVIO_YA_USADO`; con una vigente → 409 `FORMULA_VIGENTE`. Solo visita **Confirmada** desde su día, o **Realizada** hasta 30 días después → 422 `FORMULA_NO_DISPONIBLE`. Sin firma → 422 `FIRMA_REQUERIDA`; sin tarjeta → 422 `TARJETA_REQUERIDA`. |
| GET | `/formulas/:id`, `/formulas/:id/pdf` | Dueño · quien la emitió · veterinario con cita vigente de la mascota | Detalle y PDF (`no-store`); cada consulta y descarga queda registrada. La administración ve solo el resumen (PDF → 403). Otro → 404. |
| GET | `/mascotas/:id/formulas` | Los mismos | Lista: número, fecha, estado, profesional, `puede_descargar`, `puede_anular`. |
| POST | `/formulas/:id/anular` | Quien la emitió; Administrador solo si esa persona está desactivada | `{ motivo }` (3–300). El PDF original no cambia; la descarga muestra «ANULADA». Ya anulada → 409 `FORMULA_ANULADA`. |

`POST /citas/:id/tratamiento` admite además `motivo`, `temperatura_c` (30–45), `hallazgos`, `diagnostico` y `examenes[{ nombre, nota? }]`: esos cinco solo los registra el médico veterinario asignado (estilista o administración → 403 `SIN_PERMISO`). `GET /mascotas/:id/salud` suma `examenes` (pendientes) y, en los medicamentos que vienen de una fórmula, `formula` y `etapas`.

## Transiciones de estado de CITA

```
Programada → Confirmada → Realizada → (Calificación opcional)
Programada → Cancelada
Confirmada → Cancelada | No atendida
```

Cliente dueño: solo `→ Cancelada` (desde Programada o Confirmada). Personal asignado y
Administrador: el resto. Transiciones no listadas devuelven 422 `ESTADO_INVALIDO`.
`→ Realizada` se permite desde la **hora de inicio** de la visita (zona America/Bogota); antes devuelve
422 `VISITA_NO_INICIADA`. Con `POLITICA_NO_ATENDIDA_ACTIVA=false` (interruptor de emergencia; por defecto está activa) rige la regla anterior (desde el día de la cita:
422 `FECHA_NO_ALCANZADA`).

### Inasistencia y cancelación (QA PR A, migración 016)
- **No atendida por el profesional**: solo desde `Confirmada`, desde inicio + `CITA_NO_ATENDIDA_ESPERA_MIN` (15) minutos
  (`422 NO_ATENDIDA_PRONTO`), con nota (`422 NOTA_REQUERIDA`); el motivo es siempre «Cliente ausente». El **Administrador**
  puede saltarse la espera (con nota) y registrar «Profesional no asistió» desde Programada o Confirmada.
- **Cliente ausente** consume el uso del plan y no devuelve el pago; **Profesional no asistió** devuelve el uso o crea la
  devolución (forzada). Las visitas anteriores a la política (motivo nulo) conservan la devolución del uso.
- **Cancelar**: el Cliente hasta `CITA_CANCELAR_ANTELACION_MIN` (120) minutos antes (a las 9:00 sí, a las 9:01 no, para una
  visita a las 11:00): `422 CANCELACION_TARDIA`; ya iniciada: `422 CITA_YA_INICIADA`. Personal y Administrador deben dejar
  nota (`422 MOTIVO_REQUERIDO`); el Personal tampoco puede cancelar una visita ya iniciada (`CITA_YA_INICIADA`).
- `GET /citas/:id` añade `cancelable_hasta`, `reprogramable_hasta` (ISO ‑05:00; nulos con la cita cerrada), `realizable_desde`,
  `no_atendida_desde` (no para el Cliente), `motivo_no_atendida`, `motivo_cancelacion`, `plan.uso` (`incluido|descontado|devuelto`).
  A todos los roles, `plan.otro_modo: true` cuando el plan de la cita se pagó en el otro modo de pago (prueba o real): esa cita
  no se puede reprogramar (422 `SUSCRIPCION_INVALIDA`). En cualquier otro caso el campo no se envía.
  Al Cliente nunca se le envían la nota interna, la excepción ni los motivos internos de la devolución (solo estado, método,
  monto y fechas). Al equipo (no Cliente) se le añaden condiciones médicas, sexo, fecha de nacimiento y esterilización de la
  mascota, siempre (aunque el cliente retire la autorización de datos de la mascota).
- Validación: los errores 400 traen `details: [{ campo, etiqueta, mensaje }]` en español.
Al pasar a `Realizada`, `No atendida` o `Cancelada` se limpian `en_camino_desde` y
`llegada_estimada` (el aviso "en camino" solo vive mientras la cita está Confirmada).
Permisos del rol Personal: `features/06-personal.md`.

## Códigos de error

| Código | HTTP | Cuándo |
|--------|------|--------|
| `VALIDATION_ERROR` | 400 | Cuerpo/params/query no cumplen el esquema zod (incluye campos desconocidos). |
| `NO_AUTENTICADO` | 401 | Sin token, token inválido/expirado o credenciales incorrectas. |
| `SIN_PERMISO` | 403 | Rol sin permiso para la acción. |
| `HTTPS_REQUERIDO` | 403 | Petición sin HTTPS en producción. |
| `CORS_BLOQUEADO` | 403 | Origen fuera de la lista blanca `CORS_ORIGIN`. |
| `NO_ENCONTRADO` | 404 | Recurso inexistente o ajeno (no se revela que existe). |
| `CONFLICTO` | 409 | Unicidad violada (p. ej. correo o documento duplicado). |
| `CONSENTIMIENTO_REQUERIDO` | 422 / 403 | **422:** registro (o alta de profesional) sin aceptar lo obligatorio. **403:** registrar una mascota sin la autorización de datos de la mascota (`details[{ campo, mensaje }]`). |
| `TOKEN_INVALIDO` | 422 | Token de recuperación o activación inexistente, usado o vencido. |
| `CUENTA_NO_ACTIVADA` | 403 | Login correcto en una cuenta sin activar. |
| `SESION_REVOCADA` | 401 | Token de una versión anterior (cambio/restablecimiento de contraseña, desactivación) o usuario inactivo. |
| `GOOGLE_TOKEN_INVALIDO` | 401 | ID token de Google no válido. |
| `GOOGLE_NO_CONFIGURADO` | 503 | Falta `GOOGLE_CLIENT_ID`. |
| `CORREO_NO_CONFIGURADO` | 503 | Producción sin SMTP/`APP_URL`. |
| `ESTADO_INVALIDO` | 422 | Transición de cita no permitida o acción sobre cita en estado incorrecto (p. ej. "en camino" sin estar Confirmada). |
| `FECHA_NO_ALCANZADA` | 422 | (Política apagada) Se intentó marcar Realizada una cita cuya fecha aún no llega. |
| `VISITA_NO_INICIADA` | 422 | Se intentó marcar Realizada antes de la hora de inicio. |
| `NO_ATENDIDA_PRONTO` | 422 | «No atendida» antes de inicio + espera (o antes del inicio para el administrador). |
| `NOTA_REQUERIDA` / `MOTIVO_REQUERIDO` | 422 | Falta la nota de «No atendida» / el motivo de una cancelación del equipo. |
| `CANCELACION_TARDIA` | 422 | El Cliente cancela con menos de `CITA_CANCELAR_ANTELACION_MIN` minutos de antelación. |
| `YA_DEVUELTA` | 422 | La excepción/corrección de «No atendida» ya devolvió el uso o el pago. |
| `FECHA_NO_ES_HOY` | 422 | Se avisó "en camino" para una cita que no es de hoy (America/Bogota). |
| `CITA_SOLAPADA` | 422 | El personal ya tiene una cita en ese horario. |
| `REQUIERE_VETERINARIO` | 422 | Servicio que exige médico veterinario asignado a otro cargo. |
| `REQUIERE_ESTILISTA` | 422 | Servicio de categoría Estética asignado a quien no es estilista. |
| `SERVICIO_INACTIVO` | 422 | Se agenda un servicio inactivo. |
| `FECHA_INVALIDA` | 422 | Fecha/hora anterior al momento actual (zona America/Bogota). |
| `ANTICIPACION_INSUFICIENTE` | 422 | Faltan menos de `CITA_ANTELACION_MIN` minutos para el inicio (reservar o reprogramar; el Administrador no tiene este límite). |
| `CIUDAD_SIN_COBERTURA` | 422 | La ciudad de la visita (o, al comprar un plan, la del perfil) no está en `CIUDADES_COBERTURA`: «Por ahora solo atendemos en Pasto». |
| `PERSONAL_NO_DISPONIBLE` | 422 | Se agenda con un profesional Inactivo. |
| `PLAN_INACTIVO` | 422 | Se contrata un plan inactivo. |
| `PLAN_YA_ACTIVO` | 409 | La mascota ya tiene ese plan activo (o un pago de él en curso). |
| `SUSCRIPCION_INVALIDA` | 422 | Suscripción ajena a la mascota, no activa o **pagada en otro modo de pago** (de prueba o real): al agendar, reprogramar y ampliar vigencia. |
| `YA_CALIFICADA` | 422 | La cita ya tiene calificación. |
| `REGLA_VIOLADA` | 422 | La BD rechazó la operación por una restricción `CHECK`. |
| `DEMASIADAS_PETICIONES` | 429 | Límite de peticiones superado. |
| `JSON_INVALIDO` | 400 | El cuerpo no es un JSON válido. |
| `CUERPO_GRANDE` | 413 | El cuerpo supera el límite de 100 KB. |
| `FIRMA_INVALIDA` | 401 | Evento de Wompi con firma (checksum) inválida. |
| `CONTRASENA_REPETIDA` | 422 | Cambio de contraseña con una nueva igual a la actual. |
| `FOTO_NO_VALIDA` | 422 | La foto de perfil no es JPEG ni WebP. |
| `FOTO_MUY_GRANDE` | 422 | La foto de perfil supera 60 KB. |
| `CUENTA_YA_ACTIVA` | 422 | Se reenvía la invitación a un profesional cuya cuenta ya está activa (usar «restablecer contraseña»). |
| `CUENTA_PENDIENTE` | 422 | Se restablece la contraseña de un profesional que aún no activó su cuenta (usar «reenviar activación»). |
| `CUENTA_INACTIVA` | 422 | Invitación o restablecimiento para una cuenta de profesional inactiva. |
| `SIN_CUENTA` | 422 | El profesional no tiene cuenta de acceso. |
| `SERVICIO_REPETIDO` | 422 | Un servicio aparece dos veces en el mismo plan (`POST`/`PATCH /planes`). |
| `PLAN_SIN_PRECIO` / `SERVICIO_SIN_PRECIO` | 422 | Se intenta pagar un plan o servicio sin precio cobrable (≤ 0). |
| `DEVOLUCION_NO_REINTENTABLE` | 422 | Solo se reintentan las devoluciones automáticas (pasarela) fallidas; las manuales se marcan como devueltas. |
| `PAGO_NO_PENDIENTE` | 422 | `POST /pagos/:referencia/checkout` sobre un pago que ya no se puede continuar (venció, aprobado, rechazado, devuelto o de otra pasarela). |
| `PAGO_EN_PROCESO` | 409 | `POST /pagos/:referencia/checkout` con una transacción ya en curso en la pasarela: se espera su resultado, no se paga de nuevo. |
| `DEVOLUCION_EN_PROCESO` | 409 | «Marcar como devuelta» una devolución de tarjeta que está `Solicitada` (la anulación sigue en curso o esperando confirmación de Wompi): devolverlo por fuera podría pagar dos veces. Pasa a `Fallida` sola (pasados 60 min, tras dos revisiones de la tarea periódica con ≥ 25 min entre ellas) y entonces se puede marcar. |
| `FORMULA_NO_DISPONIBLE` | 422 | La visita no admite fórmula: no está confirmada ni realizada, aún no llega su día o pasaron más de 30 días. |
| `FIRMA_REQUERIDA` | 422 | Emitir sin haber cargado la firma. |
| `TARJETA_REQUERIDA` | 422 | La ficha del veterinario no tiene tarjeta profesional. |
| `FORMULA_VIGENTE` | 409 | La visita ya tiene una fórmula vigente: se anula antes de emitir otra, de cancelar la visita, marcarla como no atendida, reprogramarla o cambiarle el profesional. |
| `FORMULA_ANULADA` | 409 | Anular una fórmula que ya está anulada. |
| `ENVIO_YA_USADO` | 409 | La `clave` del envío ya quedó en una fórmula anulada o con otro contenido: se manda con una nueva. |
| `PASARELA_NO_RESPONDE` | 503 | «Marcar como devuelta» un pago de tarjeta cuando Wompi no responde a la consulta: no se marca nada hasta confirmar que no la anuló ya. |
| `TRANSACCION_NO_COINCIDE` | 422 | La transacción que informa Wompi no tiene la referencia o el monto de este pago: no se marca como devuelta; se revisa a mano en el panel de Wompi. |
| `TRANSACCION_NO_ENCONTRADA` | 422 | «Marcar como devuelta» un pago de tarjeta cuando Wompi responde que la transacción no existe (404): no se marca; se revisa en el panel de Wompi. |
| `DEVOLUCION_OTRO_MODO` | 422 | Marcar, reintentar o cerrar una devolución de un pago del otro modo (de prueba estando en real, o al revés): no se consulta a Wompi ni se cambia nada. |
| `CIERRE_VERIFICADO_NO_PERMITIDO` | 422 | Cierre verificado de una devolución que no es una anulación automática `Fallida`, o cuya transacción Wompi sí encuentra y coincide. |
| `POLITICA_NO_ATENDIDA_INACTIVA` | 422 | `PATCH /citas/:id/no-atendida` (corregir o autorizar excepción) con `POLITICA_NO_ATENDIDA_ACTIVA=false`. |
| `SIN_PLAN` | 422 | `PATCH /citas/:id/extender-plan` sobre una visita que no usa un plan. |
| `ERROR_INTERNO` | 500 | Error no controlado (sin stack trace en producción). |

Además de los de esta tabla, cada módulo documenta los suyos junto a su ruta (citas, finanzas, «Necesito ayuda», catálogo): `CITA_NO_REPROGRAMABLE`, `REPROGRAMACION_TARDIA`, `CITA_NO_REASIGNABLE`, `CITA_YA_INICIADA`, `PLAN_CON_COMPRAS`, `PLAN_BASE_INVALIDO`, `PLAN_ANUAL_DUPLICADO`, `PLAN_ANUAL_VIGENCIA_FIJA`, `RANGO_DEMASIADO_GRANDE`, `SIN_VISITAS_POR_PAGAR`, `PORCENTAJE_SIN_DEFINIR`, `TOTAL_CAMBIO`, `PRODUCCION_LIQUIDADA`, `SOLICITUD_CERRADA`, `DATOS_SIN_RESPUESTA`, `LIMITE_SOLICITUDES`. El validador de documentación (`.github/scripts/validar-docs.mjs`, en el CI) exige que cada código del código fuente figure en esta página.

### Devoluciones — `/devoluciones` (solo Administrador)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/devoluciones[?estado]` | Cola de devoluciones (pendientes primero) con cliente, cita y referencia del pago. **Solo del modo activo** (`pago.es_prueba` = modo actual), igual que el resumen y Finanzas. |
| GET | `/devoluciones/resumen` | `{ pendientes, monto_pendiente, procesadas }`. |
| PATCH | `/devoluciones/:id/devuelta` | `{ nota }` (3–500): marca como devuelta por fuera de la plataforma; 409 si ya estaba procesada o si el pago ya está `Reembolsado`. En un pago de **tarjeta por Wompi consulta primero a la pasarela**: si la transacción ya está `VOIDED` cierra la devolución como `Procesada` (sigue `pasarela`, nota «Anulada en la pasarela…») y responde con `aviso: «Wompi ya había devuelto este dinero… no lo devuelvas otra vez»`; si Wompi no responde, 503 `PASARELA_NO_RESPONDE` y no se marca; si la transacción no es la del pago, 422 `TRANSACCION_NO_COINCIDE`; si Wompi responde que no existe, 422 `TRANSACCION_NO_ENCONTRADA`; si la devolución de tarjeta está `Solicitada` (anulación en curso o sin confirmar), 409 `DEVOLUCION_EN_PROCESO`. |
| PATCH | `/devoluciones/:id/cierre-verificado` | `{ confirmo: true, nota }` (10–400). Solo una anulación `pasarela` **`Fallida`** del modo activo. Consulta a Wompi en ese momento: con 404 o transacción que no coincide, la cierra (`Procesada`, `manual`, pago `Reembolsado`, quién, cuándo, nota; evento `security.devolucion_cierre_verificado`; correo al cliente). `VOIDED` → se cierra por el camino automático, con `aviso`. 409 `DEVOLUCION_EN_PROCESO` si está `Solicitada` o hay una anulación en curso; 503 `PASARELA_NO_RESPONDE` con timeout, red, 401, 403, 429, 5xx o respuesta incompleta; 422 `CIERRE_VERIFICADO_NO_PERMITIDO` si Wompi sí la encuentra y coincide. |
| POST | `/devoluciones/:id/reintentar` | Reintenta la anulación automática (solo `pasarela` en `Fallida`/`Solicitada`). **Consulta primero** a Wompi: si ya está `VOIDED` la cierra sin enviar otro «anular». Puede traer `aviso` (ya se está procesando / Wompi aún no confirma). |

**Anulación automática (tarjeta en Wompi).** Wompi responde al «anular» con la transacción todavía en `APPROVED` y la deja en `VOIDED` un instante después; el webhook `VOIDED` puede tardar o no llegar. Por eso la respuesta al «anular» **no decide**: si no dice `VOIDED` (o la llamada se cortó por tiempo o red) se consulta `GET /v1/transactions/{id}` (hasta 3 veces, con una pausa corta) y solo entonces se resuelve, verificando que la `reference` y el `amount_in_cents` sean los del pago. `VOIDED` → `Procesada` + pago `Reembolsado` + **un** correo; aún no → `Solicitada` (en proceso); `Fallida` solo si Wompi **rechaza** el «anular» (4xx) o la transacción no coincide con el pago. La llamada a Wompi nunca se hace con una transacción de base de datos abierta, y los cambios de estado son atómicos y condicionados (una `Procesada` no retrocede; dos procesos a la vez no la cierran dos veces). **Conciliación:** `POST /internal/recordatorios` consulta (no anula) las devoluciones `pasarela` `Solicitada`/`Fallida` (lote de 10, tope de 25 s: primero las `Solicitada`, sin límite de antigüedad, y las `Fallida` de los últimos 30 días solo en el cupo que sobre; en orden aleatorio dentro de cada grupo para que unas pocas sin respuesta no se lleven todas las pasadas; y solo pagos del modo activo (`pago.es_prueba`)) y cierra las que Wompi ya tiene en `VOIDED`; una `Solicitada` sin confirmar tras 60 min se marca (nota «segunda revisión» con la hora de la primera) y, si en una ejecución posterior —al menos 25 min después, exigido por el propio `UPDATE`, no por la cadencia del cron— sigue sin confirmarse, pasa a `Fallida` para que el administrador la vea. Si Wompi responde **404** (la transacción no existe) se sigue el mismo plazo y la nota lo dice; un tiempo agotado, error de red, 429 o 5xx es «sin respuesta» y no cambia el estado. Si la consulta previa de «Reintentar» da 404 o una transacción que no coincide, **no se envía el «anular»**. Cancelar una cita pagada en el otro modo crea una devolución `manual` sin llamar a Wompi (visible solo en ese modo), y un pago pendiente del otro modo no se puede retomar. Cada intento de anulación reclama la devolución y reemplaza esa nota, y la conciliación solo actúa sobre la nota que vio, así que el plazo se cuenta desde el último intento y una revisión con datos viejos no puede dejar `Fallida` una devolución recién reclamada.

### «Necesito ayuda» — `/ayuda` (Cliente, Personal y Administrador) · `features/11-ayuda.md`

Cliente y Personal escriben y ven **solo lo suyo**; el Administrador ve y responde todo (no crea). Una solicitud ajena es 404.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/ayuda/resumen` | Persona: `{ respuestas_nuevas, abiertas }`. Administrador: `{ por_atender, respondidas, datos_abiertas, datos_sin_responder, datos_respondidas, datos_por_vencer, datos_vencidas }` (las dos últimas cuentan solo las de datos **sin responder**; las respondidas por cerrar van en `datos_respondidas`). |
| GET | `/ayuda/solicitudes[?vista&categoria&q&limite&pagina]` | `vista`: `por_atender` \| `respondidas` \| `cerradas` \| `todas`. `{ total, pagina, limite, items[{ id_solicitud, categoria, categoria_nombre, tipo_datos, asunto, estado, id_cita, creada_en, actualizada_en, sin_responder_desde, primera_respuesta_en, cerrada_en, cerrada_por, plazo, extracto, respuesta_nueva (persona) \| persona{nombre, rol, correo} (administrador) }] }`. Administrador: «datos» sin cerrar y **sin responder** primero (por fecha límite), luego lo que espera al equipo (lo más antiguo arriba). `q` busca en asunto (y, para el administrador, nombre y correo). |
| POST | `/ayuda/solicitudes` | Cliente o Personal. `{ clave (UUID), categoria, tipo_datos? (obligatorio si `datos`), asunto (3–120), mensaje (10–2000), id_cita? }` → **201** (o **200** con la misma solicitud si `clave` ya existía). 404 si la cita no es suya. 429 `LIMITE_SOLICITUDES` / `DEMASIADAS_PETICIONES`. |
| GET | `/ayuda/solicitudes/:id` | La solicitud con `mensajes[{ id_mensaje, autor (persona\|equipo), texto, creado_en }]`, `cita` y, para el administrador, `persona{…, telefono}`. 404 si no existe o no es suya. |
| POST | `/ayuda/solicitudes/:id/mensajes` | `{ texto (2–2000), clave? (UUID) }` → **201** (o **200** si la `clave` ya existía). 409 `SOLICITUD_CERRADA`. 429 por topes. Persona → `Abierta`; administrador → `Respondida`. |
| POST | `/ayuda/solicitudes/:id/visto` | La persona vio la conversación (quita «Respuesta nueva»; no cuenta como actividad). `{ ok: true }`. |
| POST | `/ayuda/solicitudes/:id/cerrar` | La persona o el administrador. Idempotente. El administrador no puede cerrar una de «datos» que el equipo no ha respondido: 409 `DATOS_SIN_RESPUESTA`. |
| POST | `/ayuda/solicitudes/:id/reabrir` | Solo Administrador (403 al resto). Vuelve a `Abierta`. |

`plazo` (solo «datos»): `{ tipo, dias_plazo (10\|15), fecha_limite, dias_habiles, nivel (en_plazo\|por_vencer\|vencida\|respondida\|cerrada), respondida_en? }` (`respondida`: el equipo ya respondió; el plazo deja de correr).
Errores nuevos: 409 `SOLICITUD_CERRADA` y `DATOS_SIN_RESPUESTA`; 429 `LIMITE_SOLICITUDES` (`details { tipo: abiertas\|diario\|mensajes_solicitud\|mensajes_dia, correo_soporte }`)
y `DEMASIADAS_PETICIONES` (por IP; `details { correo_soporte }`). `POST /internal/recordatorios` devuelve además `ayuda { autocierre,
depuracion { activa, simulacro, generales, datos, borradas } }` (cierre automático y retención; ver el spec).

### Finanzas — `/finanzas` (solo Administrador; todo es de lectura)

Reglas completas en [`features/10-finanzas.md`](./features/10-finanzas.md). Cobrado = pagos `Aprobado` + `Reembolsado` por `fecha_pago`; devuelto = devoluciones `Procesada` por `fecha_proceso`; neto = cobrado − devuelto. Los días se cuentan en `America/Bogota`. Solo cuentan los pagos del modo activo (prueba o real, columna `pago.es_prueba`); toda respuesta trae `modo_prueba`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/finanzas/resumen[?desde&hasta]` | `{ desde, hasta, modo_prueba, totales{bruto, devoluciones, neto, cantidad_pagos, por_devolver}, desglose{por_origen{plan,cita}, por_medio[]}, anterior{…, desde, hasta}, granularidad, serie[{fecha,bruto,devoluciones,neto}] }`. Sin fechas: del día 1 del mes a hoy. Máximo 366 días; `serie` es diaria (con ceros) y mensual si pasa de 92 días. |
| GET | `/finanzas/movimientos` | Filtros `desde, hasta, tipo(pago\|devolucion), origen(plan\|cita), medio_pago, estado, page, limit` (50 por defecto, máx. 100). `{ data[{fecha,tipo,origen,concepto,cliente,mascota,medio_pago,estado,referencia,monto,id_pago}], meta{page,limit,total} }`; `monto` con signo (devolución negativa). `Pendiente`/`Rechazado` solo al filtrarlos y no suman. |
| GET | `/finanzas/movimientos.csv` | Los mismos filtros sin paginar. UTF‑8 con BOM, separador `;`, fórmulas neutralizadas, sin documento, teléfono, dirección ni correo. Más de 10.000 filas → 422 `RANGO_DEMASIADO_GRANDE`. |
| GET | `/finanzas/planes` | Una fila por compra con pago aprobado: cliente, mascota, plan, valor, vencimiento, `estado_efectivo` y usos. Filtros `estado, id_plan, vence_en_dias, page, limit`. `{ data, meta, por_plan[{id_plan,plan,cantidad,ingresos}], modo_prueba }`. |

| GET | `/finanzas/profesionales[?desde&hasta]` | `{ desde, hasta, modo_prueba, profesionales[{id_personal, nombre, cargo, estado, porcentaje, realizadas, canceladas, clientes_ausentes, inasistencias_profesional, producido, ganado, visitas_sin_monto, visitas_sin_cobro, calificacion{promedio,cantidad}, saldo{monto,visitas,sin_definir}, por_pagar_periodo{…}}], totales{realizadas,producido,ganado,visitas_sin_monto,saldo}, alertas{sin_porcentaje[], sin_cobro{total,visitas[]}} }`. `porcentaje`, `ganado`, `saldo.monto` y `por_pagar_periodo.monto` son `null` cuando están **sin definir** (sin porcentaje: nunca $0). El saldo no depende del periodo. |
| GET | `/finanzas/profesionales/:id[?desde&hasta&page&limit]` | Su fila y sus visitas del periodo: `{ …, profesional, data[{id_cita, fecha, hora_inicio, estado, motivo, servicio, mascota, cliente, tipo, origen, valor_producido, porcentaje, monto, liquidada, id_liquidacion}], meta }`. 404 si no existe. |
| GET | `/finanzas/liquidaciones[?id_personal&page&limit]` | Pagos registrados del modo activo: `{ data[{id_liquidacion, id_personal, profesional, desde, hasta, total, medio_pago, nota, es_prueba, fecha_registro, registrada_por, visitas}], meta, modo_prueba }`. |
| POST | `/finanzas/liquidaciones` | `{ id_personal, desde, hasta, medio_pago(Transferencia\|Efectivo\|Otro), nota?, total_esperado }` → 201 `{ id_liquidacion, total, visitas, … }`. 422 `SIN_VISITAS_POR_PAGAR` / `PORCENTAJE_SIN_DEFINIR`; 409 `TOTAL_CAMBIO` (`details.total_actual`). Solo registra el pago: no mueve dinero. |

`/finanzas/resumen` incluye además `producido` (valor de las visitas del periodo) y `por_prestar` (hoy, de planes vigentes con usos). `PATCH /citas/:id/no-atendida` responde 409 `PRODUCCION_LIQUIDADA` si la visita ya se pagó al profesional.

Errores: 400 con rango inválido (`desde > hasta`, más de 366 días, fecha mal escrita) o filtros desconocidos; 401 sin sesión; 403 para Cliente y Personal.
