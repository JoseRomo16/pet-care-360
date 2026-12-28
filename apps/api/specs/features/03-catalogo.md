# Feature: Catálogo de planes y servicios (RF-04, RF-10)

## Objetivo
Exponer el catálogo de planes y servicios a los clientes y permitir que el
administrador lo gestione.

## Entidades
PLAN, SERVICIO, PLAN_SERVICIO (N:M con `cantidad_incluida`).

## Endpoints
Lectura (cualquier autenticado): `GET /planes`, `GET /planes/:id`, `GET /servicios`.
Pública (sin sesión): `GET /catalogo/publico` — servicios y planes `Activo` con sus precios (COP enteros), sin `estado` ni datos internos; `Cache-Control: public, max-age=300`. La usa la portada para mostrar precios reales.
Gestión (solo Administrador): `POST/PATCH /planes`, `POST/PATCH /servicios`.

## Reglas
- `GET /planes` lista solo planes `Activo`; cada plan incluye su arreglo de
  servicios (`id_servicio`, `nombre`, `cantidad_incluida`).
- `nombre` de plan y de servicio son únicos → duplicado 409 `CONFLICTO`.
- `SERVICIO.requiere_veterinario` se respeta luego al agendar citas.
- Desactivar un plan (`estado=Inactivo`) no elimina suscripciones existentes.
- Solo Administrador escribe; un Cliente que intente POST/PATCH → 403 `SIN_PERMISO`.

### Planes anuales y plan con compras (migración 015 + panel)
- `plan.periodo` es `Periodo` (por defecto) o `Anual`. Un anual es un pago único de **365 días** y su `id_plan_base` es el plan por periodo del que es versión.
- **Crear un anual** (`POST /planes` con `periodo: "Anual"` e `id_plan_base`): la API fija la vigencia en 365 y **copia los servicios del base × periodos**, con `periodos = floor(365 ÷ vigencia_dias del base)` (30 → 12, 90 → 4, 100 → 3). El número sale de la vigencia, **nunca del nombre**. No se envían `servicios` ni otra vigencia (400). El anual es una **copia**: después, editar o desactivar el base no lo cambia.
- Base válido (422 `PLAN_BASE_INVALIDO`): existe, es por periodo, está `Activo`, incluye servicios, cabe al menos 2 veces en el año (vigencia ≤ 182 días) y ninguna cantidad resultante pasa de 1000. Un base tiene **un solo anual activo** (409 `PLAN_ANUAL_DUPLICADO`, también al reactivar otro).
- `GET /planes` añade `periodos_anuales` a cada plan (0 si no tiene versión anual).
- La vigencia de un anual **no se edita** (siempre 365): enviar otra → 422 `PLAN_ANUAL_VIGENCIA_FIJA`; reenviar 365 es inocuo.
- **Un plan con compras queda congelado**: «tiene compras» = alguna suscripción suya pagada o en proceso de pago (las canceladas que nunca se cobraron no cuentan). Cambiar sus `servicios` o cantidades responde 409 `PLAN_CON_COMPRAS`, con el mensaje de qué hacer (desactivarlo y crear otro con un nombre distinto), y no cambia nada. Solo cuenta un cambio **real**: el panel envía siempre la lista, y reenviar la misma (en cualquier orden) responde 200. Nombre, descripción, precio, estado y vigencia (de los planes por periodo) siguen editables: precio y fechas se guardan al comprar.
- **Concurrencia:** la edición bloquea la fila del plan (`FOR UPDATE`) y recién después comprueba las compras, en la misma transacción. Una compra inserta su suscripción (la llave foránea toma un candado compartido sobre esa fila): o espera a que la edición termine y nace con el contenido final, o ya está confirmada cuando la edición mira y esta responde 409. Nunca queda a medias.
- La portada muestra cada anual junto a su plan base: si el base se desactiva, el anual deja de verse aunque siga activo. El panel lo advierte; **no se desactiva automáticamente**.

**Anual desde el panel**
- Dado un base de 30 días con 2 consultas
- Cuando el administrador crea un anual con ese `id_plan_base`, sin importar el nombre de ninguno de los dos
- Entonces 201 con `vigencia_dias = 365` y 24 consultas.

**Cambiar solo el precio de un plan vendido**
- Dado un plan con una compra aprobada
- Cuando `PATCH /planes/:id` con `precio` y la misma lista de `servicios`
- Entonces 200; y con una cantidad distinta, 409 `PLAN_CON_COMPRAS`.

## Escenarios de aceptación

**Catálogo público**
- Dado un visitante sin sesión
- Cuando `GET /catalogo/publico`
- Entonces 200 con `servicios`, `planes` (con sus servicios) y `actualizado_en`, solo registros activos.

**Consulta de planes (cliente)**
- Dado un cliente autenticado
- Cuando `GET /planes`
- Entonces 200 con los planes activos y sus servicios incluidos.

**Gestión restringida**
- Dado un cliente autenticado
- Cuando `POST /planes`
- Entonces 403 `SIN_PERMISO`.

**Crear plan (admin)**
- Dado un administrador
- Cuando `POST /planes` con nombre único, precio y vigencia_dias
- Entonces 201 con el plan creado.

**Asociar servicios a un plan (admin)**
- Cuando se crea/edita un plan con una lista de servicios
- Entonces se persiste en PLAN_SERVICIO con su `cantidad_incluida`.
