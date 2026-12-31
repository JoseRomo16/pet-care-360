# Modelo de datos — PETCARE 360° API

Fiel al MER y al diccionario de datos de la Entrega 2. El esquema real es la suma de las **21 migraciones**
de `db/migrations/` (001 a 022; la 001 trae las 13 entidades y las demás las amplían sin romper nada); este
documento es el resumen de referencia y se comprobó contra una base con las 21 aplicadas (27 tablas, ver «Mapa de migraciones»).
Todos los identificadores son `SERIAL`/`INT` PK autoincrementales (salvo `consentimiento`, que usa `BIGINT`).

## Entidades (13)

| Entidad | Rol en el dominio | PK | FKs |
|---------|-------------------|----|-----|
| USUARIO | Cuenta de acceso: Cliente, Personal o Administrador | id_usuario | — |
| EMPRESA | Prestador corporativo de servicios | id_empresa | — |
| PERSONAL | Profesional que atiende (vet, auxiliar, estilista…) | id_personal | id_empresa?, id_usuario? (UQ) |
| MASCOTA | Mascota de un usuario | id_mascota | id_usuario |
| PLAN | Plan comercial de servicios | id_plan | — |
| SERVICIO | Servicio individual | id_servicio | — |
| PLAN_SERVICIO | Servicios incluidos en un plan (N:M) | (id_plan, id_servicio) | id_plan, id_servicio |
| SUSCRIPCION | Plan contratado para una mascota | id_suscripcion | id_mascota, id_plan |
| CITA | Servicio agendado a domicilio | id_cita | id_mascota, id_servicio, id_personal, id_suscripcion?, id_ruta? |
| TRATAMIENTO | Atención registrada en una cita | id_tratamiento | id_cita |
| RUTA | Ruta de atención de un profesional | id_ruta | id_personal |
| PAGO | Pago de una suscripción o cita | id_pago | id_suscripcion?, id_cita? |
| CALIFICACION | Valoración de una cita (1:1 con CITA) | id_calificacion | id_cita (UQ), id_usuario |

`?` = FK opcional (nullable).

### Tablas técnicas (fuera del diccionario de la Entrega 2)

No son entidades del dominio académico; soportan requisitos de seguridad y se
agregan por migración nueva, sin alterar las 13 entidades.

| Tabla | Propósito | PK | FKs | Migración |
|-------|-----------|----|-----|-----------|
| PASSWORD_RESET | Tokens de recuperación de contraseña: solo `token_hash` (SHA-256), `expira_en`, `usado` | id_reset | id_usuario (ON DELETE CASCADE) | `002_password_reset.sql` |
| ACTIVACION_CUENTA | Tokens de activación por correo: solo `token_hash`, `expira_en`, `usado` | id_activacion | id_usuario (ON DELETE CASCADE) | `006_autenticacion_correo.sql` |
| USUARIO_FOTO | Foto de perfil (JPEG/WebP, ≤60 KB) | id_usuario | id_usuario (ON DELETE CASCADE) | `007_perfil.sql` |
| USUARIO_PREFERENCIAS | Avisos por correo y medio de pago preferido | id_usuario | id_usuario (ON DELETE CASCADE) | `007_perfil.sql` |
| PAGO_EVENTO | Cada evento recibido de la pasarela (`proveedor`, `checksum`, `referencia`, `estado`, `resultado`, `recibido_en`): sirve para no procesar dos veces el mismo evento y para auditar | id_evento | — | `008_pagos_pasarela.sql` |
| CONSENTIMIENTO | Constancia de cada aceptación o retiro: `tipo` (`terminos`, `datos_personales`, `datos_mascota`), `version`, `aceptado`, `origen` (`registro`, `google`, `reaceptacion`, `mascota`, `perfil`, `previo`) y `fecha`. **Solo se agregan filas**; el estado vigente es la última de cada tipo | id_consentimiento (`BIGINT`) | id_usuario | `009_consentimientos.sql` |
| NOTIFICACION_ENVIADA | Registro de cada correo transaccional enviado, para no duplicarlo: único por `(id_usuario, tipo, id_entidad, ocurrencia)` | id_notificacion | id_usuario (ON DELETE CASCADE) | `010_notificaciones.sql` |
| DEVOLUCION | Devolución de una cita pagada y cancelada: `monto` > 0, `estado` ∈ {Solicitada, Procesada, Fallida, Pendiente manual}, `metodo` ∈ {pasarela, manual}, `id_externo`, `nota`, fechas y quién la solicitó y procesó. `id_pago` es único: un pago se devuelve una sola vez | id_devolucion | id_pago (UQ), id_cita?, id_solicita?, id_procesa? | `013_devoluciones.sql` |
| SUSCRIPCION_VALOR | Lo que vale cada servicio de un plan, congelado al comprarlo | (id_suscripcion, id_servicio) | id_suscripcion, id_servicio | `020_produccion_profesional.sql` |
| LIQUIDACION | Pago registrado a un profesional por un rango de fechas | id_liquidacion | id_personal, id_registra | `020_produccion_profesional.sql` |
| PRODUCCION | Lo que produjo cada visita para el profesional | id_cita | id_cita, id_personal, id_servicio | `020_produccion_profesional.sql` |
| SOPORTE_SOLICITUD / SOPORTE_MENSAJE | «Necesito ayuda»: solicitudes y su conversación | id_solicitud / id_mensaje | id_usuario (**RESTRICT**) / id_solicitud | `021_ayuda_solicitudes.sql` |
| VACUNA_REGISTRO / MEDICAMENTO_MASCOTA / CONDICION_MASCOTA | Datos de salud anteriores a PetCare, con su origen; las vacunas, con su verificación | id_vacuna / id_medicamento / id_condicion | id_mascota, id_personal | `022_historial_datos_anteriores.sql` |
| SCHEMA_MIGRATIONS | Qué migraciones ya se aplicaron (`archivo`, `aplicada_en`); `GET /health` cuenta las que faltan | archivo | — | la crea `scripts/migrate.js`, no una migración |

