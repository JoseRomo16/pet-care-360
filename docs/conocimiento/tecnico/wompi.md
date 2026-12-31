---
id: tecnico-wompi
titulo: ¿Cómo funciona Wompi y cómo paso de pruebas a real?
audiencia: [tecnico]
visibilidad: interna
temas: [Wompi, pagos, webhook, sandbox, producción, llaves, comercio]
errores: [FIRMA_INVALIDA, PASARELA_NO_RESPONDE, DEVOLUCION_OTRO_MODO]
fuentes:
  - apps/api/src/config/env.js
  - apps/api/src/modules/pagos/pasarelas/wompi.js
  - apps/api/src/modules/pagos/pagos.service.js
  - apps/api/src/modules/devoluciones/devoluciones.service.js
  - apps/api/src/modules/suscripciones/suscripciones.routes.js
  - DEPLOYMENT.md
revisado: 2026-12-30
---

## ¿Qué hace Wompi y con qué se configura?
La API arma el pago y firma sus datos; la persona paga en la página de Wompi; Wompi avisa el resultado a la API (webhook) y la API también puede consultarlo y anular pagos con tarjeta.

| Variable (Render) | Para qué |
|---|---|
| `PAGOS_PROVEEDOR` | `wompi` en producción |
| `WOMPI_PUBLIC_KEY` | Abre el pago y decide el modo: `pub_test_` es pruebas, `pub_prod_` es real |
| `WOMPI_PRIVATE_KEY` | Consultar y anular transacciones |
| `WOMPI_INTEGRITY_SECRET` | Firmar el pago |
| `WOMPI_EVENTS_SECRET` | Comprobar que el aviso viene de Wompi |
| `APP_URL` | A dónde vuelve la persona después de pagar |

La URL de eventos se escribe en el panel de Wompi, no en la app: `https://<api>/api/v1/pagos/webhook/wompi`. Wompi pide una por cada ambiente.

## ¿Qué límites y costos tiene?
No es un plan gratuito: Wompi cobra por transacción según el plan contratado ([tarifas](https://wompi.com/es/co/planes-tarifas/), consultadas el 30-12-2026). Aquí no se copian las cifras. POR COMPLETAR: plan contratado. Si un aviso no recibe `200`, Wompi lo reintenta hasta 3 veces en 24 horas: a los 30 minutos, a las 3 horas y a las 24 horas ([eventos](https://docs.wompi.co/docs/colombia/eventos/)).

## ¿Cómo compruebo que funciona?
En pruebas: compra con una tarjeta de prueba de [`DEPLOYMENT.md`](../../../DEPLOYMENT.md), comprueba que el pago pasa a «Aprobado», que en los registros hay un `200` en `/pagos/webhook/wompi` y que la cita o el plan quedan activos. Cancela la cita y comprueba la devolución.

## ¿Qué debo hacer antes de pasar a real?
1. Terminar la activación del comercio en Wompi. POR COMPLETAR: requisitos y estado (la documentación pública no los lista).
2. **Nombre del comercio:** revisar en el panel de Wompi el nombre que verá quien paga; la app no lo envía. POR COMPLETAR: nombre aprobado.
3. Confirmar con un abogado los textos legales y los datos de la empresa (`EMPRESA_*`).
4. **Cerrar lo de prueba mientras las llaves de prueba siguen puestas** (después no se puede desde la app):
   - resolver las devoluciones pendientes;
   - cancelar las citas futuras pagadas en pruebas;
   - anotar los planes comprados en pruebas que sigan activos.
5. Hacer una [copia de la base](./copias-y-recuperacion.md).
6. Guardar aparte los valores actuales de prueba, para poder volver.

## ¿Cómo hago el cambio a real?
1. En Wompi, en el ambiente de producción, copiar las cuatro llaves (`pub_prod_`, `prv_prod_`, `prod_integrity_`, `prod_events_`).
2. En Wompi, poner la URL de eventos de producción.
3. En Render, cambiar las cuatro variables `WOMPI_*` **en una sola operación** y redesplegar. La API no comprueba que las cuatro sean del mismo ambiente: si se mezclan, los pagos o los avisos fallan.
4. Hacer una compra real de valor bajo, comprobar el `200` del webhook y luego cancelarla para probar la devolución.
5. Revisar que Finanzas ya no muestre el aviso de pruebas.

## ¿Qué pasa con los pagos de prueba después del cambio?
No se borran: quedan marcados como de prueba. Finanzas y Devoluciones muestran solo el modo activo, sus devoluciones no se pueden gestionar, la conciliación los omite y un pago de prueba pendiente no se puede continuar.

**Ojo:** un plan comprado en pruebas que siga activo **sigue dando atenciones** en modo real, y la app no tiene una pantalla para que la administración lo cancele. Las citas pagadas en pruebas también siguen en la agenda. Cuenta con esto antes de abrir a clientes.

## ¿Cómo vuelvo atrás?
1. En Render, volver a poner las cuatro variables `WOMPI_*` de prueba a la vez y redesplegar.
2. La URL de eventos de pruebas es independiente: comprobar que sigue puesta.
3. Los pagos reales hechos entretanto dejan de verse en Finanzas y Devoluciones y **no se pueden devolver desde la app** mientras las llaves sean de prueba: devuélvelos en el panel de Wompi o vuelve a modo real para gestionarlos. Los avisos reales que lleguen se rechazan (`FIRMA_INVALIDA`).

**Avisar:** el cambio y la vuelta atrás los decide el propietario y se informan a la administración.
