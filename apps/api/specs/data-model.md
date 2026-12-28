# Modelo de datos — PETCARE 360° API

Fiel al MER y al diccionario de datos de la Entrega 2. La implementación en ejecución
está en `db/migrations/001_init.sql`; este documento es el resumen de referencia.
Todos los identificadores son `SERIAL`/`INT` PK autoincrementales.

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

## Reglas e invariantes (del diccionario)

- **USUARIO.correo** y **USUARIO.numero_documento** son únicos. `rol ∈ {Cliente, Personal, Administrador}` (Personal desde migración 003).
  `autoriza_datos` debe ser `true` para crear la cuenta (Ley 1581 de 2012).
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
- **SUSCRIPCION.fecha_fin = fecha_inicio + PLAN.vigencia_dias**. `estado ∈ {Activa, Vencida, Cancelada}`.
- **CITA.estado ∈ {Programada, Confirmada, Realizada, Cancelada, No atendida}**.
  `id_suscripcion` nulo ⇒ cita particular (se paga por SERVICIO.precio_base).
  Una cita *Realizada* es requisito para registrar TRATAMIENTO y para CALIFICACION.
- **PAGO** cubre una SUSCRIPCION **o** una CITA particular (exactamente una de las dos
  FKs no nula). `estado ∈ {Aprobado, Rechazado, Pendiente, Reembolsado}`.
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