Todas las tablas tienen **RLS activo** (migración 004 y, en las nuevas, su propia migración): la API entra con el rol `petcare_app`, que salta RLS, y lo verifica `tests/security.test.js`.

## Mapa de migraciones (001 a 022)
| # | Archivo | Qué cambia |
|---|---------|-----------|
| 001 | `001_init.sql` | Las 13 entidades del diccionario |
| 002 | `002_password_reset.sql` | `password_reset` |
| 003 | `003_personal_usuario.sql` | Rol `Personal`; `personal.id_usuario` |
| 004 | `004_rls_deny_all.sql` | RLS «deny-all» en todas las tablas |
| 005 | `005_en_camino_y_peso.sql` | `cita.en_camino_desde`, `cita.llegada_estimada`, `tratamiento.peso_kg` |
| 006 | `006_autenticacion_correo.sql` | `activacion_cuenta`; `usuario.correo_verificado`, `correo_verificado_en`, `google_sub` |
| 007 | `007_perfil.sql` | `usuario_foto`, `usuario_preferencias` |
| 008 | `008_pagos_pasarela.sql` | `pago.referencia`, `proveedor`, `id_transaccion`, `estado_pasarela`, `expira_en`, `fecha_actualizacion`; `pago_evento`; `suscripcion.estado` admite `Pendiente` |
| 009 | `009_consentimientos.sql` | `consentimiento` |
| 010 | `010_notificaciones.sql` | `notificacion_enviada` |
| 011 | `011_solo_mayores_de_edad.sql` | `tipo_documento` solo `CC`, `CE`, `PAS` (sin tarjeta de identidad) |
| 012 | `012_citas_pago_individual.sql` | `cita.estado` admite `Pendiente de pago`; `pago.id_suscripcion` opcional y `pago_objeto_unico` (suscripción **o** cita) |
| 013 | `013_devoluciones.sql` | `devolucion` |
| 014 | `014_sesiones_y_activacion_profesional.sql` | `usuario.sesion_version` (sesiones revocables), `contrasena_pendiente` (cuentas creadas por la administración) |
| 015 | `015_planes_anuales.sql` | `plan.periodo`, `plan.id_plan_base`; planes anuales y nuevo precio del Plan Integral (los valores vigentes salen de la API, no de este documento) |
| 016 | `016_inasistencias.sql` | Motivo, nota y excepción de «No atendida»; ampliación de vigencia del plan |
| 017 | `017_ciudad_atencion.sql` | `cita.ciudad_atencion` |
| 018 | `018_profesional_no_puede.sql` | `cita.no_puede_motivo`, `no_puede_en` |
| 019 | `019_pagos_prueba.sql` | `pago.es_prueba`; índices por día de Bogotá |
| 020 | `020_produccion_profesional.sql` | `personal.porcentaje_pago`, `suscripcion_valor`, `liquidacion`, `produccion` |
| 021 | `021_ayuda_solicitudes.sql` | `soporte_solicitud`, `soporte_mensaje` |
| 022 | `022_historial_datos_anteriores.sql` | `vacuna_registro`, `medicamento_mascota`, `condicion_mascota` |

