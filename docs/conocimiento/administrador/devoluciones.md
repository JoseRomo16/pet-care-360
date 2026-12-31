---
id: administrador-devoluciones
titulo: ¿Cómo gestiono las devoluciones?
audiencia: [administrador]
visibilidad: interna
temas: [devoluciones, anulación, cierre verificado, Wompi, modo de prueba]
errores: [DEVOLUCION_EN_PROCESO, DEVOLUCION_NO_REINTENTABLE, DEVOLUCION_OTRO_MODO, PASARELA_NO_RESPONDE, TRANSACCION_NO_COINCIDE, TRANSACCION_NO_ENCONTRADA, CIERRE_VERIFICADO_NO_PERMITIDO]
fuentes:
  - apps/api/specs/api-contract.md
  - apps/api/src/modules/devoluciones
  - apps/web/src/pages/admin/Devoluciones.tsx
revisado: 2026-12-30
---

## ¿Dónde están las devoluciones y qué significa cada estado?
En **Devoluciones** (en el celular se llega desde el Panel, en «Devoluciones por resolver»).

| Estado | Significa | Qué haces |
|---|---|---|
| **Pendiente manual** | Hay que devolver el dinero por fuera de la app | Devolverlo y pulsar **Marcar como devuelta** |
| **Solicitada** | Se pidió la anulación a Wompi y falta confirmación | Esperar; **Reintentar anulación** consulta a Wompi antes de actuar. No devolver por fuera |
| **Fallida** | La anulación no se pudo completar o confirmar | **Reintentar anulación**, o revisar en Wompi y **Marcar como devuelta** |
| **Procesada** | Terminada | Nada |

## ¿Por qué solo veo algunas devoluciones?
La lista, el resumen y el Panel muestran solo el **modo activo**: con llaves de prueba, las de pagos de prueba; con llaves reales, las reales. Las del otro modo no se pueden gestionar.

## ¿Cómo reintento una anulación?
Pulsa **Reintentar anulación**. Primero se consulta a Wompi: si ya estaba anulada, se cierra sin enviar otra anulación. Si Wompi responde que la transacción no existe o no coincide, no se envía nada.

## ¿Por qué no puedo marcar como devuelta una «Solicitada»?
Porque la anulación puede estar en curso y el cliente recibiría el dinero dos veces. La revisión automática la cierra si Wompi la confirma. Si no, pasa a «Fallida» después de 60 minutos y dos revisiones separadas al menos 25 minutos. Las revisiones corren entre las 7:00 a. m. y las 9:00 p. m., así que de noche el plazo se alarga.

## ¿Cómo marco una devolución como devuelta?
1. Devuelve el dinero (panel de la pasarela o transferencia). En un pago con tarjeta por Wompi, revisa antes que no esté ya anulado.
2. Pulsa **Marcar como devuelta**, escribe cómo se devolvió y confirma.

En pagos con tarjeta la app consulta antes a Wompi: si ya estaba anulada, la cierra y te avisa **que no la devuelvas otra vez**. Si Wompi no responde, no se marca nada.

## ¿Qué es el cierre con verificación y cuándo aparece?
Es la salida para una anulación **Fallida** que Wompi no puede confirmar (la transacción no existe o no coincide). Aparece después de intentar **Marcar como devuelta**.

1. Entra al panel de Wompi y busca el pago por su referencia.
2. Comprueba que el cliente recibió su dinero **una sola vez**; si falta, devuélvelo.
3. Marca la casilla de confirmación, escribe qué revisaste (mínimo 10 caracteres) y pulsa **Cerrar con verificación**.

Quedan guardados tu nombre, la fecha y la nota, se registra un evento de seguridad y el cliente recibe el correo de devolución procesada. No está disponible con una «Solicitada», con una anulación en curso ni cuando Wompi no responde.
