# Feature: Soporte a la app web (disponibilidad, personal, catálogo admin, perfil)

> Cierra los huecos entre la API v0.1 y las pantallas del manual de usuario
> (`Manual_Usuario_PetCare360.pdf`, pantallas 06–20). Sin esto, la PWA no puede
> ofrecer horarios libres, gestionar personal ni reactivar elementos del catálogo.

## 1. Disponibilidad de horarios (RF-06 · CU-02 · pantalla 10)

`GET /citas/disponibilidad?id_servicio=&fecha=YYYY-MM-DD` — roles Cliente y Administrador.

El cliente elige servicio, fecha y una **hora libre**; no elige al profesional: el
sistema lo asigna.

- Jornada de atención: **08:00 a 18:00**, en pasos de **30 min**. Un horario es válido
  si `hora_inicio + SERVICIO.duracion_min ≤ 18:00`.
- Personal elegible: `estado = Disponible` y, si `SERVICIO.requiere_veterinario`,
  `cargo = Médico veterinario`.
- Un horario está libre si al menos un profesional elegible no tiene otra cita
  (no Cancelada / No atendida) que se solape con `[hora_inicio, hora_fin)`.
- Asignación: entre los libres, el que tenga **menos citas ese día** (empate → menor
  `id_personal`). Reparte la carga.
- Zona horaria del negocio: `America/Bogota`. Fecha anterior a hoy → 422
  `FECHA_INVALIDA`. Si la fecha es hoy, se omiten los horarios que ya empezaron.
- Servicio inexistente → 404; inactivo → 422 `SERVICIO_INACTIVO`.

Respuesta:
```json
{ "fecha": "2027-01-20", "id_servicio": 3, "duracion_min": 60,
  "horarios": [
    { "hora_inicio": "08:00", "hora_fin": "09:00", "disponible": true,
      "id_personal": 2, "personal": "Diana Rojas" },
    { "hora_inicio": "08:30", "hora_fin": "09:30", "disponible": false }
  ] }
```

### Reglas nuevas en `POST /citas`
- `fecha` anterior a hoy, o de hoy con `hora_inicio` ya pasada → 422 `FECHA_INVALIDA`.
- Personal `Inactivo` → 422 `PERSONAL_NO_DISPONIBLE`.

## 2. Datos de lectura de citas (RF-07 · pantallas 11 y 17)

- `GET /citas` incluye además `especie` (de la mascota) y `personal` (nombre del
  profesional). Nuevo filtro `?id_mascota=` (historial por mascota).
- `GET /citas/:id` incluye `mascota { nombre, especie, raza }`, `servicio` (nombre),
  `personal { nombre, cargo }` y, **solo para Personal y Administrador**,
  `cliente { nombres, apellidos, telefono }` (el profesional necesita contactar al
  propietario para la visita; el Cliente no recibe datos de otros).

## 3. Gestión de personal (RF-05 del maestro · pantalla 20) — Administrador

Módulo `personal`, todo con `requireRole('Administrador')`:

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/personal` | Lista todas las fichas con `tiene_cuenta` y, si la hay, `correo_cuenta`. |
| POST | `/personal` | Crea la ficha. Con `cuenta { contrasena, direccion, ciudad, autoriza_datos: true }` crea además el USUARIO rol Personal y lo enlaza, en una transacción. |
| PATCH | `/personal/:id` | Edita `telefono`, `zona_cobertura`, `cargo`, `tarjeta_profesional`, `estado`. |

- Cargo *Médico veterinario* exige `tarjeta_profesional` (422 `REGLA_VIOLADA` por la
  restricción de BD, o 400 si falta en el cuerpo).
- `numero_documento` y `correo` únicos → 409 `CONFLICTO`.
- La cuenta usa el `correo` y `numero_documento` de la ficha; contraseña con la
  política del registro. `autoriza_datos` debe ser `true` (Ley 1581) → si no, 422
  `CONSENTIMIENTO_REQUERIDO`.
- Al pasar la ficha a `Inactivo`, la cuenta enlazada pasa a `Inactivo` (no inicia
  sesión); al volver a `Disponible`, la cuenta vuelve a `Activo`.

## 4. Catálogo completo para el Administrador (RF-10 · pantalla 19)

`GET /planes?todos=true` y `GET /servicios?todos=true`: con rol Administrador incluyen
los inactivos (para poder reactivarlos). Para otros roles el parámetro se ignora.

## 5. Perfil propio (RF-02 · pantalla 13)

`PATCH /auth/me` — cualquier rol autenticado. Campos editables: `nombres`,
`apellidos`, `telefono`, `direccion`, `ciudad` (al menos uno). Correo, documento, rol
y estado **no** se editan aquí. Devuelve el usuario actualizado.

## Escenarios de aceptación

- **Disponibilidad:** servicio sin veterinario en fecha futura → horarios de 08:00 en
  adelante; tras agendar 10:00 con el único elegible, 10:00 deja de estar libre.
- **Veterinario:** servicio que requiere veterinario → todos los horarios libres
  asignan al médico veterinario.
- **Fecha pasada:** disponibilidad o `POST /citas` con fecha de ayer → 422
  `FECHA_INVALIDA`.
- **Personal inactivo:** `POST /citas` con un profesional inactivo → 422.
- **Gestión de personal:** el Admin crea un profesional con cuenta → puede iniciar
  sesión con rol Personal; al inactivarlo, su login falla (401). Cliente → 403.
- **Catálogo:** Admin con `?todos=true` ve un plan inactivo; Cliente no.
- **Perfil:** `PATCH /auth/me` cambia el teléfono; enviar `rol` → 400.
- **Detalle de cita:** el Personal asignado ve `cliente.telefono`; el Cliente no recibe
  el campo `cliente`.