Tras aplicar cualquier migración que cree tablas hay que volver a ejecutar `db/security/02_supabase_app_role.sql` (permisos de `petcare_app`); ver `DEPLOYMENT.md`.
## Reglas e invariantes (del diccionario)

- **USUARIO.correo** y **USUARIO.numero_documento** son únicos. `rol ∈ {Cliente, Personal, Administrador}` (Personal desde migración 003).
  `autoriza_datos` debe ser `true` para crear la cuenta (Ley 1581 de 2012). `tipo_documento ∈ {CC, CE, PAS}` (migración 011: la app es solo para mayores de edad).
  `sesion_version` sube al cambiar o restablecer la contraseña o al desactivar la cuenta, y revoca los tokens anteriores (014); `contrasena_pendiente` marca la cuenta creada por la administración que aún no eligió contraseña.
  `contrasena_hash` guarda solo el hash bcrypt. `estado ∈ {Activo, Inactivo}`.
  Migración 006: `correo_verificado` (controla el login), `correo_verificado_en` (cuándo se
  demostró el buzón; nulo = nunca) y `google_sub` (único, opcional).
- **PERSONAL.cargo ∈ {Médico veterinario, Auxiliar, Estilista, Entrenador, Cuidador}**.
  `tarjeta_profesional` obligatoria cuando el cargo es *Médico veterinario*.
  `estado ∈ {Disponible, Inactivo}`. `id_usuario` (FK opcional y única → USUARIO, migración
  003) enlaza al profesional con su cuenta de acceso de rol Personal.
- **MASCOTA** pertenece a un USUARIO. `especie ∈ {Canino, Felino, Otro}`,
  `sexo ∈ {M, H}`, `estado ∈ {Activa, Inactiva, Fallecida}`.
- **PLAN.vigencia_dias ∈ {30, 90, 365}** (típico). `precio` en COP.
- **PLAN.periodo ∈ {Periodo, Anual}** (migración 015). Un anual dura siempre 365 días y su `id_plan_base` apunta al plan por periodo del que es versión; su `plan_servicio` es una **copia** del base × `floor(365 ÷ vigencia_dias del base)`, fijada al crearlo. `nombre` es único.
- **SERVICIO.requiere_veterinario** fuerza que la cita de ese servicio se asigne a
  un PERSONAL con cargo *Médico veterinario*.
- **PLAN_SERVICIO** tiene PK compuesta (id_plan, id_servicio) y `cantidad_incluida`.
- **SUSCRIPCION.fecha_fin = fecha_inicio + PLAN.vigencia_dias**. `estado ∈ {Pendiente, Activa, Vencida, Cancelada}` (`Pendiente` = el pago aún no se confirma, migración 008). El estado que ve la persona (`Vigente`, `Agotado`, `Vencido`…) se calcula en la API (`estado_efectivo`), no se guarda.
- **CITA.estado ∈ {Pendiente de pago, Programada, Confirmada, Realizada, Cancelada, No atendida}** (`Pendiente de pago` retiene el horario mientras se paga una atención individual, migración 012). `hora_fin > hora_inicio`.
  `id_suscripcion` nulo ⇒ cita particular (se paga por SERVICIO.precio_base).
  Una cita *Realizada* es requisito para registrar TRATAMIENTO y para CALIFICACION.
- **PAGO** cubre una SUSCRIPCION **o** una CITA particular (exactamente una de las dos
  FKs no nula). `estado ∈ {Aprobado, Rechazado, Pendiente, Reembolsado}`; `medio_pago ∈ {Tarjeta, PSE, Efectivo, Otro}`; `es_prueba` marca los pagos del sandbox (019) para no sumarlos como ingresos reales.
- **CALIFICACION** es 1:1 con CITA (`id_cita` único). `puntaje` entero 1..5.

## Tipos: diccionario → PostgreSQL

| Diccionario | PostgreSQL |
|-------------|-----------|
| INT (PK) | SERIAL / INTEGER |
| VARCHAR(n) | VARCHAR(n) |
| TEXT | TEXT |
| CHAR(1) | CHAR(1) |
| DECIMAL(p,s) | NUMERIC(p,s) |
| BOOLEAN | BOOLEAN |
| DATE | DATE |
| TIME | TIME |
| DATETIME | TIMESTAMPTZ |

