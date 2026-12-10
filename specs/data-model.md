# Modelo de datos — PETCARE 360° API

Fiel al MER y al diccionario de datos de la Entrega 2. La implementación en ejecución
está en `db/migrations/001_init.sql`; este documento es el resumen de referencia.
Todos los identificadores son `SERIAL`/`INT` PK autoincrementales.

## Entidades (13)

| Entidad | Rol en el dominio | PK | FKs |
|---------|-------------------|----|-----|
| USUARIO | Cliente o Administrador de la plataforma | id_usuario | — |
| EMPRESA | Prestador corporativo de servicios | id_empresa | — |
| PERSONAL | Profesional que atiende (vet, auxiliar, estilista…) | id_personal | id_empresa? |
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

## Reglas e invariantes (del diccionario)

- **USUARIO.correo** y **USUARIO.numero_documento** son únicos. `rol ∈ {Cliente, Administrador}`.
  `autoriza_datos` debe ser `true` para crear la cuenta (Ley 1581 de 2012).
  `contrasena_hash` guarda solo el hash bcrypt. `estado ∈ {Activo, Inactivo}`.
- **PERSONAL.cargo ∈ {Médico veterinario, Auxiliar, Estilista, Entrenador, Cuidador}**.
  `tarjeta_profesional` obligatoria cuando el cargo es *Médico veterinario*.
  `estado ∈ {Disponible, Inactivo}`.
- **MASCOTA** pertenece a un USUARIO. `especie ∈ {Canino, Felino, Otro}`,
  `sexo ∈ {M, H}`, `estado ∈ {Activa, Inactiva, Fallecida}`.
- **PLAN.vigencia_dias ∈ {30, 90, 365}** (típico). `precio` en COP.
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
