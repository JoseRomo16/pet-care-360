---
id: tecnico-conciliacion-devoluciones
titulo: ¿Cómo funciona la conciliación de devoluciones y cómo sé que corre?
audiencia: [tecnico, administrador]
visibilidad: interna
temas: [conciliación, devoluciones, anulación, Wompi, recordatorios]
errores: [DEVOLUCION_EN_PROCESO, PASARELA_NO_RESPONDE, TRANSACCION_NO_ENCONTRADA, TRANSACCION_NO_COINCIDE]
fuentes:
  - apps/api/src/modules/devoluciones/devoluciones.service.js
  - apps/api/src/modules/notificaciones/notificaciones.service.js
  - apps/api/src/modules/notificaciones/notificaciones.routes.js
  - .github/workflows/recordatorios.yml
revisado: 2026-12-30
---

## ¿Qué hace y cuándo corre?
Pregunta a Wompi por las anulaciones automáticas que no se han cerrado y las cierra si Wompi las confirma. No tiene un horario propio: corre al final de cada envío de recordatorios, cada 30 minutos entre las 7:00 a. m. y las 9:00 p. m. de Bogotá. De noche no corre.

- Revisa hasta 10 devoluciones por vez y se detiene a los 25 segundos.
- Primero las «Solicitada»; con el cupo que sobre, las «Fallida» de los últimos 30 días.
- Solo las del modo activo (pruebas o real).
- Una «Solicitada» que sigue sin confirmar pasa a «Fallida» después de 60 minutos y dos revisiones separadas al menos 25 minutos.
- Si Wompi no responde, no cambia nada.

## ¿Cómo sé si dejó de correr?
No hay alarma propia. Revisa en este orden:

1. **Actions → Recordatorios**: la última ejecución debe ser de la última media hora (dentro del horario; GitHub puede retrasarse).
2. Abre la ejecución. El registro muestra cuántas devoluciones se revisaron, cerraron y vencieron. Si la conciliación falla, la ejecución **termina en rojo**; si Wompi no respondió o alguna no se pudo revisar, sale en verde con una advertencia.
3. En los registros de Render, busca `security.devoluciones_conciliacion_fallida`.
4. En **Devoluciones**, una «Solicitada» con muchas horas de antigüedad dentro del horario es señal de que no está corriendo.

## ¿Qué hago si no está corriendo?
1. Si el workflow está desactivado o sin ejecuciones: [`github-actions.md`](./github-actions.md).
2. Si la ejecución falla: [fallas de recordatorios](./fallas.md).
3. Si el error dice que falló la conciliación: mira el error en los registros de Render y escala al propietario.
4. Para correrla ya: **Run workflow** en Recordatorios.
5. Mientras tanto, la administración puede usar **Reintentar anulación**, que consulta a Wompi antes de actuar. No devuelvas por fuera una «Solicitada».

Si la advertencia de Wompi sin respuesta se repite, revisa la llave privada y el estado de Wompi.