Los dominios de valores (`estado`, `rol`, `especie`, …) se implementan con
restricciones `CHECK` para no depender de validación solo en la aplicación.

## Migración 022 — datos de salud anteriores a PetCare
Aditiva e idempotente; RLS activo en las tres tablas; no toca `mascota` ni `tratamiento`. Spec: `features/12-historial-medico.md`.
- **VACUNA_REGISTRO**: `nombre`, `fecha` con `fecha_precision` (`exacta`|`mes`|`desconocida`), `proximo_refuerzo`, `veterinaria`, `origen` (`cliente`|`veterinario`), `id_personal`, `verificada_por`, `verificada_en`, `version`, `retirada_en`. CHECK: la fecha falta si y solo si es `desconocida`; quién y cuándo verificó van juntos, y solo si la informó el cliente.
- **MEDICAMENTO_MASCOTA**: `nombre`, `para_que`, `dosis` y `frecuencia` (texto), `desde`, `hasta` (`NULL` = aún lo toma), `indicado_por`, `origen`, `id_personal`, `version`, `retirado_en`.
- **CONDICION_MASCOTA**: `tipo` (`alergia`|`enfermedad`), `descripcion`, `origen`, `id_personal`, `activa`, `version`, `retirada_en`.
- Nada se borra: retirar marca la fecha.

## Migración 021 — «Necesito ayuda» (solicitudes y bandeja del administrador)
Aditiva e idempotente (`CREATE TABLE/INDEX IF NOT EXISTS`); RLS activo en las dos tablas; `GRANT` a `petcare_app` solo si el rol existe. Spec: `features/11-ayuda.md`.
- **SOPORTE_SOLICITUD**: `id_solicitud`, `id_usuario` (FK USUARIO **`ON DELETE RESTRICT`**), `rol_origen` (`Cliente`|`Personal`), `categoria` (`cita`|`pagos`|`cuenta`|`datos`|`app`|`otro`), `tipo_datos` (`consulta`|`reclamo`, solo si `datos`), `asunto` (≤120), `id_cita` (FK CITA, `SET NULL`), `estado` (`Abierta`|`Respondida`|`Cerrada`), `clave_cliente` (UUID; `UNIQUE(id_usuario, clave_cliente)` = idempotencia), `fecha_limite` (DATE, solo `datos`: 10 o 15 días hábiles), `creada_en`, `actualizada_en`, `sin_responder_desde`, `primera_respuesta_en`, `ultima_respuesta_en`, `usuario_visto_en`, `cerrada_en`, `cerrada_por` (`persona`|`equipo`|`sistema`). CHECK: tipo y fecha límite existen **si y solo si** es `datos`; «Cerrada» y su fecha y autor van juntos.
- **SOPORTE_MENSAJE**: `id_mensaje`, `id_solicitud` (FK, `ON DELETE CASCADE`), `autor` (`persona`|`equipo`), `id_admin` (FK USUARIO, `SET NULL`; solo `equipo`), `texto` (≤2000), `clave_cliente` (UUID opcional; único por solicitud), `creado_en`.
- **Por qué `RESTRICT` y no `CASCADE`**: una consulta o un reclamo de datos personales (Ley 1581) es la constancia de que se recibió y se atendió; con `CASCADE`, borrar una cuenta la borraría en silencio. Con `RESTRICT` la base se **niega** a borrar un usuario con solicitudes (hoy ninguna parte de la app borra usuarios: se desactivan). Si la ley exige suprimir la cuenta entera, la salida es **anonimizar** al usuario, no perder la constancia. **Pregunta para el abogado** (ver `docs/legal/PROPUESTA_POLITICA_AYUDA.md`).
- Índices: `(id_usuario, creada_en DESC)`, `(estado, actualizada_en DESC)`, parcial `(fecha_limite)` para «datos» sin cerrar, `(id_solicitud, creado_en)`.
- `notificacion_enviada.tipo` nuevos: `ayuda_recibida`, `ayuda_aviso_soporte`, `ayuda_respuesta` (`id_entidad` = `id_solicitud`; `ocurrencia` = `id_mensaje`).

