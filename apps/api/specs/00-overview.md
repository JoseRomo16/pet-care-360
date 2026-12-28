# Visión general y trazabilidad — PETCARE 360° API

## Qué es

Backend REST de PETCARE 360°. Expone la lógica y los datos que consumen tres
clientes: la app móvil del **Cliente**, la agenda del **Personal** y el portal del
**Administrador**. Este repositorio corresponde al punto de *software* de la entrega
final, llevado de la documentación a una implementación real con spec-driven
development.

## Alcance del primer incremento (este repo, v0.1)

Vertical slice de backend sobre PostgreSQL:

1. **Autenticación y cuentas** (RF-01, RF-02) — registro con consentimiento de datos,
   login con JWT, perfil propio.
2. **Mascotas** (RF-03) — CRUD de las mascotas del cliente autenticado.
3. **Catálogo** (RF-04, RF-10) — planes y servicios; gestión por Administrador.
4. **Suscripciones y pago** (RF-05, RF-11) — contratar un plan para una mascota
   (suscripción + pago en una transacción).
5. **Citas** (RF-06, RF-07) — programar, listar y cambiar estado de citas; registrar
   tratamiento; calificar la atención (RF-12).

Fuera del alcance de v0.1 (documentado para después): rutas de atención optimizadas,
notificaciones push, pasarela de pago real, reportes del administrador, app móvil y
portal web (clientes de esta API).

## Mapa de requerimientos → módulos

| RF | Descripción | Módulo | Entidades |
|----|-------------|--------|-----------|
| RF-01 | Registro de usuario con autorización de datos | `auth` | USUARIO |
| RF-02 | Inicio de sesión | `auth` | USUARIO |
| RF-03 | Registrar y gestionar mascotas | `mascotas` | MASCOTA |
| RF-04 | Consultar planes y servicios | `catalogo` | PLAN, SERVICIO, PLAN_SERVICIO |
| RF-05 | Contratar un plan | `suscripciones` | SUSCRIPCION, PAGO |
| RF-06 | Programar una cita | `citas` | CITA |
| RF-07 | Consultar citas e historial | `citas` | CITA, TRATAMIENTO |
| RF-08 | Registrar tratamiento (Personal) | `citas` | TRATAMIENTO, PERSONAL |
| RF-10 | Gestionar catálogo (Administrador) | `catalogo` | PLAN, SERVICIO |
| RF-11 | Registrar pago | `suscripciones` | PAGO |
| RF-12 | Calificar la atención | `citas` | CALIFICACION |
| RF-13 | Consultar finanzas (Administrador): cobrado, devuelto, movimientos y planes vendidos | `finanzas` | PAGO, DEVOLUCION, SUSCRIPCION |

## Roles

- **Cliente:** gestiona sus mascotas, contrata planes, agenda y califica citas.
- **Personal:** ve su agenda y registra tratamientos de las citas que atiende
  (`features/06-personal.md`; cuenta enlazada vía `PERSONAL.id_usuario`).
- **Administrador:** gestiona el catálogo (planes, servicios) y el personal.

## Criterios de aceptación de referencia (Entrega 3)

CP-01 registro con autorización · CP-02 login válido · CP-03 registrar mascota ·
CP-04 contratar plan + pago · CP-05 programar cita · CP-06 registrar tratamiento ·
CP-07 calificar atención · CP-08 protección de datos por rol.
