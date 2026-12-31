---
id: administrador-finanzas-y-ayuda
titulo: ¿Cómo leo Finanzas y atiendo «Necesito ayuda»?
audiencia: [administrador]
visibilidad: interna
temas: [finanzas, ingresos, pagos de prueba, pagos a profesionales, bandeja, datos personales]
errores: [RANGO_DEMASIADO_GRANDE, SIN_VISITAS_POR_PAGAR, PORCENTAJE_SIN_DEFINIR, TOTAL_CAMBIO, SOLICITUD_CERRADA, DATOS_SIN_RESPUESTA]
fuentes:
  - apps/api/specs/features/10-finanzas.md
  - apps/api/specs/features/11-ayuda.md
  - apps/web/src/pages/admin/BandejaAyuda.tsx
revisado: 2026-12-30
---

## ¿Qué significan las cifras de Finanzas?
**Cobrado** es lo que entró por fecha de pago; **Devuelto**, las devoluciones procesadas; **Neto**, la resta. **Valor de las visitas hechas en el periodo** (en la pestaña «Profesionales» se llama **Producido**) va por fecha de la cita. El neto no descuenta la comisión de la pasarela. Es control interno, no contabilidad ni facturación.

## ¿Qué es un pago de prueba?
Un pago hecho con llaves de prueba: no es dinero real. Finanzas muestra solo los del modo activo y avisa cuando estás viendo pruebas.

## ¿Cómo descargo los movimientos?
En **Finanzas**, pestaña **Movimientos**, elige el periodo y los filtros y pulsa **Descargar CSV**. Si hay demasiadas filas, acota el periodo.

## ¿Cómo registro el pago a un profesional?
En **Finanzas**, abre **Profesionales**, elige a la persona y el periodo y pulsa **Registrar pago**. La app solo lo anota: el dinero se entrega por fuera. Si alguna visita está sin monto, define antes su porcentaje.

## ¿Cómo respondo, cierro y reabro una solicitud?
En **Ayuda** (en el celular, **Solicitudes de ayuda** en el menú de tu cuenta), abre la solicitud, escribe **Tu respuesta** y envíala. La persona la ve en la app y le llega por correo. Ciérrala cuando quede resuelta; solo la administración puede reabrirla. Una respondida sin contestación se cierra sola pasado un tiempo, excepto las de datos personales.

## ¿Cómo atiendo una solicitud de datos personales?
Van primero en la bandeja porque tienen plazo legal en días hábiles. Responde antes de la fecha límite; no se puede cerrar sin responder y no se cierra sola. El correo no lleva el texto: se lee en la app.

## ¿Qué cosas no hago desde la administración?
Aplicar migraciones, cambiar variables del servidor o tocar la base de datos: eso es del propietario (ver [escalamiento](../soporte/escalamiento.md)).