## Migración 020 — producción y pago a profesionales (Finanzas PR 2)
Aditiva e idempotente (`IF NOT EXISTS`; las restricciones se crean solo si faltan). Las tablas nuevas llevan RLS activo (lo verifica `tests/security.test.js`); tras aplicarla hay que volver a ejecutar `db/security/02_supabase_app_role.sql`.
- **PERSONAL**: `porcentaje_pago` `NUMERIC(5,2)` opcional, entre 0 y 100 (`NULL` = sin definir).
- **SUSCRIPCION_VALOR** (`id_suscripcion`, `id_servicio` PK; `cantidad` > 0; `valor_lista`; `valor_unitario`): lo que vale cada servicio de un plan, congelado al comprarlo.
- **LIQUIDACION** (`id_liquidacion`; `id_personal`; `desde`, `hasta` con `hasta >= desde`; `total` ≥ 0; `medio_pago`; `nota`; `es_prueba`; `fecha_registro`; `id_registra`): un pago registrado a un profesional.
- **PRODUCCION** (`id_cita` PK; `id_personal`; `id_servicio`; `fecha`; `tipo` realizada|ausencia; `origen` individual|plan|sin_cobro; `valor_lista`; `valor_producido`; `porcentaje`; `monto_profesional`; `es_prueba`; `id_liquidacion` — `NULL` = por pagar). Restricción: `monto_profesional` solo con `porcentaje`. Índices `(id_personal, fecha)` y parcial por `id_personal` donde `id_liquidacion IS NULL`.

## Migración 019 — pagos de prueba (Finanzas PR 1)
- **PAGO**: `es_prueba` `BOOLEAN NOT NULL`. La migración lo agrega **solo si la columna no existe**: los pagos que ya había quedan como prueba (`TRUE`; el propietario solo ha usado el sandbox) y el valor por defecto pasa a `FALSE`. Volver a ejecutarla no reclasifica nada. La API escribe `es_prueba = env.pagos.modoPrueba` al crear cada checkout (proveedor `simulada` o llave `pub_test_…` de Wompi). Finanzas solo muestra los pagos del modo activo.
- Índices por expresión `idx_pago_dia_bogota` (`fecha_pago`) e `idx_devolucion_dia_bogota` (`fecha_proceso`), ambos sobre `(col AT TIME ZONE 'America/Bogota')::date` (`IF NOT EXISTS`): la misma expresión que usan los reportes de Finanzas.

## Migración 018 — el profesional avisa que no puede (QA PR C)
- **CITA**: `no_puede_motivo` `VARCHAR(500)` y `no_puede_en` `TIMESTAMPTZ`, ambos opcionales (`ADD COLUMN IF NOT EXISTS`, idempotente). Los llena `POST /citas/:id/no-puedo`; se limpian al confirmar la visita, reprogramarla, cambiar de profesional (el aviso era de ese horario) o retirar el aviso (`POST /citas/:id/retirar-aviso`, sin cambiar el estado). No cambian el estado de la cita ni el uso del plan. Solo los ve el equipo (el cliente no recibe `no_puede_*`).

## Migración 017 — ciudad de la visita (QA PR B)
- **CITA**: `ciudad_atencion` `VARCHAR(60) NOT NULL DEFAULT 'Pasto'` (la ciudad donde se hace la visita; la elige quien agenda y puede diferir de `usuario.ciudad`). Las citas anteriores quedan en «Pasto» (la única ciudad donde se atendía) y el DEFAULT hace que el código anterior siga funcionando mientras se despliega. Se compara contra `CIUDADES_COBERTURA` sin importar mayúsculas, tildes ni espacios, y se guarda con el nombre oficial.
- **USUARIO**: `telefono` se guarda siempre como 10 dígitos sin prefijo (`3001234567`); `numero_documento` de CC solo con dígitos y el de CE/PAS en mayúsculas. Las filas anteriores no se tocan.

## Migración 016 — inasistencias (QA PR A)
- **CITA**: `motivo_no_atendida` (`Cliente ausente` | `Profesional no asistió`, CHECK; NULL = visitas anteriores a la política, que devolvían el uso), `nota_no_atendida` (≤500, solo equipo), `excepcion_devolucion` (bool), `excepcion_por` (FK USUARIO), `excepcion_en`, `excepcion_motivo` (≤255, solo Administrador), `motivo_cancelacion` (≤500, el cliente lo ve).
- **SUSCRIPCION**: `extension_por`, `extension_en`, `extension_motivo` (quién amplió la vigencia y por qué).
- Regla única de consumo (`suscripciones/uso.js`): una cita consume uso si está Programada/Confirmada/Realizada, o «No atendida» con motivo «Cliente ausente» y sin excepción.
