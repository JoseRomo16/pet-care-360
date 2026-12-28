# Visión general y trazabilidad — PETCARE 360° API

## Qué es

Backend REST de PETCARE 360°. Expone la lógica y los datos que consumen tres
clientes: la app móvil del **Cliente**, la agenda del **Personal** y el portal del
**Administrador**. Este repositorio corresponde al punto de *software* de la entrega
final, llevado de la documentación a una implementación real con spec-driven
development.

> **Estado actual.** Este documento nació con el primer incremento (v0.1) y se conserva como mapa de trazabilidad.
> Lo que la API hace hoy está en [`features/`](./features) (un spec por funcionalidad, incluidos pagos con Wompi,
> notificaciones, personal, planes anuales, Finanzas y «Necesito ayuda»), en [`api-contract.md`](./api-contract.md)
> y en [`PROGRESO.md`](../../../PROGRESO.md). Lo que abajo figura como «fuera del alcance de v0.1» ya existe, salvo
> lo que se indica.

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

Fuera del alcance de v0.1 (documentado para después) y su estado hoy: **pasarela de pago real** → hecho (Wompi,
`features/04-suscripciones.md`); **reportes del administrador** → hecho (Finanzas, `features/10-finanzas.md`);
**portal web** → hecho (`apps/web`); notificaciones por correo → hecho (`features/09-notificaciones.md`); gestión de
personal con cuentas → hecho (`features/06-personal.md`). Siguen fuera de alcance: rutas de atención optimizadas,
notificaciones push y app móvil nativa.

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
| RF-13 | Consultar finanzas (Administrador): cobrado, devuelto, movimientos, planes vendidos, producción y pago a profesionales | `finanzas` | PAGO, DEVOLUCION, SUSCRIPCION, SUSCRIPCION_VALOR, PRODUCCION, LIQUIDACION |
| — | «Necesito ayuda»: solicitudes de clientes y profesionales y su bandeja (sin número RF en el documento de origen; spec propio) | `ayuda` | SOPORTE_SOLICITUD, SOPORTE_MENSAJE |

## Roles

- **Cliente:** gestiona sus mascotas, contrata planes o paga cada atención, agenda, reprograma, cancela y califica citas, y escribe a «Necesito ayuda».
- **Personal:** ve su agenda y registra tratamientos de las citas que atiende; confirma, avisa «voy en camino» o «no puedo atenderla», y escribe a «Necesito ayuda»
  (`features/06-personal.md`; cuenta enlazada vía `PERSONAL.id_usuario`).
- **Administrador:** gestiona el catálogo (planes, servicios) y el personal (cuentas y porcentaje de pago), ve todas las citas, atiende devoluciones y solicitudes de ayuda, y consulta Finanzas.

## Criterios de aceptación de referencia (Entrega 3)

CP-01 registro con autorización · CP-02 login válido · CP-03 registrar mascota ·
CP-04 contratar plan + pago · CP-05 programar cita · CP-06 registrar tratamiento ·
CP-07 calificar atención · CP-08 protección de datos por rol.
